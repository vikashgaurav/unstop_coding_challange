const Queue = require('bull');
const evaluationService = require('./evaluationService');
const { broadcastToUser } = require('./websocketService');

// Redis configuration for production
const redisConfig = {
  redis: {
    port: process.env.REDIS_PORT || 6379,
    host: process.env.REDIS_HOST || 'localhost',
    // In development, use in-memory queue if Redis is not available
    lazyConnect: true
  }
};

let evaluationQueue;
let isRedisAvailable = false;

/**
 * Initialize the evaluation queue
 */
async function initializeQueue() {
  try {
    evaluationQueue = new Queue('code evaluation', redisConfig);
    
    // Test Redis connection
    await evaluationQueue.client.ping();
    isRedisAvailable = true;
    console.log('✅ Redis connected - Using Bull queue for scalability');
    
    // Set up queue processing
    evaluationQueue.process('evaluate', 5, processEvaluation); // Process 5 jobs concurrently
    
    // Queue event listeners
    evaluationQueue.on('completed', (job, result) => {
      console.log(`Job ${job.id} completed successfully`);
      console.log('Broadcasting update to user:', job.data.userId, 'for submission:', job.data.id);
      broadcastEvaluationUpdate(job.data.userId, job.data.id, result);
    });
    
    evaluationQueue.on('failed', (job, err) => {
      console.error(`Job ${job.id} failed:`, err.message);
      broadcastEvaluationUpdate(job.data.userId, job.data.id, {
        status: 'error',
        error: err.message
      });
    });
    
    evaluationQueue.on('progress', (job, progress) => {
      broadcastEvaluationUpdate(job.data.userId, job.data.id, {
        status: 'running',
        progress
      });
    });
    
  } catch (error) {
    console.log('⚠️  Redis not available - Using in-memory processing');
    isRedisAvailable = false;
  }
  
  return {
    queue: evaluationQueue,
    redisAvailable: isRedisAvailable
  };
}

/**
 * Add submission to evaluation queue
 */
async function addToEvaluationQueue(submission) {
  if (isRedisAvailable && evaluationQueue) {
    // Use Bull queue for scalable processing
    const job = await evaluationQueue.add('evaluate', submission, {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 2000
      },
      removeOnComplete: 100, // Keep last 100 completed jobs
      removeOnFail: 50 // Keep last 50 failed jobs
    });
    
    console.log(`Queued evaluation job ${job.id} for submission ${submission.id}`);
    return job.id;
    
  } else {
    // Fallback to direct processing for development
    console.log('Processing submission directly (no queue)');
    processEvaluationDirect(submission);
    return 'direct';
  }
}

/**
 * Process evaluation job (used by Bull queue)
 */
async function processEvaluation(job) {
  const { id: submissionId, userId, challengeId, code, language, testCases } = job.data;
  
  try {
    console.log(`Processing evaluation for submission ${submissionId}`);
    console.log('Job data:', job.data);
    
    // Update progress
    job.progress(10);
    
    // Get challenge test cases if not provided
    let finalTestCases = testCases;
    if (!finalTestCases || finalTestCases.length === 0) {
      // In a real system, fetch from database
      finalTestCases = getDefaultTestCases(challengeId);
    }
    
    job.progress(30);
    
    // Run evaluation
    console.log('Running evaluation with test cases:', finalTestCases);
    const result = await evaluationService.evaluateCode({
      code,
      language,
      testCases: finalTestCases
    });
    
    console.log('Evaluation result:', result);
    job.progress(90);
    
    // Prepare final result
    const finalResult = {
      ...result,
      submissionId,
      userId,
      challengeId,
      status: 'completed',
      completedAt: new Date().toISOString()
    };
    
    console.log('Final result:', finalResult);
    job.progress(100);
    
    return finalResult;
    
  } catch (error) {
    console.error(`Evaluation failed for submission ${submissionId}:`, error);
    throw error;
  }
}

/**
 * Direct processing without queue (fallback)
 */
