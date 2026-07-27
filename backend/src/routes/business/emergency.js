const express = require('express');
const router = express.Router();
const { query } = require('../../config/database');
const { optionalAuth } = require('../../middleware/auth.middleware');
const { validatePagination } = require('../../middleware/validation.middleware');

router.use(optionalAuth);

router.get('/', validatePagination, async (req, res, next) => {
    try {
        const { page, limit, offset, status, type, level } = req.query;
        
        let sql = `SELECT e.*, ST_AsGeoJSON(e.geom) as geojson,
                          el.name as elderly_name, s.name as staff_name
                   FROM emergencies e
                   LEFT JOIN elderly el ON e.elderly_id = el.id
                   LEFT JOIN staff s ON e.assign_to = s.id
                   WHERE 1=1`;
        const params = [];
        
        if (status) {
            params.push(status);
            sql += ` AND e.status = $${params.length}`;
        }
        
        if (type) {
            params.push(type);
            sql += ` AND e.type = $${params.length}`;
        }
        
        if (level) {
            params.push(level);
            sql += ` AND e.alarm_level = $${params.length}`;
        }
        
        const countResult = await query(
            sql.replace('SELECT e.*, ST_AsGeoJSON(e.geom) as geojson, el.name as elderly_name, s.name as staff_name', 'SELECT COUNT(*)'),
            params
        );
        const total = parseInt(countResult.rows[0].count);
        
        sql += ` ORDER BY e.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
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
            `SELECT e.*, ST_AsGeoJSON(e.geom) as geojson,
                    el.name as elderly_name, el.phone as elderly_phone,
                    s.name as staff_name, s.phone as staff_phone
             FROM emergencies e
             LEFT JOIN elderly el ON e.elderly_id = el.id
             LEFT JOIN staff s ON e.assign_to = s.id
             WHERE e.id = $1`,
            [id]
        );
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: '紧急事件不存在' });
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
        const { name, type, lng, lat, address, elderly_id, alarm_level, device_id, description } = req.body;
        
        const eventName = name || `紧急事件-${type || 'other'}`;
        const eventAddress = address || '';
        const eventDeviceId = device_id || null;
        
        const result = await query(
            `INSERT INTO emergencies (name, type, lng, lat, address, elderly_id, alarm_level, 
             device_id, description, status, geom)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, '待处理', 
                     ST_SetSRID(ST_MakePoint($3, $4), 4326))
             RETURNING *, ST_AsGeoJSON(geom) as geojson`,
            [eventName, type, lng, lat, eventAddress, elderly_id, alarm_level, eventDeviceId, description]
        );
        
        const row = result.rows[0];
        
        if (global.broadcastToAll) {
            global.broadcastToAll({
                type: 'new_emergency',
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

router.put('/:id/status', async (req, res, next) => {
    try {
        const { id } = req.params;
        const { status, assign_to } = req.body;
        
        const result = await query(
            `UPDATE emergencies SET status = $1, assign_to = $2 WHERE id = $3
             RETURNING *, ST_AsGeoJSON(geom) as geojson`,
            [status, assign_to, id]
        );
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: '紧急事件不存在' });
        }
        
        const row = result.rows[0];
        
        if (global.broadcastToAll) {
            global.broadcastToAll({
                type: 'emergency_update',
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

router.post('/:id/assign', async (req, res, next) => {
    try {
        const { id } = req.params;
        const { staff_id } = req.body;
        
        const emergencyResult = await query(
            `SELECT e.*, ST_AsGeoJSON(e.geom) as geojson FROM emergencies e WHERE e.id = $1`,
            [id]
        );
        
        if (emergencyResult.rows.length === 0) {
            return res.status(404).json({ error: '紧急事件不存在' });
        }
        
        const emergency = emergencyResult.rows[0];
        
        const staffResult = await query(
            `SELECT *, ST_AsGeoJSON(geom) as geojson FROM staff WHERE id = $1`,
            [staff_id]
        );
        
        if (staffResult.rows.length === 0) {
            return res.status(404).json({ error: '工作人员不存在' });
        }
        
        const staff = staffResult.rows[0];
        
        const dispatchResult = await query(
            `INSERT INTO dispatch_records (name, type, lng, lat, emergency_id, staff_id, 
             dispatch_time, status, success_rate, geom)
             VALUES ($1, 'dispatch', $2, $3, $4, $5, NOW(), '待接单', 0.9, 
                     ST_SetSRID(ST_MakePoint($2, $3), 4326))
             RETURNING *`,
            [`${staff.name}的派单`, emergency.lng, emergency.lat, id, staff_id]
        );
        
        await query(
            `UPDATE emergencies SET status = '已转派', assign_to = $1 WHERE id = $2`,
            [staff_id, id]
        );
        
        if (global.broadcastToAll) {
            global.broadcastToAll({
                type: 'new_dispatch',
                data: dispatchResult.rows[0]
            });
        }
        
        res.json({
            emergency: {
                type: 'Feature',
                properties: { ...emergency, geojson: undefined, geom: undefined },
                geometry: emergency.geojson ? JSON.parse(emergency.geojson) : null
            },
            dispatch: dispatchResult.rows[0]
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
                COUNT(*) FILTER (WHERE status = '待处理') as pending,
                COUNT(*) FILTER (WHERE status = '处理中') as processing,
                COUNT(*) FILTER (WHERE status = '已转派') as assigned,
                COUNT(*) FILTER (WHERE status = '已结案') as completed,
                COUNT(*) FILTER (WHERE status = '误报') as false_alarm,
                COUNT(*) FILTER (WHERE alarm_level = '红') as red_level,
                COUNT(*) FILTER (WHERE alarm_level = '橙') as orange_level,
                COUNT(*) FILTER (WHERE alarm_level = '黄') as yellow_level
            FROM emergencies
        `);
        
        res.json(result.rows[0]);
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
            `UPDATE emergencies SET ${fields.join(', ')} WHERE id = $1 
             RETURNING *, ST_AsGeoJSON(geom) as geojson`,
            values
        );
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: '紧急事件不存在' });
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
        
        const result = await query('DELETE FROM emergencies WHERE id = $1 RETURNING id', [id]);
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: '紧急事件不存在' });
        }
        
        res.json({ message: '删除成功' });
    } catch (err) {
        next(err);
    }
});

module.exports = router;
