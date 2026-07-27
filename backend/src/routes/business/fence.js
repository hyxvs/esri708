const express = require('express');
const router = express.Router();
const { query } = require('../../config/database');
const { authMiddleware } = require('../../middleware/auth.middleware');
const { validatePagination } = require('../../middleware/validation.middleware');

router.use(authMiddleware);

router.get('/', validatePagination, async (req, res, next) => {
    try {
        const { page, limit, offset, elderly_id, status } = req.query;

        let sql = `SELECT f.*, ST_AsGeoJSON(f.geom) as geojson,
                          el.name as elderly_name,
                          ST_X(ST_PointOnSurface(f.geom)) as center_lng,
                          ST_Y(ST_PointOnSurface(f.geom)) as center_lat
                   FROM fences f
                   LEFT JOIN elderly el ON f.elderly_id = el.id
                   WHERE 1=1`;
        const params = [];

        if (elderly_id) {
            params.push(elderly_id);
            sql += ` AND f.elderly_id = $${params.length}`;
        }

        if (status) {
            params.push(status);
            sql += ` AND f.status = $${params.length}`;
        }

        const countResult = await query(
            sql.replace('SELECT f.*, ST_AsGeoJSON(f.geom) as geojson, el.name as elderly_name', 'SELECT COUNT(*)'),
            params
        );
        const total = parseInt(countResult.rows[0].count);

        sql += ` ORDER BY f.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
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
            `SELECT f.*, ST_AsGeoJSON(f.geom) as geojson,
                    el.name as elderly_name,
                    ST_X(ST_PointOnSurface(f.geom)) as center_lng,
                    ST_Y(ST_PointOnSurface(f.geom)) as center_lat
             FROM fences f
             LEFT JOIN elderly el ON f.elderly_id = el.id
             WHERE f.id = $1`,
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: '电子围栏不存在' });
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
        const { name, elderly_id, radius, center_lng, center_lat, status } = req.body;

        const result = await query(
            `INSERT INTO fences (name, elderly_id, radius, lng, lat, status, geom)
             VALUES ($1, $2, $3, $4, $5, $6,
                     ST_Buffer(ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography, $3)::geometry)
             RETURNING *, ST_AsGeoJSON(geom) as geojson`,
            [name || `老人${elderly_id}的围栏`, elderly_id, radius || 500, center_lng, center_lat, status || 'normal']
        );

        const row = result.rows[0];
        res.status(201).json({
            type: 'Feature',
            properties: { ...row, geojson: undefined, geom: undefined, center_lng, center_lat },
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

        const validFields = ['name', 'radius', 'status'];

        Object.keys(updates).forEach(key => {
            if (['lng', 'lat', 'center_lng', 'center_lat'].includes(key)) return;
            if (validFields.includes(key)) {
                fields.push(`${key} = $${paramIndex}`);
                values.push(updates[key]);
                paramIndex++;
            }
        });

        if ((updates.lng !== undefined && updates.lat !== undefined) ||
            (updates.center_lng !== undefined && updates.center_lat !== undefined)) {
            const centerLng = updates.center_lng !== undefined ? updates.center_lng : updates.lng;
            const centerLat = updates.center_lat !== undefined ? updates.center_lat : updates.lat;
            
            if (updates.radius !== undefined) {
                fields.push(`geom = ST_Buffer(ST_SetSRID(ST_MakePoint($${paramIndex}, $${paramIndex + 1}), 4326)::geography, $${paramIndex + 2})::geometry`);
                fields.push(`lng = $${paramIndex}`);
                fields.push(`lat = $${paramIndex + 1}`);
                values.push(centerLng, centerLat, updates.radius);
            } else {
                fields.push(`geom = ST_Buffer(ST_SetSRID(ST_MakePoint($${paramIndex}, $${paramIndex + 1}), 4326)::geography, radius)::geometry`);
                fields.push(`lng = $${paramIndex}`);
                fields.push(`lat = $${paramIndex + 1}`);
                values.push(centerLng, centerLat);
            }
        }

        if (fields.length === 0) {
            return res.status(400).json({ error: '没有有效的更新字段' });
        }

        const result = await query(
            `UPDATE fences SET ${fields.join(', ')} WHERE id = $1
             RETURNING *, ST_AsGeoJSON(geom) as geojson`,
            values
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: '电子围栏不存在' });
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

        const result = await query('DELETE FROM fences WHERE id = $1 RETURNING id', [id]);

        if (result.rows.length === 0) {
            return res.status(404).json({ error: '电子围栏不存在' });
        }

        res.json({ message: '删除成功' });
    } catch (err) {
        next(err);
    }
});

router.put('/:id/status', async (req, res, next) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        const result = await query(
            `UPDATE fences SET status = $1 WHERE id = $2
             RETURNING *, ST_AsGeoJSON(geom) as geojson`,
            [status, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: '电子围栏不存在' });
        }

        const row = result.rows[0];

        if (global.broadcastToAll && status === 'alarm') {
            global.broadcastToAll({
                type: 'fence_alarm',
                data: {
                    type: 'Feature',
                    properties: { ...row, geojson: undefined, geom: undefined },
                    geometry: row.geojson ? JSON.parse(row.geojson) : null
                }
            });
        }

        res.json({
            type: 'Feature',
            properties: { ...row, geojson: undefined, geom: undefined },
            geometry: row.geojson ? JSON.parse(row.geojson) : null
        });
    } catch (err) {
        next(err);
    }
});

router.get('/elderly/:elderlyId', async (req, res, next) => {
    try {
        const { elderlyId } = req.params;

        const result = await query(
            `SELECT f.*, ST_AsGeoJSON(f.geom) as geojson,
                    el.name as elderly_name
             FROM fences f
             LEFT JOIN elderly el ON f.elderly_id = el.id
             WHERE f.elderly_id = $1
             ORDER BY f.created_at DESC`,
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

router.get('/statistics/summary', async (req, res, next) => {
    try {
        const result = await query(`
            SELECT 
                COUNT(*) as total,
                COUNT(*) FILTER (WHERE status = 'alarm') as alarm_count,
                COUNT(*) FILTER (WHERE status = 'normal') as normal_count
            FROM fences
        `);

        res.json(result.rows[0]);
    } catch (err) {
        next(err);
    }
});

router.get('/check-alarm', async (req, res, next) => {
    try {
        const { elderly_id, lng, lat } = req.query;

        if (!elderly_id || !lng || !lat) {
            return res.status(400).json({ error: '缺少参数: elderly_id, lng, lat' });
        }

        const result = await query(
            `SELECT f.*, ST_AsGeoJSON(f.geom) as geojson,
                    el.name as elderly_name,
                    ST_Distance(f.geom::geography, ST_MakePoint($1, $2)::geography) as distance
             FROM fences f
             LEFT JOIN elderly el ON f.elderly_id = el.id
             WHERE f.elderly_id = $3
               AND NOT ST_Contains(f.geom::geometry, ST_SetSRID(ST_MakePoint($1, $2), 4326))
             LIMIT 1`,
            [lng, lat, elderly_id]
        );

        if (result.rows.length > 0) {
            const row = result.rows[0];

            await query(
                'UPDATE fences SET status = $1 WHERE id = $2',
                ['alarm', row.id]
            );

            if (global.broadcastToAll) {
                global.broadcastToAll({
                    type: 'fence_alarm',
                    data: {
                        type: 'Feature',
                        properties: { ...row, geojson: undefined, geom: undefined },
                        geometry: row.geojson ? JSON.parse(row.geojson) : null
                    }
                });
            }

            res.json({
                alarm: true,
                message: '老人已超出电子围栏范围',
                distance: row.distance,
                fence: {
                    type: 'Feature',
                    properties: { ...row, geojson: undefined, geom: undefined },
                    geometry: row.geojson ? JSON.parse(row.geojson) : null
                }
            });
        } else {
            const normalResult = await query(
                `SELECT f.* FROM fences f WHERE f.elderly_id = $1 AND f.status = 'alarm'`,
                [elderly_id]
            );

            if (normalResult.rows.length > 0) {
                await query(
                    'UPDATE fences SET status = $1 WHERE elderly_id = $2',
                    ['normal', elderly_id]
                );
            }

            res.json({
                alarm: false,
                message: '老人在电子围栏范围内'
            });
        }
    } catch (err) {
        next(err);
    }
});

module.exports = router;