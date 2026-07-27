const express = require('express');
const router = express.Router();
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME || 'elderly_care',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres'
});

// 训练状态管理
let trainingStatus = {
    isTraining: false,
    progress: 0,
    status: 'idle', // idle, training, completed, error
    error: null,
    startTime: null,
    endTime: null,
    episodes: 0
};

let trainingProcess = null;

function readJsonFileIfExists(filePath) {
    if (!fs.existsSync(filePath)) return null;
    try {
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (error) {
        console.error('read json file failed:', filePath, error);
        return null;
    }
}

async function enrichTrainingAssignments(results) {
    if (!results || !Array.isArray(results.assignments) || !results.assignments.length) {
        return results;
    }

    const staffIds = [...new Set(results.assignments.map(item => Number(item.staff_id)).filter(Number.isFinite))];
    const emergencyIds = [...new Set(results.assignments.map(item => Number(item.emergency_id)).filter(Number.isFinite))];

    const [staffResult, emergencyResult] = await Promise.all([
        staffIds.length
            ? pool.query(`
                SELECT id,
                       COALESCE(name, '工作人员' || id) AS name,
                       ST_X(geom) AS lng,
                       ST_Y(geom) AS lat
                FROM staff
                WHERE id = ANY($1::int[])
            `, [staffIds])
            : Promise.resolve({ rows: [] }),
        emergencyIds.length
            ? pool.query(`
                SELECT id,
                       COALESCE(name, type, '紧急事件' || id) AS name,
                       COALESCE(alarm_level, '中') AS alarm_level,
                       ST_X(geom) AS lng,
                       ST_Y(geom) AS lat
                FROM emergencies
                WHERE id = ANY($1::int[])
            `, [emergencyIds])
            : Promise.resolve({ rows: [] })
    ]);

    const staffMap = new Map(staffResult.rows.map(row => [Number(row.id), row]));
    const emergencyMap = new Map(emergencyResult.rows.map(row => [Number(row.id), row]));

    return {
        ...results,
        assignments: results.assignments.map(item => {
            const staff = staffMap.get(Number(item.staff_id));
            const emergency = emergencyMap.get(Number(item.emergency_id));
            return {
                ...item,
                staff_name: item.staff_name || staff?.name || null,
                emergency_name: item.emergency_name || emergency?.name || null,
                alarm_level: item.alarm_level || emergency?.alarm_level || null,
                staff_lng: item.staff_lng != null ? Number(item.staff_lng) : (staff?.lng != null ? Number(staff.lng) : null),
                staff_lat: item.staff_lat != null ? Number(item.staff_lat) : (staff?.lat != null ? Number(staff.lat) : null),
                emergency_lng: item.emergency_lng != null ? Number(item.emergency_lng) : (emergency?.lng != null ? Number(emergency.lng) : null),
                emergency_lat: item.emergency_lat != null ? Number(item.emergency_lat) : (emergency?.lat != null ? Number(emergency.lat) : null)
            };
        })
    };
}

router.get('/status', async (req, res) => {
    try {
        res.json({
            status: 'ok',
            algorithm: 'MADDPG',
            description: 'Multi-Agent Deep Deterministic Policy Gradient 智能派单系统',
            endpoints: {
                'GET /api/maddpg/status': '获取算法状态',
                'POST /api/maddpg/train': '训练 MADDPG 模型',
                'GET /api/maddpg/training-status': '获取训练状态',
                'GET /api/maddpg/plan': '获取最优派单方案',
                'POST /api/maddpg/recommend': '获取实时派单推荐',
                'GET /api/maddpg/emergencies': '获取待处理紧急事件',
                'GET /api/maddpg/staff': '获取在线工作人员'
            }
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.get('/training-status', async (req, res) => {
    try {
        // 检查训练是否超时（如果训练时间超过 10 分钟，认为已结束）
        if (trainingStatus.isTraining && trainingStatus.startTime) {
            const startTime = new Date(trainingStatus.startTime);
            const now = new Date();
            const elapsedMinutes = (now - startTime) / 1000 / 60;
            if (elapsedMinutes > 10) {
                console.log('Training timeout detected, resetting status');
                trainingStatus = {
                    isTraining: false,
                    progress: 0,
                    status: 'error',
                    error: 'Training timeout - process may have been interrupted',
                    startTime: trainingStatus.startTime,
                    endTime: now.toISOString(),
                    episodes: trainingStatus.episodes
                };
            }
        }
        
        res.set({
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0'
        });
        res.json({
            status: 'success',
            training: trainingStatus
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.get('/training-results', async (req, res) => {
    try {
        const candidatePaths = [
            path.join(__dirname, '../../models/maddpg/saved', 'training_results.json'),
            path.join(__dirname, '../../models/models/saved', 'training_results.json')
        ];

        const results = candidatePaths
            .map(filePath => readJsonFileIfExists(filePath))
            .find(payload => payload && Array.isArray(payload.assignments));

        if (results) {
            const enrichedResults = await enrichTrainingAssignments(results);
            res.json({
                status: 'success',
                results: enrichedResults
            });
        } else {
            res.json({
                status: 'success',
                results: null,
                message: 'No training results found'
            });
        }
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/train', async (req, res) => {
    try {
        const { episodes = 100 } = req.body;

        if (trainingStatus.isTraining) {
            return res.json({
                status: 'training',
                message: '训练已在进行中',
                training: trainingStatus
            });
        }

        // 重置训练状态
        trainingStatus = {
            isTraining: true,
            progress: 0,
            status: 'training',
            error: null,
            startTime: new Date().toISOString(),
            endTime: null,
            episodes: episodes
        };

        const { spawn } = require('child_process');
        const path = require('path');

        // 异步启动训练
        const scriptPath = path.join(__dirname, '../../models/maddpg/train.py');
        const cwd = path.join(__dirname, '../../models/maddpg');
        console.log('Starting training with script:', scriptPath);
        console.log('Episodes:', episodes);
        console.log('CWD:', cwd);
        
        try {
            // 直接使用 python.exe 的绝对路径
            const pythonPath = 'python'; // 假设 python 在 PATH 中
            console.log('Using Python path:', pythonPath);
            
            trainingProcess = spawn(pythonPath, [scriptPath, '--mode', 'train', '--episodes', episodes.toString()], {
                cwd: cwd,
                stdio: 'pipe',
                shell: true // 使用 shell 来执行命令
            });

            console.log('Training process spawned successfully, PID:', trainingProcess.pid);

            let output = '';
            let errorOutput = '';
            
            // 5分钟超时
            const timeout = setTimeout(() => {
                if (trainingProcess) {
                    console.log('Training timeout, killing process');
                    trainingProcess.kill();
                    trainingStatus = {
                        isTraining: false,
                        progress: 0,
                        status: 'error',
                        error: 'Training timeout after 5 minutes',
                        startTime: trainingStatus.startTime,
                        endTime: new Date().toISOString(),
                        episodes: episodes
                    };
                    trainingProcess = null;
                }
            }, 300000);

            trainingProcess.stdout.on('data', (data) => {
                const dataStr = data.toString();
                output += dataStr;
                console.log('Training output:', dataStr.trim());
                // 解析训练进度
                const progressMatch = dataStr.match(/Episode (\d+):/);
                if (progressMatch) {
                    const currentEpisode = parseInt(progressMatch[1]) + 1; // 从0开始，所以加1
                    trainingStatus.progress = Math.min(100, Math.round((currentEpisode / episodes) * 100));
                    console.log('Progress updated:', trainingStatus.progress);
                }
            });

            trainingProcess.stderr.on('data', (data) => {
                const errorStr = data.toString();
                errorOutput += errorStr;
                console.error('Training error:', errorStr.trim());
            });

            trainingProcess.on('close', (code) => {
                clearTimeout(timeout);
                console.log('Training process closed with code:', code);
                if (code === 0) {
                    trainingStatus = {
                        isTraining: false,
                        progress: 100,
                        status: 'trained',
                        error: null,
                        startTime: trainingStatus.startTime,
                        endTime: new Date().toISOString(),
                        episodes: episodes,
                        output: output
                    };
                    console.log('Training completed successfully');
                } else {
                    trainingStatus = {
                        isTraining: false,
                        progress: 0,
                        status: 'error',
                        error: errorOutput || 'Training failed',
                        startTime: trainingStatus.startTime,
                        endTime: new Date().toISOString(),
                        episodes: episodes
                    };
                    console.log('Training failed with error:', errorOutput);
                }
                trainingProcess = null;
            });

            trainingProcess.on('error', (error) => {
                console.error('Training process error:', error);
                trainingStatus = {
                    isTraining: false,
                    progress: 0,
                    status: 'error',
                    error: `Failed to start training process: ${error.message}`,
                    startTime: trainingStatus.startTime,
                    endTime: new Date().toISOString(),
                    episodes: episodes
                };
                trainingProcess = null;
            });
        } catch (error) {
            console.error('Error spawning training process:', error);
            trainingStatus = {
                isTraining: false,
                progress: 0,
                status: 'error',
                error: `Failed to spawn training process: ${error.message}`,
                startTime: trainingStatus.startTime,
                endTime: new Date().toISOString(),
                episodes: episodes
            };
        }

        // 立即返回，不等待训练完成
        res.json({
            status: 'started',
            message: 'MADDPG 模型训练已开始',
            episodes,
            training: trainingStatus
        });

    } catch (error) {
        trainingStatus = {
            isTraining: false,
            progress: 0,
            status: 'error',
            error: error.message,
            startTime: trainingStatus.startTime,
            endTime: new Date().toISOString(),
            episodes: 0
        };
        res.status(500).json({ error: error.message });
    }
});

router.get('/plan', async (req, res) => {
    try {
        const emergenciesResult = await pool.query(`
            SELECT id, ST_X(geom) as lng, ST_Y(geom) as lat,
                   COALESCE(name, type, '未知') as name,
                   COALESCE(alarm_level, '中') as alarm_level,
                   type
            FROM emergencies
            WHERE status IN ('待处理', '已转派')
              AND geom IS NOT NULL
        `);

        const staffResult = await pool.query(`
            SELECT id, ST_X(geom) as lng, ST_Y(geom) as lat,
                   COALESCE(name, '员工' || id) as name
            FROM staff
            WHERE geom IS NOT NULL
        `);

        const emergencies = emergenciesResult.rows.map(row => ({
            id: row.id,
            lng: parseFloat(row.lng),
            lat: parseFloat(row.lat),
            alarm_level: row.alarm_level,
            type: row.type || 'SOS'
        }));

        const staff = staffResult.rows.map(row => ({
            id: row.id,
            lng: parseFloat(row.lng),
            lat: parseFloat(row.lat),
            name: row.name,
            skills: ['护理'] // 默认技能
        }));

        const assignments = calculateOptimalAssignment(emergencies, staff);

        res.json({
            status: 'success',
            total_emergencies: emergencies.length,
            total_staff: staff.length,
            assigned_count: assignments.length,
            assignments,
            unassigned: emergencies.filter(e => !assignments.some(a => a.emergency_id === e.id))
        });

    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

function calculateOptimalAssignment(emergencies, staff) {
    const assignments = [];
    const usedStaff = new Set();
    const usedEmergencies = new Set();

    const sortedEmergencies = [...emergencies].sort((a, b) => {
        const priority = { '高': 3, '中': 2, '低': 1 };
        return (priority[b.alarm_level] || 0) - (priority[a.alarm_level] || 0);
    });

    for (const emergency of sortedEmergencies) {
        if (usedEmergencies.has(emergency.id)) continue;

        let bestStaff = null;
        let bestScore = -Infinity;

        for (const staffMember of staff) {
            if (usedStaff.has(staffMember.id)) continue;

            const distance = Math.sqrt(
                Math.pow(emergency.lng - staffMember.lng, 2) +
                Math.pow(emergency.lat - staffMember.lat, 2)
            );

            const priorityScore = { '高': 1.0, '中': 0.6, '低': 0.3 }[emergency.alarm_level] || 0.3;
            const score = (1000 - distance * 10000) * priorityScore;

            if (score > bestScore) {
                bestScore = score;
                bestStaff = staffMember;
            }
        }

        if (bestStaff) {
            assignments.push({
                emergency_id: emergency.id,
                emergency_name: emergency.type || '未知',
                emergency_lng: emergency.lng,
                emergency_lat: emergency.lat,
                alarm_level: emergency.alarm_level,
                staff_id: bestStaff.id,
                staff_name: bestStaff.name,
                staff_lng: bestStaff.lng,
                staff_lat: bestStaff.lat,
                score: Math.round(bestScore * 100) / 100,
                distance: Math.round(Math.sqrt(
                    Math.pow(emergency.lng - bestStaff.lng, 2) +
                    Math.pow(emergency.lat - bestStaff.lat, 2)
                ) * 10000) / 10000
            });

            usedStaff.add(bestStaff.id);
            usedEmergencies.add(emergency.id);
        }
    }

    return assignments;
}

router.post('/recommend', async (req, res) => {
    try {
        const { emergency_id, staff_ids } = req.body;

        if (!emergency_id) {
            return res.status(400).json({ error: 'emergency_id is required' });
        }

        const emergencyResult = await pool.query(`
            SELECT id, ST_X(geom) as lng, ST_Y(geom) as lat,
                   COALESCE(name, type, '未知') as name,
                   COALESCE(alarm_level, '中') as alarm_level,
                   type
            FROM emergencies
            WHERE id = $1 AND geom IS NOT NULL
        `, [emergency_id]);

        if (emergencyResult.rows.length === 0) {
            return res.status(404).json({ error: 'Emergency not found' });
        }

        const emergency = emergencyResult.rows[0];

        let staffQuery = `
            SELECT id, ST_X(geom) as lng, ST_Y(geom) as lat,
                   COALESCE(name, '员工' || id) as name
            FROM staff
            WHERE geom IS NOT NULL
        `;
        const params = [];

        if (staff_ids && staff_ids.length > 0) {
            staffQuery += ` AND id = ANY($1)`;
            params.push(staff_ids);
        }

        const staffResult = await pool.query(staffQuery, params);
        const staff = staffResult.rows;

        const recommendations = staff.map(s => {
            const distance = Math.sqrt(
                Math.pow(emergency.lng - s.lng, 2) +
                Math.pow(emergency.lat - s.lat, 2)
            );

            const priorityScore = { '高': 1.0, '中': 0.6, '低': 0.3 }[emergency.alarm_level] || 0.3;
            const score = (1000 - distance * 10000) * priorityScore;

            return {
                staff_id: s.id,
                staff_name: s.name,
                staff_lng: parseFloat(s.lng),
                staff_lat: parseFloat(s.lat),
                distance: Math.round(distance * 10000) / 10000,
                score: Math.round(score * 100) / 100
            };
        }).sort((a, b) => b.score - a.score)
          .map((r, index) => ({ ...r, rank: index + 1 }));

        res.json({
            status: 'success',
            emergency_id: emergency.id,
            emergency_lng: parseFloat(emergency.lng),
            emergency_lat: parseFloat(emergency.lat),
            alarm_level: emergency.alarm_level,
            recommendations
        });

    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.get('/emergencies', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT id, ST_X(geom) as lng, ST_Y(geom) as lat,
                   COALESCE(name, type, '未知') as name,
                   COALESCE(alarm_level, '中') as alarm_level,
                   type, status, created_at
            FROM emergencies
            WHERE status IN ('待处理', '已转派')
              AND geom IS NOT NULL
            ORDER BY
                CASE COALESCE(alarm_level, '中')
                    WHEN '高' THEN 1
                    WHEN '中' THEN 2
                    WHEN '低' THEN 3
                    ELSE 4
                END,
                created_at DESC
        `);

        res.json({
            status: 'success',
            count: result.rows.length,
            emergencies: result.rows.map(row => ({
                id: row.id,
                lng: parseFloat(row.lng),
                lat: parseFloat(row.lat),
                name: row.name,
                alarm_level: row.alarm_level,
                type: row.type,
                status: row.status,
                created_at: row.created_at
            }))
        });

    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.get('/staff', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT s.id, ST_X(s.geom) as lng, ST_Y(s.geom) as lat,
                   COALESCE(s.name, '员工' || s.id) as name,
                   (SELECT COUNT(*)::int FROM dispatch_records dr
                    WHERE dr.staff_id = s.id AND dr.status IN ('待接单', '已接单', '处理中')) as active_tasks
            FROM staff s
            WHERE s.geom IS NOT NULL
            ORDER BY active_tasks ASC
        `);

        res.json({
            status: 'success',
            count: result.rows.length,
            staff: result.rows.map(row => ({
                id: row.id,
                lng: parseFloat(row.lng),
                lat: parseFloat(row.lat),
                name: row.name,
                skills: ['护理'], // 默认技能
                active_tasks: row.active_tasks,
                status: '在线' // 默认状态
            }))
        });

    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
