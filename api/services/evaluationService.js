const { spawn } = require('child_process');
const fs = require('fs-extra');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

class EvaluationService {
  constructor() {
    this.tempDir = path.join(__dirname, '../../temp');
    this.ensureTempDir();
  }

  async ensureTempDir() {
    await fs.ensureDir(this.tempDir);
  }

  /**
   * Main evaluation function
   * @param {Object} submission - Code submission object
   * @returns {Object} Evaluation result
   */
  async evaluateCode(submission) {
    const { code, language, testCases, timeLimit = 5000 } = submission;
    
    try {
      const executionId = uuidv4();
      const result = {
        executionId,
        language,
        status: 'running',
        testResults: [],
        totalTests: testCases.length,
        passedTests: 0,
        score: 0,
        executionTime: 0,
        errors: []
      };

      const startTime = Date.now();

      // Create temporary files for execution
      const tempFiles = await this.createTempFiles(executionId, code, language);
      
      try {
        // Run test cases
        for (let i = 0; i < testCases.length; i++) {
          const testCase = testCases[i];
          const testResult = await this.runSingleTest(
            tempFiles,
            testCase,
            language,
            timeLimit
          );
          
          result.testResults.push(testResult);
          if (testResult.passed) {
            result.passedTests++;
          }
        }

        // Calculate final score
        result.score = testCases.length > 0 ? 
          Math.round((result.passedTests / testCases.length) * 100) : 0;
        
        result.executionTime = Date.now() - startTime;
        result.status = testCases.length === 0 ? 'passed' : 
          (result.passedTests === testCases.length ? 'passed' : 'partial');

      } finally {
        // Cleanup temporary files
        await this.cleanupTempFiles(tempFiles);
      }

      return result;

    } catch (error) {
      console.error('Evaluation error:', error);
      return {
        status: 'error',
        error: error.message,
        testResults: [],
        totalTests: testCases.length,
        passedTests: 0,
        score: 0,
        executionTime: 0
      };
    }
  }

  /**
   * Create temporary files for code execution
   */
  async createTempFiles(executionId, code, language) {
    const files = {
      executionId,
      directory: path.join(this.tempDir, executionId)
    };

    await fs.ensureDir(files.directory);

    switch (language.toLowerCase()) {
      case 'javascript':
        files.codeFile = path.join(files.directory, 'solution.js');
        files.testFile = path.join(files.directory, 'test.js');
        await fs.writeFile(files.codeFile, code);
        break;

      case 'python':
        files.codeFile = path.join(files.directory, 'solution.py');
        files.testFile = path.join(files.directory, 'test.py');
        await fs.writeFile(files.codeFile, code);
        break;

      case 'java':
        files.codeFile = path.join(files.directory, 'Solution.java');
        files.classFile = path.join(files.directory, 'Solution.class');
        await fs.writeFile(files.codeFile, code);
        break;

      case 'cpp':
        files.codeFile = path.join(files.directory, 'solution.cpp');
        files.executable = path.join(files.directory, 'solution');
        await fs.writeFile(files.codeFile, code);
        break;

      default:
        throw new Error(`Unsupported language: ${language}`);
    }

    return files;
  }

  /**
   * Run a single test case
   */
  async runSingleTest(tempFiles, testCase, language, timeLimit) {
    const testResult = {
      input: testCase.input,
      expectedOutput: testCase.expectedOutput,
      actualOutput: null,
      passed: false,
      executionTime: 0,
      error: null
    };

    try {
      const startTime = Date.now();
      
      switch (language.toLowerCase()) {
        case 'javascript':
          testResult.actualOutput = await this.runJavaScript(tempFiles, testCase);
          break;
        case 'python':
          testResult.actualOutput = await this.runPython(tempFiles, testCase);
          break;
        case 'java':
          testResult.actualOutput = await this.runJava(tempFiles, testCase);
          break;
        case 'cpp':
          testResult.actualOutput = await this.runCpp(tempFiles, testCase);
          break;
      }

      testResult.executionTime = Date.now() - startTime;
      testResult.passed = this.compareOutputs(testResult.actualOutput, testCase.expectedOutput);

    } catch (error) {
      testResult.error = error.message;
      testResult.passed = false;
    }

    return testResult;
  }

