const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const { authMiddleware, optionalAuth } = require('../middleware/auth.middleware');
const { validatePagination } = require('../middleware/validation.middleware');

router.use(authMiddleware);

router.get('/', validatePagination, async (req, res, next) => {
    try {
        const { page, limit, offset, name, risk_level, min_age, max_age, sort_by, sort_order } = req.query;

        let sql = 'SELECT *, ST_AsGeoJSON(geom) as geojson FROM elderly WHERE 1=1';
        const params = [];

        if (name) {
            params.push(`%${name}%`);
            sql += ` AND name LIKE $${params.length}`;
        }

        if (risk_level) {
            params.push(risk_level);
            sql += ` AND alarm_level = $${params.length}`;
        }

        const countResult = await query(sql.replace('SELECT *, ST_AsGeoJSON(geom) as geojson', 'SELECT COUNT(*)'), params);
        const total = parseInt(countResult.rows[0].count);

        const validSortFields = ['id', 'name', 'created_at', 'alarm_level'];
        const sortField = validSortFields.includes(sort_by) ? sort_by : 'created_at';
        const sortDir = sort_order === 'asc' ? 'ASC' : 'DESC';

        sql += ` ORDER BY ${sortField} ${sortDir} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
        params.push(limit, offset);

        const result = await query(sql, params);

        // 颜色到风险等级的映射
        const colorToRiskLevel = {
            '红': '高风险',
            '橙': '中风险',
            '黄': '低风险'
        };

        const features = result.rows.map(row => ({
            type: 'Feature',
            properties: { ...row, geojson: undefined, geom: undefined, risk_level: colorToRiskLevel[row.alarm_level] || row.alarm_level },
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
            `SELECT e.*, ST_AsGeoJSON(e.geom) as geojson,
                    (SELECT json_agg(fm.*) FROM family_members fm WHERE fm.elderly_id = e.id) as family_members
             FROM elderly e WHERE e.id = $1`,
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: '老人信息不存在' });
        }

        // 颜色到风险等级的映射
        const colorToRiskLevel = {
            '红': '高风险',
            '橙': '中风险',
            '黄': '低风险'
        };

        const row = result.rows[0];
        res.json({
            type: 'Feature',
            properties: { ...row, geojson: undefined, geom: undefined, risk_level: colorToRiskLevel[row.alarm_level] || row.alarm_level },
            geometry: row.geojson ? JSON.parse(row.geojson) : null
        });
    } catch (err) {
        next(err);
    }
});

router.post('/', async (req, res, next) => {
    try {
        const { name, lng, lat, address, phone, type, alarm_level, status, device_id, elderly_id, description, media_evidence, assign_to, estimated_arrival_time, dispatch_route } = req.body;

        const result = await query(
            `INSERT INTO elderly (name, lng, lat, address, phone, type, alarm_level, status, device_id, elderly_id, description, media_evidence, assign_to, estimated_arrival_time, dispatch_route, geom)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
                     ST_SetSRID(ST_MakePoint($2, $3), 4326))
             RETURNING *, ST_AsGeoJSON(geom) as geojson`,
            [name, lng, lat, address, phone, type || 'elderly', alarm_level, status, device_id, elderly_id, description, media_evidence, assign_to, estimated_arrival_time, dispatch_route]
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

        // 只更新数据库中实际存在的字段
        const validFields = ['name', 'type', 'address', 'phone', 'alarm_level', 'status', 'device_id', 'elderly_id', 'media_evidence', 'assign_to', 'estimated_arrival_time', 'dispatch_route', 'description'];

        Object.keys(updates).forEach(key => {
            if (['lng', 'lat', 'risk_level', 'age', 'gender', 'id_card', 'health_status', 'emergency_contact', 'emergency_phone', 'medical_history', 'allergy_history', 'mobility_assessment', 'subsidy_type'].includes(key)) return;
            if (validFields.includes(key)) {
                fields.push(`${key} = $${paramIndex}`);
                values.push(updates[key]);
                paramIndex++;
            }
        });

        if (updates.lng !== undefined && updates.lat !== undefined) {
            fields.push(`geom = ST_SetSRID(ST_MakePoint($${paramIndex}, $${paramIndex + 1}), 4326)`);
            values.push(updates.lng, updates.lat);
            paramIndex += 2;
        }



        if (fields.length === 0) {
            return res.status(400).json({ error: '没有有效的更新字段' });
        }

        const result = await query(
            `UPDATE elderly SET ${fields.join(', ')} WHERE id = $1
             RETURNING *, ST_AsGeoJSON(geom) as geojson`,
            values
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: '老人信息不存在' });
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

        const result = await query('DELETE FROM elderly WHERE id = $1 RETURNING id', [id]);

        if (result.rows.length === 0) {
            return res.status(404).json({ error: '老人信息不存在' });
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
             FROM elderly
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

router.get('/statistics/risk', async (req, res, next) => {
    try {
        const result = await query(
            `SELECT alarm_level as risk_level, COUNT(*) as count
             FROM elderly
             GROUP BY alarm_level
             ORDER BY count DESC`
        );

        res.json(result.rows);
    } catch (err) {
        next(err);
    }
});

module.exports = router;