const WebSocket = require('ws');

let wss;
const userConnections = new Map(); // userId -> Set of WebSocket connections

/**
 * Setup WebSocket server
 */
function setupWebSocketServer(server) {
  wss = new WebSocket.Server({ 
    server,
    path: '/ws',
    clientTracking: true
  });
  
  wss.on('connection', (ws, req) => {
    console.log('New WebSocket connection established');
    
    let userId = null;
    
    // Handle incoming messages
    ws.on('message', (message) => {
      try {
        const data = JSON.parse(message);
        
        switch (data.type) {
          case 'authenticate':
            userId = data.userId;
            addUserConnection(userId, ws);
            ws.send(JSON.stringify({
              type: 'authenticated',
              userId,
              timestamp: new Date().toISOString()
            }));
            console.log(`User ${userId} authenticated via WebSocket`);
            break;
            
          case 'ping':
            ws.send(JSON.stringify({
              type: 'pong',
              timestamp: new Date().toISOString()
            }));
            break;
            
          case 'subscribe_evaluation':
            // Subscribe to evaluation updates for specific submission
            ws.submissionId = data.submissionId;
            ws.send(JSON.stringify({
              type: 'subscribed',
              submissionId: data.submissionId
            }));
            break;
            
          default:
            console.log('Unknown WebSocket message type:', data.type);
        }
        
      } catch (error) {
        console.error('WebSocket message parsing error:', error);
        ws.send(JSON.stringify({
          type: 'error',
          message: 'Invalid message format'
        }));
      }
    });
    
    // Handle connection close
    ws.on('close', (code, reason) => {
      console.log(`WebSocket connection closed: ${code} ${reason}`);
      if (userId) {
        removeUserConnection(userId, ws);
      }
    });
    
    // Handle connection error
    ws.on('error', (error) => {
      console.error('WebSocket error:', error);
      if (userId) {
        removeUserConnection(userId, ws);
      }
    });
    
    // Send welcome message
    ws.send(JSON.stringify({
      type: 'welcome',
      message: 'Connected to Unstop Challenge Evaluator',
      timestamp: new Date().toISOString()
    }));
  });
  
  // Periodic ping to keep connections alive
  setInterval(() => {
    wss.clients.forEach((ws) => {
      if (ws.isAlive === false) {
        return ws.terminate();
      }
      
      ws.isAlive = false;
      ws.ping();
    });
  }, 30000); // 30 seconds
  
  // Handle pong responses
  wss.on('connection', (ws) => {
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });
  });
  
  console.log('✅ WebSocket server setup complete');
  return wss;
}

/**
 * Add user connection to tracking map
 */
function addUserConnection(userId, ws) {
  if (!userConnections.has(userId)) {
    userConnections.set(userId, new Set());
  }
  userConnections.get(userId).add(ws);
}

/**
 * Remove user connection from tracking map
 */
function removeUserConnection(userId, ws) {
  if (userConnections.has(userId)) {
    userConnections.get(userId).delete(ws);
    if (userConnections.get(userId).size === 0) {
      userConnections.delete(userId);
    }
  }
}

/**
 * Broadcast message to specific user
 */
function broadcastToUser(userId, message) {
  if (!userId) return;
  
  const connections = userConnections.get(userId);
  if (!connections || connections.size === 0) {
    console.log(`No active connections for user ${userId}`);
    return;
  }
  
  console.log(`Broadcasting to user ${userId}:`, message);
  
  const messageStr = JSON.stringify({
    ...message,
    timestamp: new Date().toISOString()
  });
  
  connections.forEach((ws) => {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(messageStr);
      } catch (error) {
        console.error(`Failed to send message to user ${userId}:`, error);
        removeUserConnection(userId, ws);
      }
    } else {
      removeUserConnection(userId, ws);
    }
  });
}



/**
 * Get WebSocket server statistics
 */
function getWebSocketStats() {
  if (!wss) {
    return {
      totalConnections: 0,
      activeUsers: 0,
      serverRunning: false
    };
  }
  
  return {
    totalConnections: wss.clients.size,
    activeUsers: userConnections.size,
    serverRunning: true,
    connections: Array.from(userConnections.entries()).map(([userId, connections]) => ({
      userId,
      connectionCount: connections.size
    }))
  };
}


module.exports = {
  setupWebSocketServer,
  broadcastToUser,
  getWebSocketStats
};
