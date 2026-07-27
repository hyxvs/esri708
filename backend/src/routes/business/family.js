const express = require('express');
const router = express.Router();
const { query } = require('../../config/database');
const { authMiddleware } = require('../../middleware/auth.middleware');
const { validatePagination } = require('../../middleware/validation.middleware');

router.use(authMiddleware);

router.get('/', validatePagination, async (req, res, next) => {
    try {
        const { page, limit, offset, elderly_id, name, relationship } = req.query;

        let sql = 'SELECT *, ST_AsGeoJSON(geom) as geojson FROM family_members WHERE 1=1';
        const params = [];

        if (elderly_id) {
            params.push(elderly_id);
            sql += ` AND elderly_id = $${params.length}`;
        }

        if (name) {
            params.push(`%${name}%`);
            sql += ` AND name LIKE $${params.length}`;
        }

        if (relationship) {
            params.push(relationship);
            sql += ` AND relationship = $${params.length}`;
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
            'SELECT *, ST_AsGeoJSON(geom) as geojson FROM family_members WHERE id = $1',
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: '家属信息不存在' });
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
        const { name, relationship, phone, address, lng, lat, elderly_id } = req.body;

        const result = await query(
            `INSERT INTO family_members (name, relationship, phone, address, lng, lat, elderly_id, geom)
             VALUES ($1, $2, $3, $4, $5, $6, $7,
                     ST_SetSRID(ST_MakePoint($5, $6), 4326))
             RETURNING *, ST_AsGeoJSON(geom) as geojson`,
            [name, relationship || '家属', phone, address, lng, lat, elderly_id]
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

        const validFields = ['name', 'relationship', 'phone', 'address'];

        Object.keys(updates).forEach(key => {
            if (['lng', 'lat'].includes(key)) return;
            if (validFields.includes(key)) {
                fields.push(`${key} = $${paramIndex}`);
                values.push(updates[key]);
                paramIndex++;
            }
        });

        if (updates.lng !== undefined && updates.lat !== undefined) {
            fields.push(`geom = ST_SetSRID(ST_MakePoint($${paramIndex}, $${paramIndex + 1}), 4326)`);
            values.push(updates.lng, updates.lat);
        }

        if (fields.length === 0) {
            return res.status(400).json({ error: '没有有效的更新字段' });
        }

        const result = await query(
            `UPDATE family_members SET ${fields.join(', ')} WHERE id = $1
             RETURNING *, ST_AsGeoJSON(geom) as geojson`,
            values
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: '家属信息不存在' });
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

        const result = await query('DELETE FROM family_members WHERE id = $1 RETURNING id', [id]);

        if (result.rows.length === 0) {
            return res.status(404).json({ error: '家属信息不存在' });
        }

        res.json({ message: '删除成功' });
    } catch (err) {
        next(err);
    }
});

router.get('/elderly/:elderlyId', async (req, res, next) => {
    try {
        const { elderlyId } = req.params;

        const result = await query(
            `SELECT fm.*, ST_AsGeoJSON(fm.geom) as geojson,
                    el.name as elderly_name
             FROM family_members fm
             LEFT JOIN elderly el ON fm.elderly_id = el.id
             WHERE fm.elderly_id = $1
             ORDER BY fm.created_at DESC`,
            [elderlyId]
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