async function processEvaluationDirect(submission) {
  try {
    console.log(`Direct processing for submission ${submission.id}`);
    
    // Broadcast start
    broadcastEvaluationUpdate(submission.userId, submission.id, {
      status: 'running',
      progress: 10
    });
    
    // Get test cases
    let finalTestCases = submission.testCases;
    if (!finalTestCases || finalTestCases.length === 0) {
      finalTestCases = getDefaultTestCases(submission.challengeId);
    }
    
    // Run evaluation
    const result = await evaluationService.evaluateCode({
      code: submission.code,
      language: submission.language,
      testCases: finalTestCases
    });
    
    // Prepare final result
    const finalResult = {
      ...result,
      submissionId: submission.id,
      userId: submission.userId,
      challengeId: submission.challengeId,
      status: 'completed',
      completedAt: new Date().toISOString()
    };
    
    // Broadcast completion
    broadcastEvaluationUpdate(submission.userId, submission.id, finalResult);
    
    return finalResult;
    
  } catch (error) {
    console.error(`Direct evaluation failed for submission ${submission.id}:`, error);
    
    broadcastEvaluationUpdate(submission.userId, submission.id, {
      status: 'error',
      error: error.message
    });
    
    throw error;
  }
}

/**
 * Broadcast evaluation updates via WebSocket
 */
function broadcastEvaluationUpdate(userId, submissionId, update) {
  try {
    console.log(`Broadcasting evaluation update:`, { userId, submissionId, update });
    broadcastToUser(userId, {
      type: 'evaluation_update',
      submissionId,
      ...update
    });
  } catch (error) {
    console.error('Failed to broadcast update:', error);
  }
}

/**
 * Get default test cases for a challenge (mock implementation)
 */
function getDefaultTestCases(challengeId) {
  // In a real system, this would fetch from database
  const defaultTestCases = {
    'challenge-1': [
      {
        input: { nums: [2, 7, 11, 15], target: 9 },
        expectedOutput: [0, 1]
      },
      {
        input: { nums: [3, 2, 4], target: 6 },
        expectedOutput: [1, 2]
      }
    ],
    'challenge-2': [
      {
        input: { str: 'racecar' },
        expectedOutput: true
      },
      {
        input: { str: 'hello' },
        expectedOutput: false
      }
    ]
  };
  
  return defaultTestCases[challengeId] || [];
}

/**
 * Get queue statistics
 */
async function getQueueStats() {
  if (!isRedisAvailable || !evaluationQueue) {
    return {
      active: 0,
      waiting: 0,
      completed: 0,
      failed: 0,
      delayed: 0,
      redis: false
    };
  }
  
  try {
    const [active, waiting, completed, failed, delayed] = await Promise.all([
      evaluationQueue.getActive(),
      evaluationQueue.getWaiting(),
      evaluationQueue.getCompleted(),
      evaluationQueue.getFailed(),
      evaluationQueue.getDelayed()
    ]);
    
    return {
      active: active.length,
      waiting: waiting.length,
      completed: completed.length,
      failed: failed.length,
      delayed: delayed.length,
      redis: true
    };
  } catch (error) {
    console.error('Failed to get queue stats:', error);
    return {
      active: 0,
      waiting: 0,
      completed: 0,
      failed: 0,
      delayed: 0,
      redis: false,
      error: error.message
    };
  }
}

/**
 * Clean up old jobs
 */
async function cleanupOldJobs() {
  if (!isRedisAvailable || !evaluationQueue) return;
  
  try {
    await evaluationQueue.clean(24 * 60 * 60 * 1000, 'completed'); // Clean completed jobs older than 24h
    await evaluationQueue.clean(7 * 24 * 60 * 60 * 1000, 'failed'); // Clean failed jobs older than 7 days
    console.log('Queue cleanup completed');
  } catch (error) {
    console.error('Queue cleanup failed:', error);
  }
}

// Schedule periodic cleanup (every hour)
setInterval(cleanupOldJobs, 60 * 60 * 1000);

module.exports = {
  initializeQueue,
  addToEvaluationQueue,
  getQueueStats,
  cleanupOldJobs
};
