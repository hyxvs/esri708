const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const { authMiddleware } = require('../middleware/auth.middleware');

router.use(authMiddleware);

router.get('/', async (req, res, next) => {
    try {
        const result = await query(
            'SELECT *, ST_AsGeoJSON(geom) as geojson FROM knowledge_base ORDER BY created_at DESC'
        );
        
        const features = result.rows.map(row => ({
            type: 'Feature',
            properties: { ...row, geojson: undefined, geom: undefined },
            geometry: row.geojson ? JSON.parse(row.geojson) : null
        }));
        
        res.json({
            type: 'FeatureCollection',
            features
        });
    } catch (err) {
        next(err);
    }
});

router.get('/:id', async (req, res, next) => {
    try {
        const { id } = req.params;
        
        const result = await query(
            'SELECT *, ST_AsGeoJSON(geom) as geojson FROM knowledge_base WHERE id = $1',
            [id]
        );
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: '知识条目不存在' });
        }
        
        const row = result.rows[0];
        res.json({
            type: 'Feature',
            properties: { ...row, geojson: undefined, geom: undefined },
            geometry: row.geojson ? JSON.parse(row.geojson) : null
        });
    } catch (err) {
        next(err);
    }
});

router.post('/', async (req, res, next) => {
    try {
        const { name, type, title, content, lng, lat, address, phone } = req.body;
        
        const result = await query(
            `INSERT INTO knowledge_base (name, type, title, content, lng, lat, address, phone, geom)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, ST_SetSRID(ST_MakePoint($5, $6), 4326))
             RETURNING *, ST_AsGeoJSON(geom) as geojson`,
            [name, type, title, content, lng, lat, address, phone]
        );
        
        const row = result.rows[0];
        res.status(201).json({
            type: 'Feature',
            properties: { ...row, geojson: undefined, geom: undefined },
            geometry: row.geojson ? JSON.parse(row.geojson) : null
        });
    } catch (err) {
        next(err);
    }
});

router.get('/search', async (req, res, next) => {
    try {
        const { q, limit = 10 } = req.query;
        
        const result = await query(
            `SELECT *, ST_AsGeoJSON(geom) as geojson
             FROM knowledge_base
             WHERE title ILIKE $1 OR content ILIKE $1
             ORDER BY created_at DESC
             LIMIT $2`,
            [`%${q}%`, limit]
        );
        
        const features = result.rows.map(row => ({
            type: 'Feature',
            properties: { ...row, geojson: undefined, geom: undefined },
            geometry: row.geojson ? JSON.parse(row.geojson) : null
        }));
        
        res.json({
            type: 'FeatureCollection',
            features
        });
    } catch (err) {
        next(err);
    }
});

module.exports = router;
