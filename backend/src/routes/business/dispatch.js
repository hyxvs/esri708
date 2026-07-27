const express = require('express');
const router = express.Router();
const { query } = require('../../config/database');
const { authMiddleware } = require('../../middleware/auth.middleware');
const { validatePagination } = require('../../middleware/validation.middleware');
const MADDPG = require('../../models/maddpg');

// 初始化MADDPG模型
const maddpgModel = new MADDPG();

router.use(authMiddleware);

router.get('/', validatePagination, async (req, res, next) => {
    try {
        const { page, limit, offset, status, staff_id, emergency_id } = req.query;
        
        let sql = `SELECT d.*, ST_AsGeoJSON(d.geom) as geojson,
                          e.name as emergency_name, e.type as emergency_type,
                          s.name as staff_name
                   FROM dispatch_records d
                   LEFT JOIN emergencies e ON d.emergency_id = e.id
                   LEFT JOIN staff s ON d.staff_id = s.id
                   WHERE 1=1`;
        const params = [];
        
        if (status) {
            params.push(status);
            sql += ` AND d.status = $${params.length}`;
        }
        
        if (staff_id) {
            params.push(staff_id);
            sql += ` AND d.staff_id = $${params.length}`;
        }
        
        if (emergency_id) {
            params.push(emergency_id);
            sql += ` AND d.emergency_id = $${params.length}`;
        }
        
        const countResult = await query(
            sql.replace('SELECT d.*, ST_AsGeoJSON(d.geom) as geojson, e.name as emergency_name, e.type as emergency_type, s.name as staff_name', 'SELECT COUNT(*)'),
            params
        );
        const total = parseInt(countResult.rows[0].count);
        
        sql += ` ORDER BY d.dispatch_time DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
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

// 派单效果分析API
router.get('/analytics', async (req, res, next) => {
    try {
        const result = await query(`
            SELECT 
                TO_CHAR(dispatch_time, 'YYYY-MM-DD') as date,
                COUNT(*) as total_dispatches,
                AVG(EXTRACT(EPOCH FROM (actual_arrival_time - dispatch_time))/60) FILTER (WHERE actual_arrival_time IS NOT NULL) as avg_response_time,
                COUNT(*) FILTER (WHERE status = '已完成') as completed_count,
                COUNT(*) FILTER (WHERE status = '失败') as failed_count
            FROM dispatch_records
            GROUP BY TO_CHAR(dispatch_time, 'YYYY-MM-DD')
            ORDER BY date DESC
            LIMIT 30
        `);
        
        res.json({
            daily_analytics: result.rows,
            total_stats: {
                total_dispatches: result.rows.reduce((sum, row) => sum + parseInt(row.total_dispatches), 0),
                avg_response_time: result.rows.reduce((sum, row) => sum + (parseFloat(row.avg_response_time) || 0), 0) / result.rows.length,
                completed_rate: result.rows.reduce((sum, row) => sum + parseInt(row.completed_count), 0) / result.rows.reduce((sum, row) => sum + parseInt(row.total_dispatches), 0)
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
            `SELECT d.*, ST_AsGeoJSON(d.geom) as geojson,
                    e.name as emergency_name, e.type as emergency_type, e.alarm_level,
                    s.name as staff_name, s.phone as staff_phone
             FROM dispatch_records d
             LEFT JOIN emergencies e ON d.emergency_id = e.id
             LEFT JOIN staff s ON d.staff_id = s.id
             WHERE d.id = $1`,
            [id]
        );
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: '派单记录不存在' });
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

router.put('/:id/status', async (req, res, next) => {
    try {
        const { id } = req.params;
        const { status, notes } = req.body;
        
        const updateFields = ['status = $1'];
        const values = [status];
        
        if (status === '已接单') {
            updateFields.push(`actual_arrival_time = NOW()`);
        }
        
        if (notes) {
            values.push(notes);
            updateFields.push(`notes = $${values.length}`);
        }
        
        values.push(id);
        
        const result = await query(
            `UPDATE dispatch_records SET ${updateFields.join(', ')} WHERE id = $${values.length}
             RETURNING *, ST_AsGeoJSON(geom) as geojson`,
            values
        );
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: '派单记录不存在' });
        }
        
        const row = result.rows[0];
        
        if (global.broadcastToAll) {
            global.broadcastToAll({
                type: 'dispatch_update',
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

router.post('/optimize', async (req, res, next) => {
    try {
        const { emergency_id, max_distance } = req.body;
        
        const emergencyResult = await query(
            'SELECT * FROM emergencies WHERE id = $1',
            [emergency_id]
        );
        
        if (emergencyResult.rows.length === 0) {
            return res.status(404).json({ error: '紧急事件不存在' });
        }
        
        const emergency = emergencyResult.rows[0];
        
        const staffResult = await query(
            `SELECT s.*, 
                    ST_Distance(s.geom::geography, ST_MakePoint($1, $2)::geography) as distance,
                    (SELECT COUNT(*) FROM dispatch_records WHERE staff_id = s.id AND status IN ('待接单', '已接单', '处理中')) as active_tasks
             FROM staff s
             WHERE s.status = '在岗'
               AND ST_DWithin(s.geom::geography, ST_MakePoint($1, $2)::geography, $3)
             ORDER BY active_tasks ASC, distance ASC
             LIMIT 5`,
            [emergency.lng, emergency.lat, max_distance || 5000]
        );
        
        res.json({
            emergency: {
                type: 'Feature',
                properties: emergency,
                geometry: { type: 'Point', coordinates: [emergency.lng, emergency.lat] }
            },
            recommended_staff: staffResult.rows.map(s => ({
                id: s.id,
                name: s.name,
                distance: s.distance,
                active_tasks: s.active_tasks,
                score: (1 / (s.distance + 1)) * (1 / (s.active_tasks + 1))
            })).sort((a, b) => b.score - a.score)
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
                COUNT(*) FILTER (WHERE status = '待接单') as pending,
                COUNT(*) FILTER (WHERE status = '已接单') as accepted,
                COUNT(*) FILTER (WHERE status = '处理中') as processing,
                COUNT(*) FILTER (WHERE status = '已完成') as completed,
                AVG(EXTRACT(EPOCH FROM (actual_arrival_time - dispatch_time))/60) FILTER (WHERE actual_arrival_time IS NOT NULL) as avg_response_time
            FROM dispatch_records
        `);
        
        res.json(result.rows[0]);
    } catch (err) {
        next(err);
    }
});

