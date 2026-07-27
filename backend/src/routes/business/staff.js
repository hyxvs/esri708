const express = require('express');
const router = express.Router();
const { query } = require('../../config/database');
const { authMiddleware, adminMiddleware } = require('../../middleware/auth.middleware');
const { validatePagination } = require('../../middleware/validation.middleware');

router.use(authMiddleware);

router.get('/', validatePagination, async (req, res, next) => {
    try {
        const { page, limit, offset, department, status } = req.query;

        const selectSql = `
            SELECT
                s.id,
                s.name,
                s.type,
                s.lng,
                s.lat,
                s.address,
                s.phone,
                s.username,
                s.role,
                s.department,
                COALESCE(NULLIF(to_jsonb(s)->>'status', ''), '在岗') as status,
                ST_AsGeoJSON(s.geom) as geojson
            FROM staff s
            WHERE 1=1
        `;
        let whereSql = '';
        const params = [];
        
        if (department) {
            params.push(department);
            whereSql += ` AND s.department = $${params.length}`;
        }
        
        if (status) {
            params.push(status);
            whereSql += ` AND COALESCE(NULLIF(to_jsonb(s)->>'status', ''), '在岗') = $${params.length}`;
        }

        const countResult = await query(
            `SELECT COUNT(*) FROM staff s WHERE 1=1 ${whereSql}`,
            params
        );
        const total = parseInt(countResult.rows[0].count);

        const sql = `${selectSql} ${whereSql} ORDER BY s.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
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
            `SELECT
                s.id,
                s.name,
                s.type,
                s.lng,
                s.lat,
                s.address,
                s.phone,
                s.username,
                s.role,
                s.department,
                COALESCE(NULLIF(to_jsonb(s)->>'status', ''), '在岗') as status,
                ST_AsGeoJSON(s.geom) as geojson
             FROM staff s
             WHERE s.id = $1`,
            [id]
        );
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: '工作人员不存在' });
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

router.put('/:id/location', async (req, res, next) => {
    try {
        const { id } = req.params;
        const { lng, lat } = req.body;
        
        const result = await query(
            `UPDATE staff SET lng = $1, lat = $2, geom = ST_SetSRID(ST_MakePoint($1, $2), 4326)
             WHERE id = $3
             RETURNING id, name, lng, lat, ST_AsGeoJSON(geom) as geojson`,
            [lng, lat, id]
        );
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: '工作人员不存在' });
        }
        
        const row = result.rows[0];
        
        if (global.broadcastToAll) {
            global.broadcastToAll({
                type: 'staff_location_update',
                data: {
                    id: row.id,
                    name: row.name,
                    lng: row.lng,
                    lat: row.lat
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

router.get('/:id/workload', async (req, res, next) => {
    try {
        const { id } = req.params;
        const { start_date, end_date } = req.query;
        
        const result = await query(
            `SELECT 
                COUNT(*) as total_dispatches,
                COUNT(*) FILTER (WHERE status = '已完成') as completed,
                COUNT(*) FILTER (WHERE status = '处理中') as processing,
                AVG(EXTRACT(EPOCH FROM (actual_arrival_time - dispatch_time))/60) as avg_response_time
             FROM dispatch_records
             WHERE staff_id = $1 
               AND dispatch_time >= $2 
               AND dispatch_time <= $3`,
            [id, start_date || '1970-01-01', end_date || '2100-01-01']
        );
        
        res.json(result.rows[0]);
    } catch (err) {
        next(err);
    }
});

router.get('/statistics/department', async (req, res, next) => {
    try {
        const result = await query(
            `SELECT department, COUNT(*) as count,
                    COUNT(*) FILTER (WHERE COALESCE(NULLIF(to_jsonb(s)->>'status', ''), '在岗') = '在岗') as on_duty,
                    COUNT(*) FILTER (WHERE COALESCE(NULLIF(to_jsonb(s)->>'status', ''), '在岗') = '休息') as off_duty
             FROM staff s
             GROUP BY department
             ORDER BY count DESC`
        );
        
        res.json(result.rows);
    } catch (err) {
        next(err);
    }
});

router.post('/', async (req, res, next) => {
    try {
        const { name, type, lng, lat, address, phone, username, role, department, status } = req.body;
        
        const result = await query(
            `INSERT INTO staff (name, type, lng, lat, address, phone, username, role, department, status, geom)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 
                     ST_SetSRID(ST_MakePoint($3, $4), 4326))
             RETURNING *, ST_AsGeoJSON(geom) as geojson`,
            [name, type, lng, lat, address, phone, username, role, department, status]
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
            `UPDATE staff SET ${fields.join(', ')} WHERE id = $1 
             RETURNING *, ST_AsGeoJSON(geom) as geojson`,
            values
        );
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: '工作人员不存在' });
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
        
        const result = await query('DELETE FROM staff WHERE id = $1 RETURNING id', [id]);
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: '工作人员不存在' });
        }
        
        res.json({ message: '删除成功' });
    } catch (err) {
        next(err);
    }
});

module.exports = router;
