const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const path = require('path');
const WebSocket = require('ws');
const http = require('http');

const evaluationRoutes = require('./routes/evaluation');
const challengeRoutes = require('./routes/challenges');
const { initializeQueue } = require('./services/queueService');
const { setupWebSocketServer } = require('./services/websocketService');

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 3000;

// Global variables for shutdown handling
let wss;
let evaluationQueue;
let isRedisAvailable = false;
let isShuttingDown = false;

// Security and performance middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https:"],
    },
  },
}));
app.use(compression());
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve static files
app.use(express.static(path.join(__dirname, '../views')));

// API Routes
app.use('/api/evaluation', evaluationRoutes);
app.use('/api/challenges', challengeRoutes);

// Serve main page
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../views/index.html'));
});

// Health check endpoint
app.get('/health', (req, res) => {
  const healthStatus = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    pid: process.pid,
    version: process.version,
    platform: process.platform
  };
  
  // Add WebSocket status
  if (wss) {
    healthStatus.websocket = {
      connections: wss.clients.size,
      status: 'active'
    };
  }
  
  // Add queue status
  if (evaluationQueue) {
    healthStatus.queue = {
      status: 'active',
      redis: isRedisAvailable
    };
  }
  
  res.json(healthStatus);
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ 
    error: 'Something went wrong!',
    message: process.env.NODE_ENV === 'development' ? err.message : 'Internal server error'
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Initialize services
async function startServer() {
  try {
    // Initialize queue service for scalability
    const queueResult = await initializeQueue();
    evaluationQueue = queueResult.queue;
    isRedisAvailable = queueResult.redisAvailable;
    
    // Setup WebSocket server for real-time feedback
    wss = setupWebSocketServer(server);
    
    server.listen(PORT, () => {
      console.log(`🚀 Unstop Challenge Evaluator running on port ${PORT}`);
      console.log(`📊 Health check available at http://localhost:${PORT}/health`);
      console.log(`🌐 Web interface at http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Graceful shutdown with timeout
const SHUTDOWN_TIMEOUT = 10000; // 10 seconds

async function gracefulShutdown(signal) {
  if (isShuttingDown) {
    console.log('⚠️  Shutdown already in progress, ignoring signal:', signal);
    return;
  }
  
  isShuttingDown = true;
  console.log(`${signal} received, shutting down gracefully...`);
  
  // Set timeout for forceful shutdown
  const forceShutdownTimer = setTimeout(() => {
    console.error('⚠️  Forced shutdown after timeout - some connections may not have closed gracefully');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT);
  
  // Close server gracefully
  if (server && server.listening) {
    console.log('Closing HTTP server...');
    
    // Set a shorter timeout for server close
    const serverCloseTimeout = setTimeout(() => {
      console.log('⚠️  Server close timeout, forcing shutdown');
      clearTimeout(forceShutdownTimer);
      process.exit(1);
    }, 5000); // 5 seconds for server close
    
    server.close((err) => {
      clearTimeout(serverCloseTimeout);
      clearTimeout(forceShutdownTimer);
      
      if (err) {
        console.error('Error during server shutdown:', err);
        process.exit(1);
      }
      
      console.log('✅ Server closed gracefully');
      
      // Close any remaining connections
      server.getConnections((err, count) => {
        if (err) {
          console.error('Error getting connections:', err);
          process.exit(1);
        }
        
        if (count > 0) {
          console.log(`⚠️  ${count} connections still open, forcing shutdown`);
          process.exit(1);
        }
        
        console.log('✅ All connections closed, process terminated');
        process.exit(0);
      });
    });
  } else {
    console.log('⚠️  Server not running, skipping server close');
    clearTimeout(forceShutdownTimer);
    
    // Still close other resources
    console.log('✅ Process terminated (server was not running)');
    process.exit(0);
  }
  
  // Close WebSocket connections
  if (wss) {
    console.log('Closing WebSocket connections...');
    let wsCount = 0;
    wss.clients.forEach((ws) => {
      if (ws.readyState === ws.OPEN) {
        wsCount++;
        ws.close();
      }
    });
    console.log(`Closed ${wsCount} WebSocket connections`);
    
    // Close the WebSocket server
    wss.close((err) => {
      if (err) {
        console.error('Error closing WebSocket server:', err);
      } else {
        console.log('✅ WebSocket server closed');
      }
    });
  }
  
  // Close queue connections
  if (evaluationQueue && isRedisAvailable) {
    console.log('Closing queue connections...');
    try {
      await evaluationQueue.close();
      console.log('✅ Queue closed successfully');
    } catch (err) {
      console.error('Error closing queue:', err);
    }
  } else {
    console.log('⚠️  Queue not available or Redis not connected, skipping queue close');
  }
}

// Handle different shutdown signals
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
  gracefulShutdown('UNCAUGHT_EXCEPTION');
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  gracefulShutdown('UNHANDLED_REJECTION');
});

if (require.main === module) {
  startServer();
}

module.exports = { app, server };