// 智能派单API - 使用MADDPG算法
router.post('/smart-dispatch', async (req, res, next) => {
    try {
        const { emergency_id } = req.body;
        
        // 获取紧急事件信息
        const emergencyResult = await query(
            'SELECT id, name, type, alarm_level, lng, lat FROM emergencies WHERE id = $1',
            [emergency_id]
        );
        
        if (emergencyResult.rows.length === 0) {
            return res.status(404).json({ error: '紧急事件不存在' });
        }
        
        const emergency = emergencyResult.rows[0];
        
        // 获取所有工作人员信息
        const staffResult = await query(`
            SELECT s.id, s.name, s.lng, s.lat,
                   (SELECT COUNT(*) FROM dispatch_records WHERE staff_id = s.id AND status IN ('待接单', '已接单', '处理中')) as active_tasks
            FROM staff s
        `);
        
        // 获取道路网络数据
        const roadsResult = await query(
            'SELECT id, name, road_type, length, avg_slope, ST_AsGeoJSON(geom) as geojson FROM roads'
        );
        
        // 构建状态
        const state = {
            emergencies: [{
                id: emergency.id,
                type: emergency.type,
                alarm_level: emergency.alarm_level,
                coordinates: [emergency.lng, emergency.lat]
            }],
            staff: staffResult.rows.map(s => ({
                id: s.id,
                name: s.name,
                skills: [], // 由于staff表中没有skills字段，使用空数组
                coordinates: [s.lng, s.lat],
                activeTasks: s.active_tasks
            })),
            roads: roadsResult.rows.map(r => ({
                id: r.id,
                name: r.name,
                road_type: r.road_type,
                length: r.length,
                avg_slope: r.avg_slope,
                geometry: r.geojson ? JSON.parse(r.geojson) : null
            }))
        };
        
        // 使用MADDPG模型预测派单决策
        const actions = maddpgModel.predict(state);
        
        // 获取推荐的工作人员详细信息
        const recommendedStaff = [];
        for (const action of actions) {
            if (action.staffId) {
                const staffInfo = state.staff.find(s => s.id === action.staffId);
                if (staffInfo) {
                    // 计算距离
                    const distance = maddpgModel.calculateDistance(
                        state.emergencies[0].coordinates,
                        staffInfo.coordinates
                    );
                    
                    // 计算技能匹配度
                    const skillMatch = maddpgModel.calculateSkillMatch(
                        state.emergencies[0].type,
                        staffInfo.skills
                    );
                    
                    recommendedStaff.push({
                        id: staffInfo.id,
                        name: staffInfo.name,
                        distance: distance,
                        skill_match: skillMatch,
                        active_tasks: staffInfo.activeTasks,
                        score: action.score,
                        coordinates: staffInfo.coordinates
                    });
                }
            }
        }
        
        // 按评分排序
        recommendedStaff.sort((a, b) => b.score - a.score);
        
        res.json({
            emergency: {
                id: emergency.id,
                name: emergency.name,
                type: emergency.type,
                alarm_level: emergency.alarm_level,
                coordinates: [emergency.lng, emergency.lat]
            },
            recommended_staff: recommendedStaff
        });
    } catch (err) {
        next(err);
    }
});

module.exports = router;
