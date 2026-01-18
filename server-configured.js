// ============================================
// PULSE - Discord Presence Server
// ============================================
// Configured for Owner & Co-Owner
// ============================================

const express = require('express');
const WebSocket = require('ws');
const cors = require('cors');
const NodeCache = require('node-cache');

const app = express();
const PORT = process.env.PORT || 3000;

// ============================================
// CONFIGURATION
// ============================================

const CONFIG = {
  LANYARD_WS: 'wss://api.lanyard.rest/socket',
  LANYARD_API: 'https://api.lanyard.rest/v1/users',
  CACHE_TTL: 60, // Cache for 60 seconds
  HEARTBEAT_INTERVAL: 30000,
  MAX_RECONNECT: 5,
  DEBUG: process.env.DEBUG === 'true' || false
};

// ============================================
// YOUR DISCORD USER IDS
// ============================================

const TRACKED_USERS = [
  '1009632785679515798', // Owner (PULSE)
  '824435453327310879'   // Co-Owner (PULSE)
];

console.log(`
╔════════════════════════════════════════╗
║       PULSE Discord Server v1.0        ║
╚════════════════════════════════════════╝

Configuration:
  Owner ID:    1009632785679515798
  Co-Owner ID: 824435453327310879
  Total Users: ${TRACKED_USERS.length}
  
Discord Server: https://discord.gg/mmmRp9zb
Lanyard Status: Connecting...
`);

// ============================================
// STATE & CACHE
// ============================================

const cache = new NodeCache({ stdTTL: CONFIG.CACHE_TTL });
let ws = null;
let heartbeatInterval = null;
let reconnectAttempts = 0;

