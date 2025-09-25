const evaluationService = require('../api/services/evaluationService');
const fs = require('fs-extra');
const path = require('path');

describe('EvaluationService', () => {
  afterEach(async () => {
    // Cleanup temp directory after each test
    const tempDir = path.join(__dirname, '../temp');
    try {
      await fs.remove(tempDir);
    } catch (error) {
      // Ignore cleanup errors
    }
  });

  describe('JavaScript Evaluation', () => {
    test('should evaluate correct JavaScript solution', async () => {
      const submission = {
        code: `
          function twoSum(nums, target) {
            for (let i = 0; i < nums.length; i++) {
              for (let j = i + 1; j < nums.length; j++) {
                if (nums[i] + nums[j] === target) {
                  return [i, j];
                }
              }
            }
            return [];
          }
          module.exports = twoSum;
        `,
        language: 'javascript',
        testCases: [
          {
            input: { nums: [2, 7, 11, 15], target: 9 },
            expectedOutput: [0, 1]
          },
          {
            input: { nums: [3, 2, 4], target: 6 },
            expectedOutput: [1, 2]
          }
        ]
      };

      const result = await evaluationService.evaluateCode(submission);

      expect(result.status).toBe('passed');
      expect(result.testResults).toHaveLength(2);
      expect(result.passedTests).toBe(2);
      expect(result.score).toBe(100);
      expect(result.executionTime).toBeGreaterThan(0);

      result.testResults.forEach(testResult => {
        expect(testResult.passed).toBe(true);
        expect(testResult.error).toBeNull();
        expect(testResult.executionTime).toBeGreaterThan(0);
      });
    });

    test('should evaluate incorrect JavaScript solution', async () => {
      const submission = {
        code: `
          function twoSum(nums, target) {
            return [0, 0]; // Always wrong
          }
          module.exports = twoSum;
        `,
        language: 'javascript',
        testCases: [
          {
            input: { nums: [2, 7, 11, 15], target: 9 },
            expectedOutput: [0, 1]
          }
        ]
      };

      const result = await evaluationService.evaluateCode(submission);

      expect(result.status).toBe('partial');
      expect(result.testResults).toHaveLength(1);
      expect(result.passedTests).toBe(0);
      expect(result.score).toBe(0);
      expect(result.testResults[0].passed).toBe(false);
    });

    test('should handle JavaScript runtime errors', async () => {
      const submission = {
        code: `
          function twoSum(nums, target) {
            throw new Error('Runtime error');
          }
          module.exports = twoSum;
        `,
        language: 'javascript',
        testCases: [
          {
            input: { nums: [2, 7], target: 9 },
            expectedOutput: [0, 1]
          }
        ]
      };

      const result = await evaluationService.evaluateCode(submission);

      expect(result.testResults).toHaveLength(1);
      expect(result.testResults[0].passed).toBe(false);
      expect(result.testResults[0].error).toContain('Runtime error');
    });

    test('should handle JavaScript syntax errors', async () => {
      const submission = {
        code: `
          function twoSum(nums, target {
            // Missing closing parenthesis
            return [];
          }
          module.exports = twoSum;
        `,
        language: 'javascript',
        testCases: [
          {
            input: { nums: [2, 7], target: 9 },
            expectedOutput: [0, 1]
          }
        ]
      };

      const result = await evaluationService.evaluateCode(submission);

      expect(result.testResults).toHaveLength(1);
      expect(result.testResults[0].passed).toBe(false);
      expect(result.testResults[0].error).toBeDefined();
    });
  });

  describe('Array Output Comparison', () => {
    test('should correctly compare array outputs', async () => {
      const submission = {
        code: `
          function returnArray() {
            return [1, 2, 3];
          }
          module.exports = returnArray;
        `,
        language: 'javascript',
        testCases: [
          {
            input: {},
            expectedOutput: [1, 2, 3]
          }
        ]
      };

      const result = await evaluationService.evaluateCode(submission);

      expect(result.testResults[0].passed).toBe(true);
    });

    test('should detect incorrect array order', async () => {
      const submission = {
        code: `
          function returnArray() {
            return [3, 2, 1];
          }
          module.exports = returnArray;
        `,
        language: 'javascript',
        testCases: [
          {
            input: {},
            expectedOutput: [1, 2, 3]
          }
        ]
      };

      const result = await evaluationService.evaluateCode(submission);

      expect(result.testResults[0].passed).toBe(false);
    });

    test('should detect incorrect array length', async () => {
      const submission = {
        code: `
          function returnArray() {
            return [1, 2];
          }
          module.exports = returnArray;
        `,
        language: 'javascript',
        testCases: [
          {
            input: {},
            expectedOutput: [1, 2, 3]
          }
        ]
      };

      const result = await evaluationService.evaluateCode(submission);

      expect(result.testResults[0].passed).toBe(false);
    });
  });

  describe('Multiple Test Cases', () => {
    test('should handle multiple test cases with mixed results', async () => {
      const submission = {
        code: `
          function isEven(num) {
            return num === 2 || num === 4; // Only works for 2 and 4
          }
          module.exports = isEven;
        `,
        language: 'javascript',
        testCases: [
          {
            input: { num: 2 },
            expectedOutput: true
          },
          {
            input: { num: 3 },
            expectedOutput: false
          },
          {
            input: { num: 4 },
            expectedOutput: true
          },
          {
            input: { num: 6 },
            expectedOutput: true
          }
        ]
      };

      const result = await evaluationService.evaluateCode(submission);

      expect(result.testResults).toHaveLength(4);
      expect(result.passedTests).toBe(3); // Should pass tests for 2, 3, and 4
      expect(result.score).toBe(75); // 3/4 = 75%
      
      expect(result.testResults[0].passed).toBe(true);  // 2 -> true
      expect(result.testResults[1].passed).toBe(true);  // 3 -> false (correct)
      expect(result.testResults[2].passed).toBe(true);  // 4 -> true
      expect(result.testResults[3].passed).toBe(false); // 6 -> true (but returns false)
    });

    test('should calculate score correctly for partial success', async () => {
      const submission = {
        code: `
          function alwaysTrue() {
            return true;
          }
          module.exports = alwaysTrue;
        `,
        language: 'javascript',
        testCases: [
          { input: {}, expectedOutput: true },
          { input: {}, expectedOutput: false },
          { input: {}, expectedOutput: true },
          { input: {}, expectedOutput: false }
        ]
      };

      const result = await evaluationService.evaluateCode(submission);

      expect(result.testResults).toHaveLength(4);
      expect(result.passedTests).toBe(2);
      expect(result.score).toBe(50);
      expect(result.status).toBe('partial');
    });
  });

  describe('Edge Cases', () => {
    test('should handle empty test cases array', async () => {
      const submission = {
        code: 'function test() { return "hello"; }',
        language: 'javascript',
        testCases: []
      };

      const result = await evaluationService.evaluateCode(submission);

      expect(result.testResults).toHaveLength(0);
      expect(result.passedTests).toBe(0);
      expect(result.score).toBe(0);
      expect(result.status).toBe('passed'); // Empty test cases should result in 'passed' status
    });

    test('should handle unsupported language', async () => {
      const submission = {
        code: 'print("hello")',
        language: 'ruby',
        testCases: [
          {
            input: {},
            expectedOutput: 'hello'
          }
        ]
      };

      const result = await evaluationService.evaluateCode(submission);

      expect(result.status).toBe('error');
      expect(result.error).toContain('Unsupported language: ruby');
    });

    test('should handle very long execution times', async () => {
      const submission = {
        code: `
          function slowFunction() {
            // Simulate slow operation but not infinite loop
            let sum = 0;
            for (let i = 0; i < 1000000; i++) {
              sum += i;
            }
            return sum;
          }
          module.exports = slowFunction;
        `,
        language: 'javascript',
        testCases: [
          {
            input: {},
            expectedOutput: 499999500000
          }
        ],
        timeLimit: 1000 // 1 second limit
      };

      const result = await evaluationService.evaluateCode(submission);

      expect(result.executionTime).toBeGreaterThan(0);
      // The test should either pass or timeout, but not hang indefinitely
      expect(result.testResults).toHaveLength(1);
    });
  });

  describe('Output Format Validation', () => {
    test('should handle string outputs', async () => {
      const submission = {
        code: `
          function greet(name) {
            return "Hello, " + name;
          }
          module.exports = greet;
        `,
        language: 'javascript',
        testCases: [
          {
            input: { name: "World" },
            expectedOutput: "Hello, World"
          }
        ]
      };

      const result = await evaluationService.evaluateCode(submission);

      expect(result.testResults[0].passed).toBe(true);
      expect(result.score).toBe(100);
    });

    test('should handle boolean outputs', async () => {
      const submission = {
        code: `
          function isPositive(num) {
            return num > 0;
          }
          module.exports = isPositive;
        `,
        language: 'javascript',
        testCases: [
          {
            input: { num: 5 },
            expectedOutput: true
          },
          {
            input: { num: -3 },
            expectedOutput: false
          }
        ]
      };

      const result = await evaluationService.evaluateCode(submission);

      expect(result.testResults).toHaveLength(2);
      expect(result.passedTests).toBe(2);
      expect(result.score).toBe(100);
    });

    test('should handle object outputs', async () => {
      const submission = {
        code: `
          function createUser(name, age) {
            return { name: name, age: age };
          }
          module.exports = createUser;
        `,
        language: 'javascript',
        testCases: [
          {
            input: { name: "John", age: 30 },
            expectedOutput: { name: "John", age: 30 }
          }
        ]
      };

      const result = await evaluationService.evaluateCode(submission);

      expect(result.testResults[0].passed).toBe(true);
      expect(result.score).toBe(100);
    });
  });
});
