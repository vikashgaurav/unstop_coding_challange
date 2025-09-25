const express = require('express');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();

// Sample challenges data (in production, use database)
const challenges = new Map([
  ['challenge-1', {
    id: 'challenge-1',
    title: 'Two Sum',
    description: 'Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.',
    difficulty: 'Easy',
    timeLimit: 1000, // milliseconds
    memoryLimit: 128, // MB
    supportedLanguages: ['javascript', 'python', 'java', 'cpp'],
    testCases: [
      {
        input: { nums: [2, 7, 11, 15], target: 9 },
        expectedOutput: [0, 1],
        isHidden: false
      },
      {
        input: { nums: [3, 2, 4], target: 6 },
        expectedOutput: [1, 2],
        isHidden: false
      },
      {
        input: { nums: [3, 3], target: 6 },
        expectedOutput: [0, 1],
        isHidden: true
      }
    ],
    starterCode: {
      javascript: `function twoSum(nums, target) {
    // Your code here
    return [];
}`,
      python: `def two_sum(nums, target):
    # Your code here
    return []`,
      java: `public class Solution {
    public int[] twoSum(int[] nums, int target) {
        // Your code here
        return new int[]{};
    }
}`,
      cpp: `#include <vector>
using namespace std;

class Solution {
public:
    vector<int> twoSum(vector<int>& nums, int target) {
        // Your code here
        return {};
    }
};`
    }
  }],
  ['challenge-2', {
    id: 'challenge-2',
    title: 'Palindrome Check',
    description: 'Write a function that checks if a given string is a palindrome (reads the same forwards and backwards).',
    difficulty: 'Easy',
    timeLimit: 1000,
    memoryLimit: 64,
    supportedLanguages: ['javascript', 'python', 'java'],
    testCases: [
      {
        input: { str: 'racecar' },
        expectedOutput: true,
        isHidden: false
      },
      {
        input: { str: 'hello' },
        expectedOutput: false,
        isHidden: false
      },
      {
        input: { str: 'A man a plan a canal Panama' },
        expectedOutput: true,
        isHidden: true
      }
    ],
    starterCode: {
      javascript: `function isPalindrome(str) {
    // Your code here
    return false;
}`,
      python: `def is_palindrome(str):
    # Your code here
    return False`,
      java: `public class Solution {
    public boolean isPalindrome(String str) {
        // Your code here
        return false;
    }
}`
    }
  }]
]);

/**
 * Get all challenges
 * GET /api/challenges
 */
router.get('/', (req, res) => {
  try {
    const { difficulty, language } = req.query;
    let filteredChallenges = Array.from(challenges.values());
    
    // Filter by difficulty
    if (difficulty) {
      filteredChallenges = filteredChallenges.filter(
        challenge => challenge.difficulty.toLowerCase() === difficulty.toLowerCase()
      );
    }
    
    // Filter by supported language
    if (language) {
      filteredChallenges = filteredChallenges.filter(
        challenge => challenge.supportedLanguages.includes(language.toLowerCase())
      );
    }
    
    // Remove starter code from list view for performance
    const challengeList = filteredChallenges.map(({ starterCode, ...challenge }) => ({
      ...challenge,
      testCaseCount: challenge.testCases.length,
      hasStarterCode: Object.keys(starterCode).length > 0
    }));
    
    res.json({
      success: true,
      challenges: challengeList,
      total: challengeList.length
    });
    
  } catch (error) {
    console.error('Get challenges error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve challenges'
    });
  }
});

/**
 * Get specific challenge by ID
 * GET /api/challenges/:challengeId
 */
router.get('/:challengeId', (req, res) => {
  try {
    const { challengeId } = req.params;
    const challenge = challenges.get(challengeId);
    
    if (!challenge) {
      return res.status(404).json({
        success: false,
        error: 'Challenge not found'
      });
    }
    
    // Filter out hidden test cases for users
    const publicChallenge = {
      ...challenge,
      testCases: challenge.testCases.filter(tc => !tc.isHidden),
      hiddenTestCaseCount: challenge.testCases.filter(tc => tc.isHidden).length
    };
    
    res.json({
      success: true,
      challenge: publicChallenge
    });
    
  } catch (error) {
    console.error('Get challenge error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve challenge'
    });
  }
});

/**
 * Get starter code for a specific language
 * GET /api/challenges/:challengeId/starter/:language
 */
router.get('/:challengeId/starter/:language', (req, res) => {
  try {
    const { challengeId, language } = req.params;
    const challenge = challenges.get(challengeId);
    
    if (!challenge) {
      return res.status(404).json({
        success: false,
        error: 'Challenge not found'
      });
    }
    
    const starterCode = challenge.starterCode[language.toLowerCase()];
    
    if (!starterCode) {
      return res.status(404).json({
        success: false,
        error: `Starter code not available for language: ${language}`
      });
    }
    
    res.json({
      success: true,
      starterCode,
      language: language.toLowerCase()
    });
    
  } catch (error) {
    console.error('Get starter code error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve starter code'
    });
  }
});

/**
 * Create new challenge (admin endpoint)
 * POST /api/challenges
 */
router.post('/', (req, res) => {
  try {
    const challengeId = uuidv4();
    const challenge = {
      id: challengeId,
      ...req.body,
      createdAt: new Date().toISOString()
    };
    
    challenges.set(challengeId, challenge);
    
    res.status(201).json({
      success: true,
      challenge,
      message: 'Challenge created successfully'
    });
    
  } catch (error) {
    console.error('Create challenge error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create challenge'
    });
  }
});

/**
 * Get supported programming languages
 * GET /api/challenges/meta/languages
 */
router.get('/meta/languages', (req, res) => {
  try {
    const languages = [
      { id: 'javascript', name: 'JavaScript', extension: '.js', version: 'Node.js 18+' },
      { id: 'python', name: 'Python', extension: '.py', version: '3.9+' },
      { id: 'java', name: 'Java', extension: '.java', version: 'OpenJDK 11+' },
      { id: 'cpp', name: 'C++', extension: '.cpp', version: 'GCC 9+' }
    ];
    
    res.json({
      success: true,
      languages
    });
    
  } catch (error) {
    console.error('Get languages error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve supported languages'
    });
  }
});

// Export challenges for testing
router._getChallenges = () => challenges;
router._setChallenge = (id, challenge) => challenges.set(id, challenge);

module.exports = router;