  /**
   * Execute JavaScript code
   */
  async runJavaScript(tempFiles, testCase) {
    // Read the original code to check if it has module.exports
    const originalCode = await fs.readFile(tempFiles.codeFile, 'utf8');
    
    // If the code doesn't have module.exports, wrap it
    let wrappedCode = originalCode;
    if (!originalCode.includes('module.exports') && !originalCode.includes('export')) {
      // Extract function name from the code
      const functionMatch = originalCode.match(/function\s+(\w+)\s*\(/);
      if (functionMatch) {
        const functionName = functionMatch[1];
        wrappedCode = originalCode + `\nmodule.exports = ${functionName};`;
      } else {
        // Default to twoSum for challenges
        wrappedCode = originalCode + `\nmodule.exports = twoSum;`;
      }
    }
    
    // Write the wrapped code
    await fs.writeFile(tempFiles.codeFile, wrappedCode);
    
    const testCode = `
try {
  const solution = require('./solution.js');
  const input = ${JSON.stringify(testCase.input)};

  // Determine function name and call it
  let result;
  if (typeof solution === 'function') {
    result = solution(...Object.values(input));
  } else {
    // Try to find the main function
    const funcNames = Object.keys(solution);
    if (funcNames.length > 0) {
      result = solution[funcNames[0]](...Object.values(input));
    } else {
      throw new Error('No function found in solution');
    }
  }
  
  console.log(JSON.stringify(result));
} catch (error) {
  console.error('Runtime error:', error.message);
  process.exit(1);
}
`;

    await fs.writeFile(tempFiles.testFile, testCode);
    
    return new Promise((resolve, reject) => {
      const child = spawn('node', [tempFiles.testFile], {
        cwd: tempFiles.directory,
        timeout: 5000
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('close', (code) => {
        if (code !== 0) {
          reject(new Error(stderr || 'Execution failed'));
        } else {
          try {
            const output = JSON.parse(stdout.trim());
            resolve(output);
          } catch (e) {
            resolve(stdout.trim());
          }
        }
      });

      child.on('error', reject);
    });
  }

  /**
   * Execute Python code
   */
  async runPython(tempFiles, testCase) {
    const testCode = `
import json
import sys
import os
sys.path.append('${tempFiles.directory}')

try:
    from solution import *
    
    input_data = ${JSON.stringify(testCase.input)}
    
    # Try to find and call the main function
    func_name = None
    for name in dir():
        if not name.startswith('_') and callable(globals()[name]):
            func_name = name
            break
    
    if func_name:
        result = globals()[func_name](*input_data.values())
        print(json.dumps(result))
    else:
        raise Exception('No function found in solution')
        
except Exception as e:
    print(f"Runtime error: {str(e)}", file=sys.stderr)
    sys.exit(1)
`;

    await fs.writeFile(tempFiles.testFile, testCode);
    
    return new Promise((resolve, reject) => {
      const child = spawn('python3', [tempFiles.testFile], {
        cwd: tempFiles.directory,
        timeout: 5000
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('close', (code) => {
        if (code !== 0) {
          reject(new Error(stderr || 'Execution failed'));
        } else {
          try {
            const output = JSON.parse(stdout.trim());
            resolve(output);
          } catch (e) {
            resolve(stdout.trim());
          }
        }
      });

      child.on('error', reject);
    });
  }

  /**
   * Execute Java code
   */
  async runJava(tempFiles, testCase) {
    // First compile
    await new Promise((resolve, reject) => {
      const child = spawn('javac', [tempFiles.codeFile], {
        cwd: tempFiles.directory
      });

      child.on('close', (code) => {
        if (code !== 0) {
          reject(new Error('Compilation failed'));
        } else {
          resolve();
        }
      });

      child.on('error', reject);
    });

    // Then execute
    return new Promise((resolve, reject) => {
      const child = spawn('java', ['Solution'], {
        cwd: tempFiles.directory,
        timeout: 5000
      });

      let stdout = '';
      let stderr = '';

      // Send input to stdin
      child.stdin.write(JSON.stringify(testCase.input));
      child.stdin.end();

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('close', (code) => {
        if (code !== 0) {
          reject(new Error(stderr || 'Execution failed'));
        } else {
          try {
            const output = JSON.parse(stdout.trim());
            resolve(output);
          } catch (e) {
            resolve(stdout.trim());
          }
        }
      });

      child.on('error', reject);
    });
  }

  /**
   * Execute C++ code
   */
  async runCpp(tempFiles, testCase) {
    // First compile
    await new Promise((resolve, reject) => {
      const child = spawn('g++', ['-o', tempFiles.executable, tempFiles.codeFile], {
        cwd: tempFiles.directory
      });

      child.on('close', (code) => {
        if (code !== 0) {
          reject(new Error('Compilation failed'));
        } else {
          resolve();
        }
      });

      child.on('error', reject);
    });

    // Then execute
    return new Promise((resolve, reject) => {
      const child = spawn(tempFiles.executable, [], {
        cwd: tempFiles.directory,
        timeout: 5000
      });

      let stdout = '';
      let stderr = '';

      // Send input to stdin
      child.stdin.write(JSON.stringify(testCase.input));
      child.stdin.end();

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('close', (code) => {
        if (code !== 0) {
          reject(new Error(stderr || 'Execution failed'));
        } else {
          try {
            const output = JSON.parse(stdout.trim());
            resolve(output);
          } catch (e) {
            resolve(stdout.trim());
          }
        }
      });

      child.on('error', reject);
    });
  }

  /**
   * Compare actual vs expected output
   */
  compareOutputs(actual, expected) {
    if (Array.isArray(expected) && Array.isArray(actual)) {
      if (expected.length !== actual.length) return false;
      for (let i = 0; i < expected.length; i++) {
        if (expected[i] !== actual[i]) return false;
      }
      return true;
    }
    
    return JSON.stringify(actual) === JSON.stringify(expected);
  }

  /**
   * Cleanup temporary files
   */
  async cleanupTempFiles(tempFiles) {
    try {
      if (tempFiles.directory) {
        await fs.remove(tempFiles.directory);
      }
    } catch (error) {
      console.error('Cleanup error:', error);
    }
  }
}

module.exports = new EvaluationService();
