const request = require('supertest');
const { app } = require('../api/server');

describe('Challenges API', () => {
  describe('GET /api/challenges', () => {
    test('should return list of challenges', async () => {
      const response = await request(app)
        .get('/api/challenges')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.challenges).toBeDefined();
      expect(Array.isArray(response.body.challenges)).toBe(true);
      expect(response.body.total).toBeDefined();
    });

    test('should filter challenges by difficulty', async () => {
      const response = await request(app)
        .get('/api/challenges?difficulty=Easy')
        .expect(200);

      expect(response.body.success).toBe(true);
      response.body.challenges.forEach(challenge => {
        expect(challenge.difficulty).toBe('Easy');
      });
    });

    test('should filter challenges by supported language', async () => {
      const response = await request(app)
        .get('/api/challenges?language=javascript')
        .expect(200);

      expect(response.body.success).toBe(true);
      response.body.challenges.forEach(challenge => {
        expect(challenge.supportedLanguages).toContain('javascript');
      });
    });

    test('should return challenges without starter code in list view', async () => {
      const response = await request(app)
        .get('/api/challenges')
        .expect(200);

      expect(response.body.success).toBe(true);
      response.body.challenges.forEach(challenge => {
        expect(challenge.starterCode).toBeUndefined();
        expect(challenge.testCaseCount).toBeDefined();
        expect(challenge.hasStarterCode).toBeDefined();
      });
    });
  });

  describe('GET /api/challenges/:challengeId', () => {
    test('should return specific challenge', async () => {
      const response = await request(app)
        .get('/api/challenges/challenge-1')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.challenge).toBeDefined();
      expect(response.body.challenge.id).toBe('challenge-1');
      expect(response.body.challenge.title).toBeDefined();
      expect(response.body.challenge.description).toBeDefined();
      expect(response.body.challenge.testCases).toBeDefined();
      expect(response.body.challenge.starterCode).toBeDefined();
    });

    test('should filter out hidden test cases', async () => {
      const response = await request(app)
        .get('/api/challenges/challenge-1')
        .expect(200);

      expect(response.body.success).toBe(true);
      const visibleTestCases = response.body.challenge.testCases;
      visibleTestCases.forEach(testCase => {
        expect(testCase.isHidden).toBeFalsy();
      });
      expect(response.body.challenge.hiddenTestCaseCount).toBeDefined();
    });

    test('should return 404 for non-existent challenge', async () => {
      const response = await request(app)
        .get('/api/challenges/non-existent-challenge')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Challenge not found');
    });
  });

  describe('GET /api/challenges/:challengeId/starter/:language', () => {
    test('should return starter code for JavaScript', async () => {
      const response = await request(app)
        .get('/api/challenges/challenge-1/starter/javascript')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.starterCode).toBeDefined();
      expect(response.body.language).toBe('javascript');
      expect(typeof response.body.starterCode).toBe('string');
    });

    test('should return starter code for Python', async () => {
      const response = await request(app)
        .get('/api/challenges/challenge-1/starter/python')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.starterCode).toBeDefined();
      expect(response.body.language).toBe('python');
    });

    test('should return 404 for unsupported language', async () => {
      const response = await request(app)
        .get('/api/challenges/challenge-1/starter/ruby')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Starter code not available for language: ruby');
    });

    test('should return 404 for non-existent challenge', async () => {
      const response = await request(app)
        .get('/api/challenges/non-existent/starter/javascript')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Challenge not found');
    });
  });

  describe('POST /api/challenges', () => {
    test('should create new challenge successfully', async () => {
      const newChallenge = {
        title: 'Test Challenge',
        description: 'A test challenge for unit testing',
        difficulty: 'Easy',
        supportedLanguages: ['javascript', 'python'],
        testCases: [
          {
            input: { x: 1, y: 2 },
            expectedOutput: 3,
            isHidden: false
          }
        ],
        starterCode: {
          javascript: 'function add(x, y) { return 0; }',
          python: 'def add(x, y): return 0'
        }
      };

      const response = await request(app)
        .post('/api/challenges')
        .send(newChallenge)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.challenge).toBeDefined();
      expect(response.body.challenge.id).toBeDefined();
      expect(response.body.challenge.title).toBe(newChallenge.title);
      expect(response.body.message).toBe('Challenge created successfully');
    });

    test('should include creation timestamp', async () => {
      const newChallenge = {
        title: 'Timestamp Test',
        description: 'Test for timestamp',
        difficulty: 'Easy',
        supportedLanguages: ['javascript'],
        testCases: [
          {
            input: { test: true },
            expectedOutput: true,
            isHidden: false
          }
        ],
        starterCode: {
          javascript: 'function test() { return false; }'
        }
      };

      const response = await request(app)
        .post('/api/challenges')
        .send(newChallenge)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.challenge.createdAt).toBeDefined();
      expect(new Date(response.body.challenge.createdAt)).toBeInstanceOf(Date);
    });
  });

  describe('GET /api/challenges/meta/languages', () => {
    test('should return supported programming languages', async () => {
      const response = await request(app)
        .get('/api/challenges/meta/languages')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.languages).toBeDefined();
      expect(Array.isArray(response.body.languages)).toBe(true);
      
      response.body.languages.forEach(language => {
        expect(language.id).toBeDefined();
        expect(language.name).toBeDefined();
        expect(language.extension).toBeDefined();
        expect(language.version).toBeDefined();
      });

      // Check if common languages are included
      const languageIds = response.body.languages.map(lang => lang.id);
      expect(languageIds).toContain('javascript');
      expect(languageIds).toContain('python');
      expect(languageIds).toContain('java');
      expect(languageIds).toContain('cpp');
    });
  });
});
