// Unstop Challenge Evaluator - Frontend Application
class UnstopEvaluator {
    constructor() {
        this.ws = null;
        this.currentChallenge = null;
        this.userId = 'demo-user-' + Math.random().toString(36).substring(2, 11);
        this.challenges = [];
        
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.connectWebSocket();
        this.loadChallenges();
        this.showToast('Welcome to Unstop Challenge Evaluator!', 'success');
    }

    // WebSocket Connection
    connectWebSocket() {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws`;
        
        try {
            this.ws = new WebSocket(wsUrl);
            
            this.ws.onopen = () => {
                console.log('WebSocket connected');
                this.updateConnectionStatus(true);
                
                // Authenticate user
                this.ws.send(JSON.stringify({
                    type: 'authenticate',
                    userId: this.userId
                }));
            };
            
            this.ws.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    this.handleWebSocketMessage(data);
                } catch (error) {
                    console.error('WebSocket message parsing error:', error);
                }
            };
            
            this.ws.onclose = () => {
                console.log('WebSocket disconnected');
                this.updateConnectionStatus(false);
                
                // Attempt to reconnect after 3 seconds
                setTimeout(() => {
                    this.connectWebSocket();
                }, 3000);
            };
            
            this.ws.onerror = (error) => {
                console.error('WebSocket error:', error);
                this.updateConnectionStatus(false);
            };
            
        } catch (error) {
            console.error('Failed to connect WebSocket:', error);
            this.updateConnectionStatus(false);
        }
    }

    handleWebSocketMessage(data) {
        switch (data.type) {
            case 'welcome':
                console.log('WebSocket welcome:', data.message);
                break;
                
            case 'authenticated':
                console.log('User authenticated:', data.userId);
                break;
                
            case 'evaluation_update':
                this.handleEvaluationUpdate(data);
                break;
                
            case 'system_announcement':
                this.showToast(data.message, data.level || 'info');
                break;
                
            default:
                console.log('Unknown WebSocket message:', data);
        }
    }

    handleEvaluationUpdate(data) {
        const { status, progress, result, error } = data;
        
        // Handle evaluation updates (submissionId check removed since we're using quick evaluation)
        
        this.addUpdate(`Evaluation ${status}`, status === 'error' ? 'error' : 'success');
        
        if (status === 'running' && progress !== undefined) {
            this.updateProgress(progress, `Processing... ${progress}%`);
        } else if (status === 'completed' && result) {
            this.hideLoading();
            this.displayResults(result);
            this.showToast(`Evaluation completed! Score: ${result.score}%`, 'success');
        } else if (status === 'error') {
            this.hideLoading();
            this.showToast(`Evaluation failed: ${error}`, 'error');
        }
    }

    updateConnectionStatus(connected) {
        const statusIndicator = document.getElementById('connectionStatus');
        const indicator = statusIndicator.querySelector('.status-indicator');
        const text = statusIndicator.querySelector('.status-text');
        
        if (connected) {
            indicator.classList.add('online');
            text.textContent = 'Connected';
        } else {
            indicator.classList.remove('online');
            text.textContent = 'Disconnected';
        }
    }

    // Event Listeners
    setupEventListeners() {
        // Challenge refresh
        document.getElementById('refreshChallenges').addEventListener('click', () => {
            this.loadChallenges();
        });

        // Language selection
        document.getElementById('languageSelect').addEventListener('change', (e) => {
            this.updateEditorLanguage(e.target.value);
        });

        // Load starter code
        document.getElementById('loadStarterCode').addEventListener('click', () => {
            this.loadStarterCode();
        });

        // Run code
        document.getElementById('runCode').addEventListener('click', () => {
            this.runCode();
        });

        // Submit code
        document.getElementById('submitCode').addEventListener('click', () => {
            this.submitCode();
        });

        // Clear updates
        document.getElementById('clearUpdates').addEventListener('click', () => {
            this.clearUpdates();
        });

        // Update user display
        document.getElementById('userDisplay').textContent = `User: ${this.userId}`;
    }

    // API Calls
    async loadChallenges() {
        try {
            const response = await fetch('/api/challenges');
            const data = await response.json();
            
            if (data.success) {
                this.challenges = data.challenges;
                this.renderChallenges();
            } else {
                this.showToast('Failed to load challenges', 'error');
            }
        } catch (error) {
            console.error('Error loading challenges:', error);
            this.showToast('Error loading challenges', 'error');
        }
    }

    async loadChallenge(challengeId) {
        try {
            const response = await fetch(`/api/challenges/${challengeId}`);
            const data = await response.json();
            
            if (data.success) {
                this.currentChallenge = data.challenge;
                this.renderChallengeDescription();
                this.loadStarterCode();
                this.addUpdate(`Loaded challenge: ${this.currentChallenge.title}`, 'success');
            } else {
                this.showToast('Failed to load challenge', 'error');
            }
        } catch (error) {
            console.error('Error loading challenge:', error);
            this.showToast('Error loading challenge', 'error');
        }
    }

    async loadStarterCode() {
        if (!this.currentChallenge) {
            this.showToast('Please select a challenge first', 'warning');
            return;
        }

        const language = document.getElementById('languageSelect').value;
        
        try {
            const response = await fetch(`/api/challenges/${this.currentChallenge.id}/starter/${language}`);
            const data = await response.json();
            
            if (data.success) {
                document.getElementById('codeEditor').value = data.starterCode;
                this.addUpdate(`Loaded ${language} starter code`, 'success');
            } else {
                this.showToast(`No starter code available for ${language}`, 'warning');
            }
        } catch (error) {
            console.error('Error loading starter code:', error);
            this.showToast('Error loading starter code', 'error');
        }
    }

    async runCode() {
        if (!this.currentChallenge) {
            this.showToast('Please select a challenge first', 'warning');
            return;
        }

        const code = document.getElementById('codeEditor').value.trim();
        if (!code) {
            this.showToast('Please write some code first', 'warning');
            return;
        }

        const language = document.getElementById('languageSelect').value;
        
        this.showLoading('Running your code...');
        this.addUpdate('Quick evaluation started', 'info');

        try {
            const response = await fetch('/api/evaluation/quick', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    code,
                    language,
                    userId: this.userId,
                    testCases: this.currentChallenge.testCases
                })
            });

            const data = await response.json();
            this.hideLoading();

            if (data.success) {
                this.displayResults(data.result);
                this.showToast(`Quick run completed! Score: ${data.result.score}%`, 'success');
                this.addUpdate('Quick evaluation completed', 'success');
            } else {
                this.showToast('Code execution failed', 'error');
                this.addUpdate('Quick evaluation failed', 'error');
            }
        } catch (error) {
            this.hideLoading();
            console.error('Error running code:', error);
            this.showToast('Error running code', 'error');
            this.addUpdate('Quick evaluation error', 'error');
        }
    }

    async submitCode() {
        if (!this.currentChallenge) {
            this.showToast('Please select a challenge first', 'warning');
            return;
        }

        const code = document.getElementById('codeEditor').value.trim();
        if (!code) {
            this.showToast('Please write some code first', 'warning');
            return;
        }

        const language = document.getElementById('languageSelect').value;
        
        this.showLoading('Submitting your code...');
        this.addUpdate('Code submission started', 'info');

        try {
            // For now, use quick evaluation to avoid queue issues
            // In production, this would use the queue system
            const response = await fetch('/api/evaluation/quick', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    code,
                    language,
                    userId: this.userId,
                    testCases: this.currentChallenge.testCases
                })
            });

            const data = await response.json();
            this.hideLoading();

            if (data.success) {
                this.displayResults(data.result);
                this.showToast(`Submission completed! Score: ${data.result.score}%`, 'success');
                this.addUpdate('Code submission completed', 'success');
            } else {
                this.showToast('Code submission failed', 'error');
                this.addUpdate('Code submission failed', 'error');
            }
        } catch (error) {
            this.hideLoading();
            console.error('Error submitting code:', error);
            this.showToast('Error submitting code', 'error');
            this.addUpdate('Code submission error', 'error');
        }
    }

    // UI Rendering
    renderChallenges() {
        const challengeList = document.getElementById('challengeList');
        
        if (this.challenges.length === 0) {
            challengeList.innerHTML = '<div class="no-results">No challenges available</div>';
            return;
        }

        challengeList.innerHTML = this.challenges.map(challenge => `
            <div class="challenge-item" data-challenge-id="${challenge.id}">
                <div class="challenge-title">${challenge.title}</div>
                <div class="challenge-difficulty difficulty-${challenge.difficulty.toLowerCase()}">${challenge.difficulty}</div>
                <div class="challenge-meta">
                    <span>🧪 ${challenge.testCaseCount} tests</span>
                    <span>💻 ${challenge.supportedLanguages.length} languages</span>
                </div>
            </div>
        `).join('');

        // Add click listeners
        challengeList.querySelectorAll('.challenge-item').forEach(item => {
            item.addEventListener('click', () => {
                // Remove active class from all items
                challengeList.querySelectorAll('.challenge-item').forEach(i => i.classList.remove('active'));
                
                // Add active class to clicked item
                item.classList.add('active');
                
                // Load challenge
                const challengeId = item.dataset.challengeId;
                this.loadChallenge(challengeId);
            });
        });
    }

    renderChallengeDescription() {
        const descriptionEl = document.getElementById('challengeDescription');
        
        if (!this.currentChallenge) {
            descriptionEl.innerHTML = `
                <div class="description-placeholder">
                    <h3>Welcome to Unstop Challenge Evaluator</h3>
                    <p>Select a challenge from the left panel to start coding!</p>
                </div>
            `;
            return;
        }

        const { title, description, difficulty, testCases, supportedLanguages } = this.currentChallenge;

        descriptionEl.innerHTML = `
            <div class="challenge-info fade-in">
                <h3>${title}</h3>
                <div class="challenge-difficulty difficulty-${difficulty.toLowerCase()}">${difficulty}</div>
                <p>${description}</p>
                
                <div class="challenge-meta">
                    <div><strong>Supported Languages:</strong> ${supportedLanguages.join(', ')}</div>
                    <div><strong>Test Cases:</strong> ${testCases.length} (${testCases.filter(tc => !tc.isHidden).length} visible)</div>
                </div>

                <div class="test-cases">
                    <h4>Sample Test Cases:</h4>
                    ${testCases.filter(tc => !tc.isHidden).map((testCase, index) => `
                        <div class="test-case">
                            <h5>Example ${index + 1}:</h5>
                            <div><strong>Input:</strong></div>
                            <pre>${JSON.stringify(testCase.input, null, 2)}</pre>
                            <div><strong>Expected Output:</strong></div>
                            <pre>${JSON.stringify(testCase.expectedOutput, null, 2)}</pre>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }

    displayResults(result) {
        const resultsContent = document.getElementById('resultsContent');
        const resultStats = document.getElementById('resultStats');
        
        if (!result) return;

        // Update stats
        resultStats.innerHTML = `
            Score: ${result.score}% | 
            Passed: ${result.passedTests}/${result.totalTests} | 
            Time: ${result.executionTime}ms
        `;

        // Display test results
        if (result.testResults && result.testResults.length > 0) {
            resultsContent.innerHTML = `
                <div class="results-summary fade-in">
                    <h4>Test Results</h4>
                    ${result.testResults.map((testResult, index) => `
                        <div class="test-result ${testResult.passed ? 'passed' : 'failed'}">
                            <div class="test-header">
                                <div class="test-status ${testResult.passed ? 'passed' : 'failed'}">
                                    ${testResult.passed ? '✅ PASSED' : '❌ FAILED'} - Test ${index + 1}
                                </div>
                                <div class="test-details">${testResult.executionTime}ms</div>
                            </div>
                            
                            <div class="test-io">
                                <div><strong>Input:</strong> ${JSON.stringify(testResult.input)}</div>
                                <div><strong>Expected:</strong> ${JSON.stringify(testResult.expectedOutput)}</div>
                                <div><strong>Actual:</strong> ${JSON.stringify(testResult.actualOutput)}</div>
                                ${testResult.error ? `<div><strong>Error:</strong> ${testResult.error}</div>` : ''}
                            </div>
                        </div>
                    `).join('')}
                </div>
            `;
        } else {
            resultsContent.innerHTML = `
                <div class="results-summary fade-in">
                    <h4>Execution Result</h4>
                    <div class="test-result ${result.status === 'passed' ? 'passed' : 'failed'}">
                        <div class="test-header">
                            <div class="test-status ${result.status === 'passed' ? 'passed' : 'failed'}">
                                ${result.status === 'passed' ? '✅ SUCCESS' : '❌ FAILED'}
                            </div>
                            <div class="test-details">${result.executionTime}ms</div>
                        </div>
                        ${result.error ? `<div class="test-io"><strong>Error:</strong> ${result.error}</div>` : ''}
                    </div>
                </div>
            `;
        }
    }

    // UI Helpers
    showLoading(text = 'Loading...') {
        const overlay = document.getElementById('loadingOverlay');
        const loadingText = overlay.querySelector('.loading-text');
        const progressFill = document.getElementById('progressFill');
        const progressText = document.getElementById('progressText');
        
        loadingText.textContent = text;
        progressFill.style.width = '0%';
        progressText.textContent = 'Preparing...';
        overlay.classList.add('visible');
    }

    hideLoading() {
        const overlay = document.getElementById('loadingOverlay');
        overlay.classList.remove('visible');
    }

    updateProgress(percentage, text = '') {
        const progressFill = document.getElementById('progressFill');
        const progressText = document.getElementById('progressText');
        
        progressFill.style.width = `${percentage}%`;
        if (text) progressText.textContent = text;
    }

    showToast(message, type = 'info') {
        const container = document.getElementById('toastContainer');
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `
            <div style="font-weight: 600; margin-bottom: 0.25rem;">${type.toUpperCase()}</div>
            <div>${message}</div>
        `;
        
        container.appendChild(toast);
        
        // Animate in
        setTimeout(() => toast.classList.add('visible'), 100);
        
        // Remove after 4 seconds
        setTimeout(() => {
            toast.classList.remove('visible');
            setTimeout(() => container.removeChild(toast), 300);
        }, 4000);
    }

    addUpdate(message, type = 'info') {
        const updatesList = document.getElementById('updatesList');
        const updatesPanel = document.getElementById('updatesPanel');
        const update = document.createElement('div');
        
        update.className = `update-item ${type}`;
        update.innerHTML = `
            <div>${new Date().toLocaleTimeString()}: ${message}</div>
        `;
        
        updatesList.insertBefore(update, updatesList.firstChild);
        
        // Show panel
        updatesPanel.classList.add('visible');
        
        // Remove old updates (keep last 10)
        while (updatesList.children.length > 10) {
            updatesList.removeChild(updatesList.lastChild);
        }
        
        // Auto-hide panel after 5 seconds if no new updates
        setTimeout(() => {
            if (updatesList.children.length > 0) {
                updatesPanel.classList.remove('visible');
            }
        }, 5000);
    }

    clearUpdates() {
        const updatesList = document.getElementById('updatesList');
        const updatesPanel = document.getElementById('updatesPanel');
        
        updatesList.innerHTML = '';
        updatesPanel.classList.remove('visible');
    }

    updateEditorLanguage(language) {
        // In a real implementation, you might want to add syntax highlighting
        // based on the selected language
        console.log(`Editor language changed to: ${language}`);
    }
}

// Initialize the application when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.unstopEvaluator = new UnstopEvaluator();
});