// ============================================
// MIDDLEWARE
// ============================================

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Request logging
app.use((req, res, next) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.path}`);
  next();
});

// ============================================
// LANYARD WEBSOCKET CONNECTION
// ============================================

function connectToLanyard() {
  if (ws && ws.readyState === WebSocket.OPEN) {
    console.log('✓ WebSocket already connected');
    return;
  }

  if (reconnectAttempts >= CONFIG.MAX_RECONNECT) {
    console.error('✗ Max reconnection attempts reached');
    console.log('→ Switching to REST API only mode');
    return;
  }

  console.log('→ Connecting to Lanyard WebSocket...');
  ws = new WebSocket(CONFIG.LANYARD_WS);

  ws.on('open', () => {
    console.log('✓ Connected to Lanyard');
    reconnectAttempts = 0;

    // Subscribe to both users
    ws.send(JSON.stringify({
      op: 2,
      d: { subscribe_to_ids: TRACKED_USERS }
    }));
    
    console.log(`✓ Subscribed to ${TRACKED_USERS.length} users`);
  });

  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(data);

      // Handle heartbeat
      if (msg.op === 1) {
        if (CONFIG.DEBUG) console.log('← Heartbeat request received');
        startHeartbeat(msg.d.heartbeat_interval);
      }

      // Handle initial state
      if (msg.op === 0 && msg.t === 'INIT_STATE') {
        const userCount = Object.keys(msg.d).length;
        console.log(`✓ Received initial state for ${userCount} user(s)`);
        
        Object.entries(msg.d).forEach(([userId, presence]) => {
          updateCache(userId, presence);
          logUserStatus(userId, presence);
        });
      }

      // Handle presence updates
      if (msg.op === 0 && msg.t === 'PRESENCE_UPDATE') {
        const userId = msg.d.discord_user.id;
        console.log(`↻ Presence update for user: ${getUserLabel(userId)}`);
        updateCache(userId, msg.d);
        logUserStatus(userId, msg.d);
      }

    } catch (error) {
      console.error('✗ Error parsing WebSocket message:', error.message);
    }
  });

  ws.on('error', (error) => {
    console.error('✗ WebSocket error:', error.message);
  });

  ws.on('close', (code, reason) => {
    console.log(`✗ WebSocket closed (Code: ${code})`);
    if (reason) console.log(`  Reason: ${reason}`);
    
    if (heartbeatInterval) {
      clearInterval(heartbeatInterval);
      heartbeatInterval = null;
    }

    // Attempt reconnection
    if (reconnectAttempts < CONFIG.MAX_RECONNECT) {
      reconnectAttempts++;
      console.log(`→ Reconnecting in 5s (attempt ${reconnectAttempts}/${CONFIG.MAX_RECONNECT})...`);
      
      setTimeout(() => {
        connectToLanyard();
      }, 5000);
    } else {
      console.log('→ Max reconnect attempts reached, using REST API fallback');
    }
  });
}

function startHeartbeat(interval) {
  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
  }

  if (CONFIG.DEBUG) console.log(`✓ Heartbeat started (every ${interval}ms)`);
  
  heartbeatInterval = setInterval(() => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ op: 3 }));
      if (CONFIG.DEBUG) console.log('→ Heartbeat sent');
    }
  }, interval);
}

function updateCache(userId, presence) {
  cache.set(userId, presence);
  if (CONFIG.DEBUG) console.log(`✓ Cached data for ${getUserLabel(userId)}`);
}

function getUserLabel(userId) {
  if (userId === '1009632785679515798') return 'Owner';
  if (userId === '824435453327310879') return 'Co-Owner';
  return userId;
}

function logUserStatus(userId, presence) {
  const user = presence.discord_user;
  const status = presence.discord_status || 'offline';
  const displayName = user.display_name || user.global_name || user.username;
  
  console.log(`  ${getUserLabel(userId)}: ${displayName} - ${status.toUpperCase()}`);
}

// ============================================
// API ENDPOINTS
// ============================================

// Get all tracked users
app.get('/api/discord/users', async (req, res) => {
  try {
    const users = {};

    for (const userId of TRACKED_USERS) {
      // Check cache first
      let presence = cache.get(userId);

      // If not cached, fetch from Lanyard
      if (!presence) {
        console.log(`→ Cache miss for ${getUserLabel(userId)}, fetching from API...`);
        presence = await fetchFromLanyard(userId);
        if (presence) {
          updateCache(userId, presence);
        }
      }

      if (presence) {
        users[userId] = formatPresence(presence);
      }
    }

    res.json({
      success: true,
      data: users,
      cached: true,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('✗ Error fetching users:', error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch Discord users'
    });
  }
});

// Get specific user
app.get('/api/discord/users/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    // Verify user is tracked
    if (!TRACKED_USERS.includes(userId)) {
      return res.status(404).json({
        success: false,
        error: 'User not tracked'
      });
    }

    // Check cache
    let presence = cache.get(userId);

    // If not cached, fetch from Lanyard
    if (!presence) {
      console.log(`→ Cache miss for ${getUserLabel(userId)}, fetching from API...`);
      presence = await fetchFromLanyard(userId);
      if (presence) {
        updateCache(userId, presence);
      }
    }

    if (!presence) {
      return res.status(404).json({
        success: false,
        error: 'User not found in Lanyard'
      });
    }

    res.json({
      success: true,
      data: formatPresence(presence),
      cached: !!cache.get(userId),
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('✗ Error fetching user:', error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch Discord user'
    });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  const health = {
    status: 'ok',
    websocket: ws ? ws.readyState === WebSocket.OPEN : false,
    cache_size: cache.keys().length,
    tracked_users: TRACKED_USERS.length,
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString()
  };

  console.log('→ Health check:', JSON.stringify(health));
  res.json(health);
});

// Clear cache (for testing)
app.post('/api/cache/clear', (req, res) => {
  const keys = cache.keys();
  cache.flushAll();
  console.log(`✓ Cache cleared (${keys.length} items removed)`);
  
  res.json({
    success: true,
    message: 'Cache cleared',
    items_removed: keys.length
  });
});

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    service: 'PULSE Discord API',
    version: '1.0.0',
    endpoints: {
      users: '/api/discord/users',
      user: '/api/discord/users/:userId',
      health: '/api/health'
    },
    tracked_users: TRACKED_USERS.length,
    discord_server: 'https://discord.gg/mmmRp9zb'
  });
});

// ============================================
// HELPER FUNCTIONS
// ============================================

async function fetchFromLanyard(userId) {
  try {
    const response = await fetch(`${CONFIG.LANYARD_API}/${userId}`);
    const data = await response.json();

    if (data.success && data.data) {
      console.log(`✓ Fetched ${getUserLabel(userId)} from Lanyard API`);
      return data.data;
    }

    console.log(`✗ User ${getUserLabel(userId)} not found in Lanyard`);
    return null;
  } catch (error) {
    console.error(`✗ Error fetching from Lanyard API:`, error.message);
    return null;
  }
}

function formatPresence(presence) {
  if (!presence || !presence.discord_user) {
    return null;
  }

  const user = presence.discord_user;
  const status = presence.discord_status || 'offline';

  // Get custom status if available
  let customStatus = null;
  if (presence.activities) {
    const custom = presence.activities.find(a => a.type === 4);
    if (custom && custom.state) {
      customStatus = custom.state;
    }
  }

  // Format avatar URL
  const avatarUrl = user.avatar
    ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128`
    : 'https://cdn.discordapp.com/embed/avatars/0.png';

  return {
    id: user.id,
    username: user.username,
    displayName: user.display_name || user.global_name || user.username,
    avatar: avatarUrl,
    status: status,
    customStatus: customStatus,
    activities: presence.activities || [],
    role: getUserLabel(user.id)
  };
}

// ============================================
// SERVER STARTUP
// ============================================

app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════╗
║     PULSE Server Running               ║
╚════════════════════════════════════════╝
  
  🌐 Server URL: http://localhost:${PORT}
  
  API Endpoints:
  ├─ All Users:  GET  /api/discord/users
  ├─ Owner:      GET  /api/discord/users/1009632785679515798
  ├─ Co-Owner:   GET  /api/discord/users/824435453327310879
  └─ Health:     GET  /api/health
  
  Configuration:
  ├─ Cache TTL:      ${CONFIG.CACHE_TTL}s
  ├─ Debug Mode:     ${CONFIG.DEBUG}
  └─ Tracked Users:  ${TRACKED_USERS.length}
  
  Status:
  └─ Starting WebSocket connection to Lanyard...
  `);

  // Connect to Lanyard
  connectToLanyard();
});

// ============================================
// GRACEFUL SHUTDOWN
// ============================================

function shutdown(signal) {
  console.log(`\n${signal} received, shutting down gracefully...`);
  
  if (ws) {
    console.log('→ Closing WebSocket connection');
    ws.close();
  }
  
  if (heartbeatInterval) {
    console.log('→ Clearing heartbeat interval');
    clearInterval(heartbeatInterval);
  }
  
  console.log('✓ Cleanup complete');
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Handle uncaught errors
process.on('unhandledRejection', (reason, promise) => {
  console.error('✗ Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('✗ Uncaught Exception:', error);
  shutdown('UNCAUGHT_EXCEPTION');
});
