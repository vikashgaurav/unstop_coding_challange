# Unstop Challenge Evaluation Module - Technical Documentation

## Architecture Overview

### System Design
The Unstop Challenge Evaluation Module is designed as a scalable, microservices-oriented system capable of handling 1L+ concurrent users during live coding challenges. The architecture follows modern best practices for high-availability, fault tolerance, and horizontal scalability.

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Frontend IDE  │────│   Load Balancer │────│   API Gateway   │
│   (HTML/CSS/JS) │    │    (Nginx)      │    │   (Express)     │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                                                       │
                       ┌─────────────────────────────────┼─────────────────────────────────┐
                       │                                 │                                 │
              ┌─────────▼──────────┐           ┌─────────▼──────────┐           ┌─────────▼──────────┐
              │   Evaluation API   │           │   Challenge API    │           │   WebSocket API    │
              │    (Express)       │           │    (Express)       │           │     (ws)           │
              └─────────┬──────────┘           └────────────────────┘           └────────────────────┘
                        │
              ┌─────────▼──────────┐
              │   Queue Service    │
              │   (Bull + Redis)   │
              └─────────┬──────────┘
                        │
              ┌─────────▼──────────┐
              │ Code Execution     │
              │ Engine (Sandboxed) │
              └────────────────────┘
```

### Core Components

#### 1. API Layer (`/api`)
- **Express.js Server**: RESTful API with middleware for security, compression, and CORS
- **Route Handlers**: Separate modules for evaluation and challenge management
- **Middleware**: Input validation, rate limiting, and request sanitization
- **WebSocket Integration**: Real-time communication for live feedback

#### 2. Service Layer (`/api/services`)
- **Evaluation Service**: Core code execution and testing logic
- **Queue Service**: Bull.js with Redis for scalable job processing
- **WebSocket Service**: Real-time user communication and progress updates

#### 3. Frontend Layer (`/views`)
- **Responsive Web IDE**: Modern HTML5/CSS3/JavaScript interface
- **Real-time Updates**: WebSocket integration for live feedback
- **Multi-language Support**: Syntax highlighting and language-specific features

## Scalability Features

### 1. Queue-Based Processing
```javascript
// Bull Queue Configuration
const evaluationQueue = new Queue('code evaluation', {
  redis: { port: 6379, host: 'localhost' },
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: 100,
    removeOnFail: 50
  }
});

// Concurrent Processing
evaluationQueue.process('evaluate', 5, processEvaluation);
```

**Benefits:**
- **Horizontal Scaling**: Multiple worker processes can consume from the same queue
- **Fault Tolerance**: Failed jobs are automatically retried with exponential backoff
- **Load Distribution**: Jobs are distributed across available workers
- **Resource Management**: Prevents system overload during traffic spikes

### 2. Sandboxed Code Execution
```javascript
// Security Features
- Separate process execution for each submission
- Timeout limits to prevent infinite loops
- Memory constraints to prevent resource exhaustion
- File system isolation using temporary directories
- Input sanitization and output validation
```

### 3. Real-time Communication
```javascript
// WebSocket Implementation
const wss = new WebSocket.Server({ server, path: '/ws' });
- User authentication and session management
- Broadcast updates to specific users
- Progress tracking for long-running evaluations
- Connection pooling and automatic reconnection
```

## Performance Optimizations

### 1. Caching Strategy
- **Challenge Data**: In-memory caching for frequently accessed challenges
- **Compilation Results**: Cache compiled code for repeated submissions
- **User Sessions**: Redis-based session storage for scalability

### 2. Resource Management
- **Connection Pooling**: Database and Redis connection pools
- **Memory Management**: Automatic cleanup of temporary files and processes
- **CPU Optimization**: Concurrent test case execution where possible

### 3. Load Balancing Considerations
```javascript
// Stateless Design
- No server-side session storage (uses Redis)
- Idempotent API endpoints
- Horizontal scaling support
- Health check endpoints for load balancer monitoring
```

## Security Implementation

### 1. Input Validation & Sanitization
```javascript
// Multi-layer Security
- Request size limits (50KB code, 10MB total)
- XSS prevention through input sanitization
- SQL injection prevention (parameterized queries)
- Rate limiting (100 requests/minute per IP)
- CORS policy enforcement
```

### 2. Code Execution Security
```javascript
// Sandboxing Measures
- Process isolation for each execution
- Timeout enforcement (5 seconds default)
- Resource limits (128MB memory default)
- File system restrictions
- Network access disabled
```

### 3. API Security
```javascript
// Security Headers
app.use(helmet({
  contentSecurityPolicy: true,
  crossOriginEmbedderPolicy: true,
  hsts: { maxAge: 31536000 }
}));
```

## Language Support Architecture

### Execution Engine Design
```javascript
// Language Abstraction
class LanguageExecutor {
  async execute(code, testCases, language) {
    switch(language) {
      case 'javascript': return this.executeJavaScript(code, testCases);
      case 'python': return this.executePython(code, testCases);
      case 'java': return this.executeJava(code, testCases);
      case 'cpp': return this.executeCpp(code, testCases);
    }
  }
}
```

**Supported Languages:**
- **JavaScript**: Node.js runtime with module system
- **Python**: Python 3.9+ with standard library
- **Java**: OpenJDK 11+ with compilation step
- **C++**: GCC 9+ with compilation and execution

## Code Examples & Testing

### Sample Code for Testing

#### JavaScript Examples

**Two Sum Problem:**
```javascript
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
```

**Palindrome Check:**
```javascript
function isPalindrome(str) {
    const cleanStr = str.toLowerCase().replace(/[^a-z0-9]/g, "");
    return cleanStr === cleanStr.split("").reverse().join("");
}
```

**Array Rotation:**
```javascript
function rotate(nums, k) {
    k = k % nums.length;
    const rotated = [...nums.slice(-k), ...nums.slice(0, -k)];
    return rotated;
}
```

#### Python Examples

**Two Sum Problem:**
```python
def two_sum(nums, target):
    for i in range(len(nums)):
        for j in range(i + 1, len(nums)):
            if nums[i] + nums[j] == target:
                return [i, j]
    return []
