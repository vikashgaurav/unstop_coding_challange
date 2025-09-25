const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { addToEvaluationQueue } = require('../services/queueService');
const { broadcastToUser } = require('../services/websocketService');
const { validateSubmission } = require('../middleware/validation');
const evaluationService = require('../services/evaluationService');

const router = express.Router();

// Store submission results (in production, use Redis/Database)
const submissionResults = new Map();

/**
 * Submit code for evaluation
 * POST /api/evaluation/submit
 */
router.post('/submit', validateSubmission, async (req, res) => {
  try {
    const { code, language, challengeId, userId, testCases } = req.body;
    const submissionId = uuidv4();
    
    // Create submission object
    const submission = {
      id: submissionId,
      userId,
      challengeId,
      code,
      language,
      testCases: testCases || [],
      timestamp: new Date().toISOString(),
      status: 'queued'
    };
    
    // Store initial submission
    submissionResults.set(submissionId, submission);
    
    // Add to evaluation queue for scalable processing
    await addToEvaluationQueue(submission);
    
    // Send immediate response
    res.json({
      success: true,
      submissionId,
      message: 'Code submitted for evaluation',
      estimatedWaitTime: '2-5 seconds'
    });
    
    // Broadcast status update via WebSocket
    broadcastToUser(userId, {
      type: 'submission_queued',
      submissionId,
      status: 'queued'
    });
    
  } catch (error) {
    console.error('Submission error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to submit code for evaluation'
    });
  }
});

/**
 * Get submission result
 * GET /api/evaluation/result/:submissionId
 */
router.get('/result/:submissionId', (req, res) => {
  try {
    const { submissionId } = req.params;
    const result = submissionResults.get(submissionId);
    
    if (!result) {
      return res.status(404).json({
        success: false,
        error: 'Submission not found'
      });
    }
    
    res.json({
      success: true,
      result
    });
    
  } catch (error) {
    console.error('Get result error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve submission result'
    });
  }
});

/**
 * Get user's submission history
 * GET /api/evaluation/history/:userId
 */
router.get('/history/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const { limit = 10, offset = 0 } = req.query;
    
    const userSubmissions = Array.from(submissionResults.values())
      .filter(sub => sub.userId === userId)
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(parseInt(offset), parseInt(offset) + parseInt(limit));
    
    res.json({
      success: true,
      submissions: userSubmissions,
      total: userSubmissions.length
    });
    
  } catch (error) {
    console.error('Get history error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve submission history'
    });
  }
});

/**
 * Quick evaluation for testing (bypasses queue)
 * POST /api/evaluation/quick
 */
router.post('/quick', validateSubmission, async (req, res) => {
  try {
    const { code, language, testCases } = req.body;
    
    // Direct evaluation for small test cases
    const result = await evaluationService.evaluateCode({
      code,
      language,
      testCases: testCases || []
    });
    
    res.json({
      success: true,
      result
    });
    
  } catch (error) {
    console.error('Quick evaluation error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to evaluate code',
      details: error.message
    });
  }
});

/**
 * Get system statistics
 * GET /api/evaluation/stats
 */
router.get('/stats', async (req, res) => {
  try {
    const allSubmissions = Array.from(submissionResults.values());
    const stats = {
      totalSubmissions: allSubmissions.length,
      languageBreakdown: {},
      statusBreakdown: {},
      averageExecutionTime: 0
    };
    
    allSubmissions.forEach(sub => {
      // Language stats
      stats.languageBreakdown[sub.language] = 
        (stats.languageBreakdown[sub.language] || 0) + 1;
      
      // Status stats
      stats.statusBreakdown[sub.status] = 
        (stats.statusBreakdown[sub.status] || 0) + 1;
    });
    
    // Add queue stats
    const { getQueueStats } = require('../services/queueService');
    const queueStats = await getQueueStats();
    stats.queue = queueStats;
    
    res.json({
      success: true,
      stats
    });
    
  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve statistics'
    });
  }
});

// Export submission results for testing
router._getSubmissionResults = () => submissionResults;
router._setSubmissionResult = (id, result) => submissionResults.set(id, result);

module.exports = router;
