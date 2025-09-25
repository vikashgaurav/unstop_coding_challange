const request = require('supertest');
const { app } = require('../api/server');

describe('Evaluation API', () => {
  describe('POST /api/evaluation/submit', () => {
    test('should submit code successfully', async () => {
      const submission = {
        code: 'function twoSum(nums, target) { return [0, 1]; }',
        language: 'javascript',
        userId: 'test-user',
        challengeId: 'test-challenge',
        testCases: [
          {
            input: { nums: [2, 7, 11, 15], target: 9 },
            expectedOutput: [0, 1]
          }
        ]
      };

      const response = await request(app)
        .post('/api/evaluation/submit')
        .send(submission)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.submissionId).toBeDefined();
      expect(response.body.message).toBe('Code submitted for evaluation');
    });

    test('should reject submission without code', async () => {
      const submission = {
        language: 'javascript',
        userId: 'test-user'
      };

      const response = await request(app)
        .post('/api/evaluation/submit')
        .send(submission)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Validation failed');
      expect(response.body.details).toContain('Code is required and must be a non-empty string');
    });

    test('should reject submission with unsupported language', async () => {
      const submission = {
        code: 'print("hello")',
        language: 'ruby',
        userId: 'test-user'
      };

      const response = await request(app)
        .post('/api/evaluation/submit')
        .send(submission)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.details).toContain('Language must be one of: javascript, python, java, cpp');
    });

    test('should reject submission without userId', async () => {
      const submission = {
        code: 'function test() {}',
        language: 'javascript'
      };

      const response = await request(app)
        .post('/api/evaluation/submit')
        .send(submission)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.details).toContain('User ID is required and must be a string');
    });

    test('should reject code exceeding length limit', async () => {
      const submission = {
        code: 'a'.repeat(50001), // Exceed 50,000 character limit
        language: 'javascript',
        userId: 'test-user'
      };

      const response = await request(app)
        .post('/api/evaluation/submit')
        .send(submission)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.details).toContain('Code cannot exceed 50,000 characters');
    });
  });

  describe('POST /api/evaluation/quick', () => {
    test('should evaluate JavaScript code successfully', async () => {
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
        userId: 'test-user',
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

      const response = await request(app)
        .post('/api/evaluation/quick')
        .send(submission)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.result).toBeDefined();
      expect(response.body.result.testResults).toHaveLength(2);
      expect(response.body.result.score).toBeGreaterThanOrEqual(0);
    });

    test('should handle compilation errors', async () => {
      const submission = {
        code: 'invalid syntax here!',
        language: 'javascript',
        userId: 'test-user',
        testCases: [
          {
            input: { nums: [2, 7], target: 9 },
            expectedOutput: [0, 1]
          }
        ]
      };

      const response = await request(app)
        .post('/api/evaluation/quick')
        .send(submission)
        .expect(200); // Service returns 200 but with error in result

      expect(response.body.success).toBe(true);
      expect(response.body.result.status).toMatch(/error|partial/);
    });

    test('should handle empty test cases', async () => {
      const submission = {
        code: 'function test() { return "hello"; }',
        language: 'javascript',
        userId: 'test-user',
        testCases: []
      };

      const response = await request(app)
        .post('/api/evaluation/quick')
        .send(submission)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.result.testResults).toHaveLength(0);
      expect(response.body.result.score).toBe(0);
    });
  });

  describe('GET /api/evaluation/result/:submissionId', () => {
    test('should return 404 for non-existent submission', async () => {
      const response = await request(app)
        .get('/api/evaluation/result/non-existent-id')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Submission not found');
    });
  });

  describe('GET /api/evaluation/history/:userId', () => {
    test('should return empty history for new user', async () => {
      const response = await request(app)
        .get('/api/evaluation/history/new-user')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.submissions).toHaveLength(0);
    });

    test('should handle pagination parameters', async () => {
      const response = await request(app)
        .get('/api/evaluation/history/test-user?limit=5&offset=0')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.submissions).toBeDefined();
    });
  });

  describe('GET /api/evaluation/stats', () => {
    test('should return system statistics', async () => {
      const response = await request(app)
        .get('/api/evaluation/stats')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.stats).toBeDefined();
      expect(response.body.stats.totalSubmissions).toBeDefined();
      expect(response.body.stats.languageBreakdown).toBeDefined();
      expect(response.body.stats.statusBreakdown).toBeDefined();
    });
  });
});
