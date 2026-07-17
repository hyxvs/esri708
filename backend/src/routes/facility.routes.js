const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const { authMiddleware } = require('../middleware/auth.middleware');
const { validatePagination } = require('../middleware/validation.middleware');

router.use(authMiddleware);

router.get('/', validatePagination, async (req, res, next) => {
    try {
        const { page, limit, offset, type, status } = req.query;
        
        let sql = 'SELECT *, ST_AsGeoJSON(geom) as geojson FROM facilities WHERE 1=1';
        const params = [];
        
        if (type) {
            params.push(type);
            sql += ` AND type = $${params.length}`;
        }
        
        if (status) {
            params.push(status);
            sql += ` AND status = $${params.length}`;
        }
        
        const countResult = await query(
            sql.replace('SELECT *, ST_AsGeoJSON(geom) as geojson', 'SELECT COUNT(*)'),
            params
        );
        const total = parseInt(countResult.rows[0].count);
        
        sql += ` ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
        params.push(limit, offset);
        
        const result = await query(sql, params);
        
        const features = result.rows.map(row => ({
            type: 'Feature',
            properties: { ...row, geojson: undefined, geom: undefined },
            geometry: row.geojson ? JSON.parse(row.geojson) : null
        }));
        
        res.json({
            type: 'FeatureCollection',
            features,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        });
    } catch (err) {
        next(err);
    }
});

router.get('/:id', async (req, res, next) => {
    try {
        const { id } = req.params;
        
        const result = await query(
            'SELECT *, ST_AsGeoJSON(geom) as geojson FROM facilities WHERE id = $1',
            [id]
        );
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: '设施不存在' });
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
        const { name, type, lng, lat, address, phone, operator, bed_count, 
                meal_count, medical_ratio, fee_standard, service_radius, status } = req.body;
        
        const result = await query(
            `INSERT INTO facilities (name, type, lng, lat, address, phone, operator, 
             bed_count, meal_count, medical_ratio, fee_standard, service_radius, status, geom)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 
                     ST_SetSRID(ST_MakePoint($3, $4), 4326))
             RETURNING *, ST_AsGeoJSON(geom) as geojson`,
            [name, type, lng, lat, address, phone, operator, bed_count, 
             meal_count, medical_ratio, fee_standard, service_radius, status]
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

router.put('/:id', async (req, res, next) => {
    try {
        const { id } = req.params;
        const updates = req.body;
        
        const fields = [];
        const values = [id];
        let paramIndex = 2;
        
        Object.keys(updates).forEach(key => {
            if (['lng', 'lat'].includes(key)) return;
            fields.push(`${key} = $${paramIndex}`);
            values.push(updates[key]);
            paramIndex++;
        });
        
        if (updates.lng && updates.lat) {
            fields.push(`geom = ST_SetSRID(ST_MakePoint($${paramIndex}, $${paramIndex + 1}), 4326)`);
            values.push(updates.lng, updates.lat);
        }
        
        const result = await query(
            `UPDATE facilities SET ${fields.join(', ')} WHERE id = $1 
             RETURNING *, ST_AsGeoJSON(geom) as geojson`,
            values
        );
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: '设施不存在' });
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

router.delete('/:id', async (req, res, next) => {
    try {
        const { id } = req.params;
        
        const result = await query('DELETE FROM facilities WHERE id = $1 RETURNING id', [id]);
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: '设施不存在' });
        }
        
        res.json({ message: '删除成功' });
    } catch (err) {
        next(err);
    }
});

router.get('/spatial/within', async (req, res, next) => {
    try {
        const { lng, lat, radius } = req.query;
        
        const result = await query(
            `SELECT *, ST_AsGeoJSON(geom) as geojson,
                    ST_Distance(geom::geography, ST_MakePoint($1, $2)::geography) as distance
             FROM facilities
             WHERE ST_DWithin(geom::geography, ST_MakePoint($1, $2)::geography, $3)
             ORDER BY distance`,
            [lng, lat, radius]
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

router.get('/statistics/type', async (req, res, next) => {
    try {
        const result = await query(
            `SELECT type, COUNT(*) as count,
                    SUM(bed_count) as total_beds,
                    AVG(service_radius) as avg_service_radius
             FROM facilities
             GROUP BY type
             ORDER BY count DESC`
        );
        
        res.json(result.rows);
    } catch (err) {
        next(err);
    }
});

module.exports = router;