```

**Palindrome Check:**
```python
def is_palindrome(str):
    clean_str = ''.join(c.lower() for c in str if c.isalnum())
    return clean_str == clean_str[::-1]
```

**Binary Search:**
```python
def binary_search(nums, target):
    left, right = 0, len(nums) - 1
    while left <= right:
        mid = (left + right) // 2
        if nums[mid] == target:
            return mid
        elif nums[mid] < target:
            left = mid + 1
        else:
            right = mid - 1
    return -1
```

### API Testing Examples

#### Quick Evaluation Test
```bash
curl -X POST http://localhost:3000/api/evaluation/quick \
  -H "Content-Type: application/json" \
  -d '{
    "code": "function twoSum(nums, target) { for (let i = 0; i < nums.length; i++) { for (let j = i + 1; j < nums.length; j++) { if (nums[i] + nums[j] === target) { return [i, j]; } } } return []; }",
    "language": "javascript",
    "userId": "test-user",
    "testCases": [
      {"input": {"nums": [2, 7, 11, 15], "target": 9}, "expectedOutput": [0, 1]},
      {"input": {"nums": [3, 2, 4], "target": 6}, "expectedOutput": [1, 2]}
    ]
  }'
```

#### Challenge Management Test
```bash
# Get available challenges
curl http://localhost:3000/api/challenges

# Get specific challenge details
curl http://localhost:3000/api/challenges/challenge-1

# Get starter code for JavaScript
curl http://localhost:3000/api/challenges/challenge-1/starter/javascript
```

#### System Monitoring Test
```bash
# Health check
curl http://localhost:3000/health

# System statistics with queue info
curl http://localhost:3000/api/evaluation/stats
```

### Expected Response Formats

#### Successful Evaluation Response
```json
{
  "success": true,
  "result": {
    "executionId": "uuid",
    "language": "javascript",
    "status": "passed",
    "testResults": [
      {
        "input": {"nums": [2, 7, 11, 15], "target": 9},
        "expectedOutput": [0, 1],
        "actualOutput": [0, 1],
        "passed": true,
        "executionTime": 36,
        "error": null
      }
    ],
    "totalTests": 2,
    "passedTests": 2,
    "score": 100,
    "executionTime": 74,
    "memoryUsed": 0,
    "errors": []
  }
}
```

#### Error Response Format
```json
{
  "success": false,
  "error": "Validation failed",
  "details": ["Code is required and must be a non-empty string"]
}
```

## Monitoring & Observability

### 1. Health Checks
```javascript
// System Health Monitoring
GET /health - Application health status
GET /api/evaluation/stats - System statistics
WebSocket connection monitoring
Queue status and job metrics
```

### 2. Performance Metrics
- **Response Time**: API endpoint latency tracking
- **Throughput**: Requests per second monitoring
- **Queue Metrics**: Job processing rates and failure rates
- **Resource Usage**: CPU, memory, and disk utilization

### 3. Error Handling
```javascript
// Comprehensive Error Management
- Graceful degradation for service failures
- Detailed error logging with stack traces
- User-friendly error messages
- Automatic retry mechanisms for transient failures
```

## Deployment Considerations

### 1. Container Strategy
```dockerfile
# Multi-stage Docker build
FROM node:18-alpine AS base
# Application dependencies and build
FROM base AS runtime
# Production optimizations
```

### 2. Environment Configuration
```javascript
// Environment Variables
PORT=3000
NODE_ENV=production
REDIS_HOST=redis-cluster
REDIS_PORT=6379
MAX_CONCURRENT_JOBS=10
CODE_TIMEOUT=5000
MEMORY_LIMIT=128
```

### 3. Scaling Recommendations
- **Horizontal Scaling**: Deploy multiple API instances behind load balancer
- **Database Scaling**: Redis Cluster for queue and session storage
- **CDN Integration**: Static asset delivery optimization
- **Auto-scaling**: Kubernetes HPA based on CPU/memory metrics

## Testing Strategy

### 1. Test Coverage
```javascript
// Comprehensive Test Suite
- Unit Tests: Individual component testing
- Integration Tests: API endpoint validation
- End-to-End Tests: Complete user workflow testing
- Performance Tests: Load testing with 1000+ concurrent users
- Security Tests: Vulnerability assessment and penetration testing
```

### 2. Quality Assurance
- **Code Quality**: ESLint, Prettier, and SonarQube integration
- **Test Automation**: CI/CD pipeline with automated testing
- **Performance Benchmarking**: Regular performance regression testing

---

**Document Version**: 1.0  
**Last Updated**: September 2025  
**Architecture Review**: Quarterly  
**Performance Targets**: 99.9% uptime, <200ms response time, 1L+ concurrent users
