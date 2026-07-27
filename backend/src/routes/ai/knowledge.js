const express = require('express');
const router = express.Router();
const { query } = require('../../config/database');
const { authMiddleware } = require('../../middleware/auth.middleware');
const { retrieveByQuestion } = require('../../services/assistant-rag.service');

router.use(authMiddleware);

router.get('/', async (req, res, next) => {
  try {
    const { page = 1, pageSize = 20, q } = req.query;
    const offset = (page - 1) * pageSize;
    
    let sql = 'SELECT id, name, type, title, content, lng, lat, address, phone, created_at, updated_at FROM knowledge_base';
    let params = [];
    let countSql = 'SELECT COUNT(*) as total FROM knowledge_base';
    
    if (q) {
      sql += ' WHERE title ILIKE $1 OR content ILIKE $1 OR name ILIKE $1';
      countSql += ' WHERE title ILIKE $1 OR content ILIKE $1 OR name ILIKE $1';
      params.push(`%${q}%`);
    }
    
    sql += ' ORDER BY created_at DESC OFFSET $' + (params.length + 1) + ' LIMIT $' + (params.length + 2);
    params.push(offset, parseInt(pageSize));
    
    const [dataResult, countResult] = await Promise.all([
      query(sql, params),
      query(countSql, q ? [`%${q}%`] : [])
    ]);
    
    res.json({
      data: dataResult.rows,
      total: parseInt(countResult.rows[0].total),
      page: parseInt(page),
      pageSize: parseInt(pageSize)
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    
    const result = await query(
      'SELECT id, name, type, title, content, lng, lat, address, phone, created_at, updated_at FROM knowledge_base WHERE id = $1',
      [id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: '知识条目不存在' });
    }
    
    res.json(result.rows[0]);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, type, title, content, lng, lat, address, phone } = req.body;
    
    if (!title && !content) {
      return res.status(400).json({ error: '标题或内容不能为空' });
    }
    
    const result = await query(
      `INSERT INTO knowledge_base (name, type, title, content, lng, lat, address, phone, geom)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CASE WHEN $5 IS NOT NULL AND $6 IS NOT NULL THEN ST_SetSRID(ST_MakePoint($5, $6), 4326) ELSE NULL END)
       RETURNING id, name, type, title, content, lng, lat, address, phone, created_at, updated_at`,
      [name || title || '知识库条目', type || 'document', title, content, lng != null ? lng : null, lat != null ? lat : null, address || null, phone || null]
    );
    
    res.status(201).json(result.rows[0]);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, type, title, content, lng, lat, address, phone } = req.body;
    
    const result = await query(
      `UPDATE knowledge_base 
       SET name = COALESCE($1, name), type = COALESCE($2, type), title = COALESCE($3, title), 
           content = COALESCE($4, content), lng = $5, lat = $6, address = COALESCE($7, address), 
           phone = COALESCE($8, phone), 
           geom = CASE WHEN $5 IS NOT NULL AND $6 IS NOT NULL THEN ST_SetSRID(ST_MakePoint($5, $6), 4326) ELSE NULL END
       WHERE id = $9
       RETURNING id, name, type, title, content, lng, lat, address, phone, created_at, updated_at`,
      [name, type, title, content, lng, lat, address, phone, id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: '知识条目不存在' });
    }
    
    res.json(result.rows[0]);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    
    const result = await query(
      'DELETE FROM knowledge_base WHERE id = $1 RETURNING id',
      [id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: '知识条目不存在' });
    }
    
    res.json({ success: true, message: '删除成功' });
  } catch (err) {
    next(err);
  }
});

router.post('/search', async (req, res, next) => {
  try {
    const { question, topK = 10 } = req.body;
    
    if (!question) {
      return res.status(400).json({ error: '搜索问题不能为空' });
    }
    
    const hits = await retrieveByQuestion(question, parseInt(topK));
    
    res.json({
      success: true,
      question,
      hitCount: hits.length,
      results: hits.map(hit => ({
        rank: hit.rank,
        score: hit.score,
        title: hit.title,
        sourceType: hit.sourceType,
        sourceTable: hit.sourceTable,
        sourceId: hit.sourceId,
        snippet: hit.snippet,
        docKey: hit.docKey
      }))
    });
  } catch (err) {
    next(err);
  }
});

router.post('/ai-answer', async (req, res, next) => {
  try {
    const { question, topK = 6 } = req.body;
    
    if (!question) {
      return res.status(400).json({ error: '问题不能为空' });
    }
    
    const hits = await retrieveByQuestion(question, parseInt(topK));
    
    if (hits.length === 0) {
      return res.json({
        success: true,
        answer: '当前知识库中没有找到相关信息，请先添加知识条目或上传文档。',
        sources: [],
        hitCount: 0
      });
    }
    
    const context = hits.map(h => `${h.title}\n${h.snippet}`).join('\n\n');
    const prompt = `基于以下知识库内容，回答用户问题：\n\n${context}\n\n用户问题：${question}\n\n请用中文回答，基于以上内容，不要使用外部知识。`;
    
    const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434';
    const DEFAULT_MODEL = process.env.OLLAMA_MODEL || 'deepseek-r1:8b';
    
    const response = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: DEFAULT_MODEL,
        prompt,
        stream: false,
        options: { temperature: 0.2 }
      })
    });
    
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`AI生成失败: ${text}`);
    }
    
    const payload = await response.json();
    
    res.json({
      success: true,
      answer: payload.response || '未能生成回答',
      sources: hits.map(h => ({
        title: h.title,
        sourceType: h.sourceType,
        score: h.score
      })),
      hitCount: hits.length
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;