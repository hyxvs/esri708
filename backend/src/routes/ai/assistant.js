const express = require('express');
const { optionalAuth } = require('../../middleware/auth.middleware');
const {
    chatWithRagAgent,
    streamChatWithRagAgent,
    rebuildKnowledgeBase,
    getRagStatus,
    warmupRagKnowledgeBase,
    ensureKnowledgeBaseReady
} = require('../../services/assistant-rag.service');

const router = express.Router();

const DEFAULT_MODEL = process.env.OLLAMA_MODEL || 'deepseek-r1:8b';
const MAX_MESSAGE_LENGTH = 4000;

function sendSseEvent(res, payload) {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

router.use(optionalAuth);

router.get('/rag/status', async (_req, res, next) => {
    try {
        await ensureKnowledgeBaseReady();
        res.json({
            success: true,
            data: getRagStatus()
        });
    } catch (error) {
        next(error);
    }
});

router.post('/rag/rebuild', async (_req, res, next) => {
    try {
        const status = await rebuildKnowledgeBase({ trigger: 'manual-api' });
        res.json({
            success: true,
            message: 'RAG knowledge base rebuilt',
            data: status
        });
    } catch (error) {
        next(error);
    }
});

router.post('/chat', async (req, res, next) => {
    try {
        const message = String(req.body?.message || '').trim();
        const model = String(req.body?.model || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
        const context = req.body?.context && typeof req.body.context === 'object' ? req.body.context : {};
        const history = Array.isArray(req.body?.history) ? req.body.history : [];

        if (!message) {
            return res.status(400).json({ success: false, message: 'message is required' });
        }

        if (message.length > MAX_MESSAGE_LENGTH) {
            return res.status(400).json({
                success: false,
                message: `message length must be <= ${MAX_MESSAGE_LENGTH}`
            });
        }

        const data = await chatWithRagAgent({
            message,
            model,
            history,
            context
        });

        res.json({
            success: true,
            data
        });
    } catch (error) {
        next(error);
    }
});

router.post('/chat/stream', async (req, res, next) => {
    const abortController = new AbortController();

    req.on('close', () => {
        abortController.abort();
    });

    try {
        const message = String(req.body?.message || '').trim();
        const model = String(req.body?.model || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
        const context = req.body?.context && typeof req.body.context === 'object' ? req.body.context : {};
        const history = Array.isArray(req.body?.history) ? req.body.history : [];

        if (!message) {
            return res.status(400).json({ success: false, message: 'message is required' });
        }

        if (message.length > MAX_MESSAGE_LENGTH) {
            return res.status(400).json({
                success: false,
                message: `message length must be <= ${MAX_MESSAGE_LENGTH}`
            });
        }

        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        if (typeof res.flushHeaders === 'function') {
            res.flushHeaders();
        }

        sendSseEvent(res, {
            type: 'status',
            phase: 'accepted',
            label: '请求已接收，正在准备 RAG 检索'
        });

        await streamChatWithRagAgent({
            message,
            model,
            history,
            context,
            signal: abortController.signal,
            onEvent: (payload) => {
                if (!res.writableEnded) {
                    sendSseEvent(res, payload);
                }
            }
        });

        if (!res.writableEnded) {
            res.end();
        }
    } catch (error) {
        if (!res.headersSent) {
            return next(error);
        }

        if (!res.writableEnded) {
            sendSseEvent(res, {
                type: 'error',
                message: error instanceof Error ? error.message : String(error)
            });
            res.end();
        }
    }
});

warmupRagKnowledgeBase();

module.exports = router;
