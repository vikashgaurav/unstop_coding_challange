/**
 * Validation middleware for API requests
 */

/**
 * Validate code submission
 */
function validateSubmission(req, res, next) {
  const { code, language, challengeId, userId } = req.body;
  const errors = [];

  // Required fields
  if (!code || typeof code !== 'string' || code.trim().length === 0) {
    errors.push('Code is required and must be a non-empty string');
  }

  if (!language || typeof language !== 'string') {
    errors.push('Language is required and must be a string');
  } else {
    const supportedLanguages = ['javascript', 'python', 'java', 'cpp'];
    if (!supportedLanguages.includes(language.toLowerCase())) {
      errors.push(`Language must be one of: ${supportedLanguages.join(', ')}`);
    }
  }

  if (!userId || typeof userId !== 'string') {
    errors.push('User ID is required and must be a string');
  }

  // Optional but validated fields
  if (challengeId && typeof challengeId !== 'string') {
    errors.push('Challenge ID must be a string');
  }

  // Code length validation
  if (code && code.length > 50000) {
    errors.push('Code cannot exceed 50,000 characters');
  }

  // Test cases validation (if provided)
  if (req.body.testCases) {
    if (!Array.isArray(req.body.testCases)) {
      errors.push('Test cases must be an array');
    } else {
      req.body.testCases.forEach((testCase, index) => {
        if (!testCase.input) {
          errors.push(`Test case ${index + 1}: input is required`);
        }
        if (testCase.expectedOutput === undefined) {
          errors.push(`Test case ${index + 1}: expectedOutput is required`);
        }
      });
    }
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors
    });
  }

  // Normalize language to lowercase
  req.body.language = language.toLowerCase();
  
  next();
}

/**
 * Validate challenge creation
 */
function validateChallenge(req, res, next) {
  const { title, description, difficulty, testCases, supportedLanguages } = req.body;
  const errors = [];

  // Required fields
  if (!title || typeof title !== 'string' || title.trim().length === 0) {
    errors.push('Title is required and must be a non-empty string');
  }

  if (!description || typeof description !== 'string' || description.trim().length === 0) {
    errors.push('Description is required and must be a non-empty string');
  }

  if (!difficulty || typeof difficulty !== 'string') {
    errors.push('Difficulty is required and must be a string');
  } else {
    const validDifficulties = ['Easy', 'Medium', 'Hard'];
    if (!validDifficulties.includes(difficulty)) {
      errors.push(`Difficulty must be one of: ${validDifficulties.join(', ')}`);
    }
  }

  // Test cases validation
  if (!testCases || !Array.isArray(testCases) || testCases.length === 0) {
    errors.push('At least one test case is required');
  } else {
    testCases.forEach((testCase, index) => {
      if (!testCase.input) {
        errors.push(`Test case ${index + 1}: input is required`);
      }
      if (testCase.expectedOutput === undefined) {
        errors.push(`Test case ${index + 1}: expectedOutput is required`);
      }
      if (typeof testCase.isHidden !== 'boolean') {
        errors.push(`Test case ${index + 1}: isHidden must be a boolean`);
      }
    });
  }

  // Supported languages validation
  if (!supportedLanguages || !Array.isArray(supportedLanguages) || supportedLanguages.length === 0) {
    errors.push('At least one supported language is required');
  } else {
    const validLanguages = ['javascript', 'python', 'java', 'cpp'];
    supportedLanguages.forEach(lang => {
      if (!validLanguages.includes(lang.toLowerCase())) {
        errors.push(`Invalid language: ${lang}. Must be one of: ${validLanguages.join(', ')}`);
      }
    });
  }

  // Optional field validation
  if (req.body.timeLimit && (typeof req.body.timeLimit !== 'number' || req.body.timeLimit <= 0)) {
    errors.push('Time limit must be a positive number');
  }

  if (req.body.memoryLimit && (typeof req.body.memoryLimit !== 'number' || req.body.memoryLimit <= 0)) {
    errors.push('Memory limit must be a positive number');
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors
    });
  }

  next();
}

/**
 * Validate pagination parameters
 */
function validatePagination(req, res, next) {
  const { limit, offset } = req.query;
  
  if (limit !== undefined) {
    const limitNum = parseInt(limit);
    if (isNaN(limitNum) || limitNum <= 0 || limitNum > 100) {
      return res.status(400).json({
        success: false,
        error: 'Limit must be a positive number between 1 and 100'
      });
    }
    req.query.limit = limitNum;
  }

  if (offset !== undefined) {
    const offsetNum = parseInt(offset);
    if (isNaN(offsetNum) || offsetNum < 0) {
      return res.status(400).json({
        success: false,
        error: 'Offset must be a non-negative number'
      });
    }
    req.query.offset = offsetNum;
  }

  next();
}

/**
 * Rate limiting middleware (simple implementation)
 */
function rateLimiter(maxRequests = 100, windowMs = 60000) {
  const requests = new Map();

  return (req, res, next) => {
    const identifier = req.ip || req.connection.remoteAddress;
    const now = Date.now();
    const windowStart = now - windowMs;

    // Clean old entries
    for (const [key, timestamps] of requests.entries()) {
      const validTimestamps = timestamps.filter(time => time > windowStart);
      if (validTimestamps.length === 0) {
        requests.delete(key);
      } else {
        requests.set(key, validTimestamps);
      }
    }

    // Check current user's requests
    const userRequests = requests.get(identifier) || [];
    const recentRequests = userRequests.filter(time => time > windowStart);

    if (recentRequests.length >= maxRequests) {
      return res.status(429).json({
        success: false,
        error: 'Too many requests',
        message: `Rate limit exceeded. Maximum ${maxRequests} requests per ${windowMs / 1000} seconds.`,
        retryAfter: Math.ceil((recentRequests[0] + windowMs - now) / 1000)
      });
    }

    // Add current request
    recentRequests.push(now);
    requests.set(identifier, recentRequests);

    next();
  };
}

/**
 * Sanitize user input
 */
function sanitizeInput(req, res, next) {
  // Remove potentially dangerous characters from string fields
  const sanitizeString = (str) => {
    if (typeof str !== 'string') return str;
    return str
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '') // Remove script tags
      .replace(/javascript:/gi, '') // Remove javascript: protocol
      .replace(/on\w+\s*=/gi, '') // Remove event handlers
      .trim();
  };

  // Recursively sanitize object properties
  const sanitizeObject = (obj) => {
    if (obj === null || typeof obj !== 'object') {
      return typeof obj === 'string' ? sanitizeString(obj) : obj;
    }

    if (Array.isArray(obj)) {
      return obj.map(sanitizeObject);
    }

    const sanitized = {};
    for (const [key, value] of Object.entries(obj)) {
      sanitized[key] = sanitizeObject(value);
    }
    return sanitized;
  };

  // Sanitize request body
  if (req.body) {
    req.body = sanitizeObject(req.body);
  }

  // Sanitize query parameters
  if (req.query) {
    req.query = sanitizeObject(req.query);
  }

  next();
}

/**
 * Error handler for validation middleware
 */
function handleValidationError(error, req, res, next) {
  if (error.name === 'ValidationError') {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: error.message
    });
  }
  
  next(error);
}

module.exports = {
  validateSubmission,
  validateChallenge,
  validatePagination,
  rateLimiter,
  sanitizeInput,
  handleValidationError
};
