const express = require('express');
const router = express.Router();
const { query } = require('../../config/database');
const { authMiddleware } = require('../../middleware/auth.middleware');
const { validatePagination } = require('../../middleware/validation.middleware');

router.use(authMiddleware);

router.get('/', validatePagination, async (req, res, next) => {
    try {
        const { page, limit, offset, type, level, status, start_date, end_date } = req.query;
        
        let sql = `SELECT a.*, ST_AsGeoJSON(a.geom) as geojson, e.name as elderly_name
                   FROM alarm_records a
                   LEFT JOIN elderly e ON a.elderly_id = e.id
                   WHERE 1=1`;
        const params = [];
        
        if (type) {
            params.push(type);
            sql += ` AND a.type = $${params.length}`;
        }
        
        if (level) {
            params.push(level);
            sql += ` AND a.level = $${params.length}`;
        }
        
        if (status) {
            params.push(status);
            sql += ` AND a.status = $${params.length}`;
        }
        
        if (start_date) {
            params.push(start_date);
            sql += ` AND a.trigger_time >= $${params.length}`;
        }
        
        if (end_date) {
            params.push(end_date);
            sql += ` AND a.trigger_time <= $${params.length}`;
        }
        
        const countResult = await query(
            sql.replace('SELECT a.*, ST_AsGeoJSON(a.geom) as geojson, e.name as elderly_name', 'SELECT COUNT(*)'),
            params
        );
        const total = parseInt(countResult.rows[0].count);
        
        sql += ` ORDER BY a.trigger_time DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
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

router.get('/recent', async (req, res, next) => {
    try {
        const { limit = 5 } = req.query;

        const result = await query(
            `SELECT a.id, a.type, a.level::varchar as level, a.status,
                    a.trigger_time, a.address, e.name as elderly_name,
                    ST_AsGeoJSON(a.geom) as geojson
             FROM alarm_records a
             LEFT JOIN elderly e ON a.elderly_id = e.id
             ORDER BY a.trigger_time DESC
             LIMIT $1`,
            [parseInt(limit)]
        );

        const alarms = result.rows.map(row => ({
            id: row.id,
            type: row.type,
            level: row.level,
            status: row.status,
            trigger_time: row.trigger_time,
            address: row.address,
            elderly_name: row.elderly_name,
            geometry: row.geojson ? JSON.parse(row.geojson) : null
        }));

        res.json({ alarms });
    } catch (err) {
        next(err);
    }
});

router.get('/:id', async (req, res, next) => {
    try {
        const { id } = req.params;
        
        const result = await query(
            `SELECT a.*, ST_AsGeoJSON(a.geom) as geojson, e.name as elderly_name, e.phone as elderly_phone
             FROM alarm_records a
             LEFT JOIN elderly e ON a.elderly_id = e.id
             WHERE a.id = $1`,
            [id]
        );
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: '告警记录不存在' });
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
        const { name, type, lng, lat, address, elderly_id, level, trigger_time, status, description } = req.body;
        
        const result = await query(
            `INSERT INTO alarm_records (name, type, lng, lat, address, elderly_id, level, trigger_time, status, description, geom)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, ST_SetSRID(ST_MakePoint($3, $4), 4326))
             RETURNING *, ST_AsGeoJSON(geom) as geojson`,
            [name, type, lng, lat, address, elderly_id, level, trigger_time || new Date(), status || '待处理', description]
        );
        
        const row = result.rows[0];
        
        if (global.broadcastToAll) {
            global.broadcastToAll({
                type: 'new_alarm',
                data: {
                    type: 'Feature',
                    properties: { ...row, geojson: undefined, geom: undefined },
                    geometry: row.geojson ? JSON.parse(row.geojson) : null
                }
            });
        }
        
        res.status(201).json({
            type: 'Feature',
            properties: { ...row, geojson: undefined, geom: undefined },
            geometry: row.geojson ? JSON.parse(row.geojson) : null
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
                COUNT(*) FILTER (WHERE DATE(trigger_time) = CURRENT_DATE) as today,
                COUNT(*) FILTER (WHERE level = '红') as red,
                COUNT(*) FILTER (WHERE level = '橙') as orange,
                COUNT(*) FILTER (WHERE level = '黄') as yellow,
                COUNT(*) FILTER (WHERE status = '待处理') as pending,
                COUNT(*) FILTER (WHERE status = '已结案') as completed
            FROM alarm_records
        `);
        
        res.json(result.rows[0]);
    } catch (err) {
        next(err);
    }
});

router.get('/statistics/type', async (req, res, next) => {
    try {
        const result = await query(
            `SELECT type, COUNT(*) as count
             FROM alarm_records
             GROUP BY type
             ORDER BY count DESC`
        );
        
        res.json(result.rows);
    } catch (err) {
        next(err);
    }
});

router.get('/statistics/hourly', async (req, res, next) => {
    try {
        const result = await query(
            `SELECT EXTRACT(HOUR FROM trigger_time) as hour, COUNT(*) as count
             FROM alarm_records
             WHERE trigger_time >= NOW() - INTERVAL '7 days'
             GROUP BY hour
             ORDER BY hour`
        );
        
        res.json(result.rows);
    } catch (err) {
        next(err);
    }
});

module.exports = router;
