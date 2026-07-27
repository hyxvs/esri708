require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const { createServer } = require('http');
const { WebSocketServer } = require('ws');
const path = require('path');

const db = require('./config/database');
const authRoutes = require('./routes/auth/auth');
const elderlyRoutes = require('./routes/business/elderly');
const emergencyRoutes = require('./routes/business/emergency');
const facilityRoutes = require('./routes/business/facility');
const staffRoutes = require('./routes/business/staff');
const dashboardRoutes = require('./routes/analytics/dashboard');
const mapRoutes = require('./routes/map/map');
const alarmRoutes = require('./routes/business/alarm');
const dispatchRoutes = require('./routes/business/dispatch');
const familyRoutes = require('./routes/business/family');
const fenceRoutes = require('./routes/business/fence');
const knowledgeRoutes = require('./routes/ai/knowledge');
const predictionRoutes = require('./routes/analytics/prediction');
const maddpgRoutes = require('./routes/analytics/maddpg');
const coverageRoutes = require('./routes/analytics/coverage');
const spatialRoutes = require('./routes/map/spatial');
const adminRoutes = require('./routes/admin/admin');
const assistantRoutes = require('./routes/ai/assistant');

const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ server });

app.use(helmet());
app.use(cors({
    origin: process.env.CORS_ORIGIN || '*',
    credentials: true
}));
app.use(morgan('combined'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5000,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: '请求过于频繁，请稍后再试' }
});
app.use('/api/', limiter);

// Stricter limit on auth endpoints to mitigate brute-force attempts
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 50,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: '登录尝试过于频繁，请稍后再试' }
});
app.use('/api/auth', authLimiter);

app.use('/api/auth', authRoutes);
app.use('/api/elderly', elderlyRoutes);
app.use('/api/emergency', emergencyRoutes);
app.use('/api/facility', facilityRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/map', mapRoutes);
app.use('/api/alarm', alarmRoutes);
app.use('/api/dispatch', dispatchRoutes);
app.use('/api/family-members', familyRoutes);
app.use('/api/fences', fenceRoutes);
app.use('/api/knowledge', knowledgeRoutes);
app.use('/api/prediction', predictionRoutes);
app.use('/api/maddpg', maddpgRoutes);
app.use('/api/coverage', coverageRoutes);
app.use('/api/spatial', spatialRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/assistant', assistantRoutes);

app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({
        error: '服务器内部错误',
        message: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
});

const wsClients = new Map();

wss.on('connection', (ws, req) => {
    const clientId = Date.now();
    wsClients.set(clientId, ws);

    console.log(`WebSocket client connected: ${clientId}`);

    ws.on('message', (message) => {
        try {
            const data = JSON.parse(message);
            handleWebSocketMessage(ws, data, wsClients);
        } catch (err) {
            console.error('WebSocket message error:', err);
        }
    });

    ws.on('close', () => {
        wsClients.delete(clientId);
        console.log(`WebSocket client disconnected: ${clientId}`);
    });

    ws.send(JSON.stringify({ type: 'connected', clientId }));
});

function handleWebSocketMessage(ws, data, clients) {
    switch (data.type) {
        case 'subscribe':
            ws.subscriptions = ws.subscriptions || [];
            ws.subscriptions.push(data.channel);
            break;
        case 'alarm':
            broadcastToAll({ type: 'alarm', data: data.payload });
            break;
        case 'location_update':
            broadcastToAll({ type: 'location_update', data: data.payload });
            break;
        default:
            ws.send(JSON.stringify({ type: 'echo', data }));
    }
}

function broadcastToAll(message) {
    if (!global.wsClients) return;
    const messageStr = JSON.stringify(message);
    global.wsClients.forEach((client) => {
        if (client.readyState === 1) {
            client.send(messageStr);
        }
    });
}

global.wsClients = wsClients;
global.broadcastToAll = broadcastToAll;

const PORT = process.env.PORT || 3000;

async function startServer() {
    try {
        await db.query('SELECT NOW()');
        console.log('Database connected successfully');

        server.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
            console.log(`WebSocket server running on ws://localhost:${PORT}`);
        });
    } catch (err) {
        console.error('Failed to start server:', err);
        process.exit(1);
    }
}

startServer();

process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down gracefully');
    server.close(() => {
        console.log('Server closed');
        process.exit(0);
    });
});
