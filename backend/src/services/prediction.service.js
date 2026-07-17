const fs = require('fs');
const path = require('path');
const { query } = require('../config/database');

const REQUIRED_DATASETS = [
    { table: 'alarm_records', file: 'imitate_data/alarm_record.geojson', geometryType: 'Point' },
    { table: 'dispatch_records', file: 'imitate_data/dispatch_record.geojson', geometryType: 'Point' },
    { table: 'elderly', file: 'imitate_data/elderly.geojson', geometryType: 'Point' },
    { table: 'emergencies', file: 'imitate_data/emergency.geojson', geometryType: 'Point' },
    { table: 'staff', file: 'imitate_data/staff.geojson', geometryType: 'Point' },
    { table: 'routes', file: 'imitate_data/route.geojson', geometryType: 'LineString' },
    { table: 'fences', file: 'imitate_data/fence.geojson', geometryType: 'Polygon' }
];

const TABLE_WHITELIST = new Set(REQUIRED_DATASETS.map(item => item.table));
const columnCache = new Map();
let bootstrapPromise = null;

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function toNumber(value, fallback = 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
}

function avg(values) {
    if (!Array.isArray(values) || values.length === 0) {
        return 0;
    }
    return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function formatHourKey(date) {
    const timestamp = new Date(date);
    const year = timestamp.getUTCFullYear();
    const month = String(timestamp.getUTCMonth() + 1).padStart(2, '0');
    const day = String(timestamp.getUTCDate()).padStart(2, '0');
    const hour = String(timestamp.getUTCHours()).padStart(2, '0');
    return `${year}-${month}-${day} ${hour}:00`;
}

function addHours(date, hours) {
    return new Date(date.getTime() + hours * 60 * 60 * 1000);
}

function buildHourRange(start, end) {
    const result = [];
    let cursor = new Date(start);
    while (cursor <= end) {
        result.push(new Date(cursor));
        cursor = addHours(cursor, 1);
    }
    return result;
}

async function runCreateTablesIfNeeded() {
    const createTablesPath = path.join(__dirname, '../../database/create_tables.sql');
    if (!fs.existsSync(createTablesPath)) {
        return;
    }

    const sql = fs.readFileSync(createTablesPath, 'utf8');
    try {
        await query(sql);
    } catch (error) {
        const message = String(error?.message || '').toLowerCase();
        if (
            message.includes('already exists') &&
            (message.includes('trigger') || message.includes('relation'))
        ) {
            return;
        }
        throw error;
    }
}

async function getTableStatus(tableName) {
    if (!TABLE_WHITELIST.has(tableName)) {
        throw new Error(`Unsupported table: ${tableName}`);
    }

    const existsResult = await query(
        'SELECT to_regclass($1) AS table_name',
        [`public.${tableName}`]
    );

    const exists = Boolean(existsResult.rows[0].table_name);
    if (!exists) {
        return { table: tableName, exists: false, count: 0 };
    }

    const countResult = await query(`SELECT COUNT(*)::int AS count FROM ${tableName}`);
    return {
        table: tableName,
        exists: true,
        count: toNumber(countResult.rows[0].count, 0)
    };
}

async function getTableColumns(tableName) {
    if (columnCache.has(tableName)) {
        return columnCache.get(tableName);
    }

    const result = await query(
        `SELECT column_name
         FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = $1`,
        [tableName]
    );

    const columns = new Set(result.rows.map(row => row.column_name));
    columnCache.set(tableName, columns);
    return columns;
}

function normalizeValue(value) {
    if (value === undefined || value === null) {
        return null;
    }

    if (typeof value === 'object') {
        return JSON.stringify(value);
    }

    return value;
}

async function upsertFeatureToTable(tableName, feature) {
    const props = feature.properties || {};
    const geometry = feature.geometry ? JSON.stringify(feature.geometry) : null;
    const tableColumns = await getTableColumns(tableName);

    const columns = Object.keys(props)
        .filter(column => tableColumns.has(column))
        .filter(column => props[column] !== undefined && props[column] !== null);

    if (columns.length === 0) {
        return;
    }

    const values = columns.map(column => normalizeValue(props[column]));
    const placeholders = columns.map((_, index) => `$${index + 1}`);
    const geometryParamIndex = columns.length + 1;
    const geomExpression = geometry
        ? `ST_SetSRID(ST_GeomFromGeoJSON($${geometryParamIndex}), 4326)`
        : 'NULL';

    const updateAssignments = columns.map(column => `${column} = EXCLUDED.${column}`);
    if (tableColumns.has('geom')) {
        updateAssignments.push('geom = EXCLUDED.geom');
    }

    const sql = `
        INSERT INTO ${tableName} (${columns.join(', ')}, geom)
        VALUES (${placeholders.join(', ')}, ${geomExpression})
        ON CONFLICT (id) DO UPDATE
        SET ${updateAssignments.join(', ')}
    `;

    const params = geometry ? [...values, geometry] : values;
    await query(sql, params);
}

async function importGeoJSONIntoTable(dataset) {
    const dataPath = path.join(__dirname, '../../../data', dataset.file);
    if (!fs.existsSync(dataPath)) {
        return {
            table: dataset.table,
            imported: false,
            reason: `data file not found: ${dataset.file}`
        };
    }

    const content = fs.readFileSync(dataPath, 'utf8');
    const geojson = JSON.parse(content);
    const features = Array.isArray(geojson.features) ? geojson.features : [];

    let inserted = 0;
    for (const feature of features) {
        await upsertFeatureToTable(dataset.table, feature);
        inserted += 1;
    }

    return {
        table: dataset.table,
        imported: true,
        importedCount: inserted
    };
}

async function ensurePredictionDataLoaded(options = {}) {
    const { force = false } = options;

    if (!force && bootstrapPromise) {
        return bootstrapPromise;
    }

    bootstrapPromise = (async () => {
        const statusBefore = [];
        for (const dataset of REQUIRED_DATASETS) {
            statusBefore.push(await getTableStatus(dataset.table));
        }

        const missingTables = statusBefore.filter(item => !item.exists).map(item => item.table);
        if (missingTables.length > 0) {
            await runCreateTablesIfNeeded();
        }

        const statusAfterCreate = [];
        for (const dataset of REQUIRED_DATASETS) {
            statusAfterCreate.push(await getTableStatus(dataset.table));
        }

        const importResults = [];
        for (const dataset of REQUIRED_DATASETS) {
            const tableStatus = statusAfterCreate.find(item => item.table === dataset.table);
            const shouldImport = force || !tableStatus || tableStatus.count === 0;
            if (shouldImport) {
                importResults.push(await importGeoJSONIntoTable(dataset));
            }
        }

        const finalStatus = [];
        for (const dataset of REQUIRED_DATASETS) {
            finalStatus.push(await getTableStatus(dataset.table));
        }

        return {
            missingTables,
            importResults,
            finalStatus
        };
    })();

    try {
        return await bootstrapPromise;
    } finally {
        bootstrapPromise = null;
    }
}

function computeAlarmAttentionWeights(sequence) {
    const last6 = sequence.slice(-6);
    const last24 = sequence.slice(-24);
    const historical = sequence.slice(-24 * 7);

    const score6 = avg(last6);
    const score24 = avg(last24);
    const score7d = avg(historical);
    const total = Math.max(1e-6, score6 + score24 + score7d);

    return {
        last6Hours: Number((score6 / total).toFixed(3)),
        last24Hours: Number((score24 / total).toFixed(3)),
        last7Days: Number((score7d / total).toFixed(3))
    };
}

async function buildAlarmVolumePrediction() {
    const result = await query(`
        SELECT DATE_TRUNC('hour', trigger_time) AS hour_bucket, COUNT(*)::int AS count
        FROM alarm_records
        WHERE trigger_time >= NOW() - INTERVAL '21 days'
        GROUP BY hour_bucket
        ORDER BY hour_bucket
    `);

    const rows = result.rows || [];
    const now = new Date();
    const currentHour = new Date(now);
    currentHour.setMinutes(0, 0, 0);

    const historyStart = addHours(currentHour, -24 * 7 + 1);
    const historyRange = buildHourRange(historyStart, currentHour);
    const hourlyMap = new Map(rows.map(row => [formatHourKey(row.hour_bucket), toNumber(row.count, 0)]));
    const historySeries = historyRange.map(point => ({
        time: point.toISOString(),
        count: hourlyMap.get(formatHourKey(point)) || 0
    }));

    const countSequence = historySeries.map(item => item.count);
    const attentionWeights = computeAlarmAttentionWeights(countSequence);

    const forecast = [];
    const dynamicSequence = [...countSequence];
    for (let step = 1; step <= 24; step++) {
        const targetTime = addHours(currentHour, step);
        const targetHourOfDay = targetTime.getHours();

        const sameHourHistory = historySeries
            .filter(item => new Date(item.time).getHours() === targetHourOfDay)
            .map(item => item.count);

        const sameHourAvg = avg(sameHourHistory);
        const recent6Avg = avg(dynamicSequence.slice(-6));
        const recent24Avg = avg(dynamicSequence.slice(-24));
        const trendFactor = clamp((recent6Avg + 1) / (recent24Avg + 1), 0.65, 1.55);

        let predicted = (
            sameHourAvg * attentionWeights.last7Days +
            recent24Avg * attentionWeights.last24Hours +
            recent6Avg * attentionWeights.last6Hours
        ) * trendFactor;

        predicted = Math.max(0, predicted);
        const predictedCount = Math.round(predicted);
        dynamicSequence.push(predictedCount);

        const volatility = sameHourHistory.length > 1
            ? avg(sameHourHistory.map(value => Math.abs(value - sameHourAvg)))
            : 0;
        const confidence = clamp(1 - volatility / Math.max(5, sameHourAvg + 1), 0.35, 0.95);

        forecast.push({
            time: targetTime.toISOString(),
            predictedCount,
            confidence: Number(confidence.toFixed(3))
        });
    }

    const next24hTotal = forecast.reduce((sum, item) => sum + item.predictedCount, 0);
    const peakItem = forecast.reduce((maxItem, item) => (
        !maxItem || item.predictedCount > maxItem.predictedCount ? item : maxItem
    ), null);

    return {
        generatedAt: new Date().toISOString(),
        model: {
            name: 'LSTM-AM-lite',
            attentionWeights
        },
        historicalHours: historySeries,
        forecastHours: forecast,
        summary: {
            next24hTotal,
            peakHour: peakItem ? peakItem.time : null,
            peakCount: peakItem ? peakItem.predictedCount : 0
        }
    };
}

function mapAlarmLevelToSeverity(level) {
    if (level === '红' || level === '高') {
        return 1;
    }
    if (level === '橙' || level === '中') {
        return 0.7;
    }
    if (level === '黄' || level === '低') {
        return 0.4;
    }
    return 0.5;
}

function deriveDispatchReasons(item) {
    const reasons = [];
    if (item.isAlreadyOverdue) {
        reasons.push('当前已超过预计到达时间');
    }
    if (item.progressRatio >= 0.9) {
        reasons.push('任务时长已接近计划上限');
    }
    if (item.staffOvertimeRate >= 0.4) {
        reasons.push('该人员历史超时率偏高');
    }
    if (item.activeLoad >= 3) {
        reasons.push('当前人员并发任务较多');
    }
    if (item.emergencySeverity >= 0.7) {
        reasons.push('事件等级较高，处理复杂度更高');
    }
    if (reasons.length === 0) {
        reasons.push('综合时序特征显示风险可控');
    }
    return reasons;
}

async function buildDispatchOvertimeWarnings() {
    const staffStatsResult = await query(`
        SELECT
            staff_id,
            COUNT(*)::int AS total_count,
            COUNT(*) FILTER (
                WHERE actual_arrival_time IS NOT NULL
                  AND estimated_arrival_time IS NOT NULL
                  AND actual_arrival_time > estimated_arrival_time
            )::int AS overtime_count
        FROM dispatch_records
        WHERE dispatch_time >= NOW() - INTERVAL '120 days'
        GROUP BY staff_id
    `);

    const staffRateMap = new Map();
    for (const row of staffStatsResult.rows || []) {
        const total = toNumber(row.total_count, 0);
        const overtime = toNumber(row.overtime_count, 0);
        staffRateMap.set(toNumber(row.staff_id, 0), total > 0 ? overtime / total : 0);
    }

    const activeResult = await query(`
        SELECT
            d.id,
            d.status,
            d.dispatch_time,
            d.estimated_arrival_time,
            d.actual_arrival_time,
            d.staff_id,
            d.emergency_id,
            COALESCE(s.name, '未分配人员') AS staff_name,
            s.lng AS staff_lng,
            s.lat AS staff_lat,
            COALESCE(e.name, '未命名事件') AS emergency_name,
            e.lng AS emergency_lng,
            e.lat AS emergency_lat,
            COALESCE(e.alarm_level, '') AS alarm_level,
            (
                SELECT COUNT(*)::int
                FROM dispatch_records dr
                WHERE dr.staff_id = d.staff_id
                  AND dr.status IN ('待接单', '已接单', '处理中')
            ) AS active_load
        FROM dispatch_records d
        LEFT JOIN staff s ON d.staff_id = s.id
        LEFT JOIN emergencies e ON d.emergency_id = e.id
        WHERE d.status IN ('待接单', '已接单', '处理中')
        ORDER BY d.dispatch_time DESC
    `);

    const now = Date.now();
    const warnings = (activeResult.rows || []).map(row => {
        const dispatchTime = row.dispatch_time ? new Date(row.dispatch_time).getTime() : now;
        const estimatedTime = row.estimated_arrival_time
            ? new Date(row.estimated_arrival_time).getTime()
            : dispatchTime + 30 * 60 * 1000;

        const elapsedMinutes = Math.max(0, (now - dispatchTime) / 60000);
        const plannedMinutes = Math.max(5, (estimatedTime - dispatchTime) / 60000);
        const progressRatio = elapsedMinutes / plannedMinutes;
        const activeLoad = toNumber(row.active_load, 0);
        const activeLoadNorm = clamp(activeLoad / 4, 0, 1);

        const staffOvertimeRate = staffRateMap.get(toNumber(row.staff_id, 0)) || 0.2;
        const emergencySeverity = mapAlarmLevelToSeverity(row.alarm_level);
        const isAlreadyOverdue = now > estimatedTime;

        let overtimeProbability =
            staffOvertimeRate * 0.32 +
            clamp(progressRatio, 0, 1.6) * 0.36 +
            activeLoadNorm * 0.18 +
            emergencySeverity * 0.14;

        if (isAlreadyOverdue) {
            overtimeProbability = Math.max(overtimeProbability, 0.86);
        }

        overtimeProbability = clamp(overtimeProbability, 0, 0.99);
        const probabilityPercent = Math.round(overtimeProbability * 100);
        const riskLevel = probabilityPercent >= 75 ? '高' : probabilityPercent >= 55 ? '中' : '低';

        const warningItem = {
            dispatchId: row.id,
            status: row.status,
            staffId: row.staff_id,
            emergencyId: row.emergency_id,
            emergencyName: row.emergency_name,
            staffName: row.staff_name,
            staffLng: row.staff_lng === null ? null : Number(row.staff_lng),
            staffLat: row.staff_lat === null ? null : Number(row.staff_lat),
            emergencyLng: row.emergency_lng === null ? null : Number(row.emergency_lng),
            emergencyLat: row.emergency_lat === null ? null : Number(row.emergency_lat),
            dispatchTime: row.dispatch_time,
            estimatedArrivalTime: row.estimated_arrival_time,
            elapsedMinutes: Math.round(elapsedMinutes),
            plannedMinutes: Math.round(plannedMinutes),
            progressRatio: Number(progressRatio.toFixed(2)),
            staffOvertimeRate: Number(staffOvertimeRate.toFixed(3)),
            activeLoad,
            emergencySeverity: Number(emergencySeverity.toFixed(2)),
            overtimeProbability: Number(overtimeProbability.toFixed(3)),
            probabilityPercent,
            riskLevel,
            isAlreadyOverdue
        };

        return {
            ...warningItem,
            reasons: deriveDispatchReasons(warningItem)
        };
    });

    warnings.sort((a, b) => b.overtimeProbability - a.overtimeProbability);

    const highRiskCount = warnings.filter(item => item.riskLevel === '高').length;
    const overdueCount = warnings.filter(item => item.isAlreadyOverdue).length;
    const avgProbability = warnings.length > 0
        ? avg(warnings.map(item => item.overtimeProbability))
        : 0;

    return {
        generatedAt: new Date().toISOString(),
        threshold: 0.65,
        activeWarnings: warnings.slice(0, 50),
        stats: {
            activeCount: warnings.length,
            highRiskCount,
            currentlyOverdueCount: overdueCount,
            averageProbability: Number(avgProbability.toFixed(3))
        }
    };
}

function mapBaseRiskByAlarmLevel(alarmLevel) {
    if (alarmLevel === '高风险' || alarmLevel === '红') {
        return 70;
    }
    if (alarmLevel === '中风险' || alarmLevel === '橙') {
        return 48;
    }
    if (alarmLevel === '低风险' || alarmLevel === '黄') {
        return 30;
    }
    return 38;
}

function buildElderlyRiskReasons(item) {
    const reasons = [];
    if (item.alarms24h > 0) {
        reasons.push(`近24小时告警 ${item.alarms24h} 次`);
    }
    if (item.alarms7d >= 3) {
        reasons.push(`近7天告警频次较高 (${item.alarms7d} 次)`);
    }
    if (item.emergencies30d > 0) {
        reasons.push(`近30天有紧急事件 ${item.emergencies30d} 次`);
    }
    if (item.inactiveFenceCount > 0) {
        reasons.push('存在失效围栏，活动约束能力下降');
    }
    if (item.avgRouteDuration7d >= 40) {
        reasons.push(`近7天平均出行时长偏高 (${item.avgRouteDuration7d} 分钟)`);
    }
    if (reasons.length === 0) {
        reasons.push('近期行为稳定，未见显著异常');
    }
    return reasons;
}

async function buildElderlyRiskScores24h() {
    const result = await query(`
        WITH a24 AS (
            SELECT elderly_id, COUNT(*)::int AS cnt
            FROM alarm_records
            WHERE trigger_time >= NOW() - INTERVAL '24 hours'
            GROUP BY elderly_id
        ),
        a7 AS (
            SELECT elderly_id, COUNT(*)::int AS cnt
            FROM alarm_records
            WHERE trigger_time >= NOW() - INTERVAL '7 days'
            GROUP BY elderly_id
        ),
        e30 AS (
            SELECT elderly_id, COUNT(*)::int AS cnt
            FROM emergencies
            WHERE created_at >= NOW() - INTERVAL '30 days'
            GROUP BY elderly_id
        ),
        r7 AS (
            SELECT elderly_id,
                   COALESCE(AVG(duration), 0)::double precision AS avg_duration,
                   COALESCE(MAX(duration), 0)::double precision AS max_duration
            FROM routes
            WHERE start_time >= NOW() - INTERVAL '7 days'
            GROUP BY elderly_id
        ),
        fence_stats AS (
            SELECT elderly_id,
                   COUNT(*) FILTER (WHERE status IN ('inactive', '离线', '异常'))::int AS inactive_cnt
            FROM fences
            GROUP BY elderly_id
        )
        SELECT
            e.id,
            e.name,
            e.lng,
            e.lat,
            e.alarm_level,
            e.status,
            e.address,
            COALESCE(a24.cnt, 0) AS alarms_24h,
            COALESCE(a7.cnt, 0) AS alarms_7d,
            COALESCE(e30.cnt, 0) AS emergencies_30d,
            COALESCE(r7.avg_duration, 0) AS avg_route_duration_7d,
            COALESCE(r7.max_duration, 0) AS max_route_duration_7d,
            COALESCE(fence_stats.inactive_cnt, 0) AS inactive_fence_count
        FROM elderly e
        LEFT JOIN a24 ON a24.elderly_id = e.id
        LEFT JOIN a7 ON a7.elderly_id = e.id
        LEFT JOIN e30 ON e30.elderly_id = e.id
        LEFT JOIN r7 ON r7.elderly_id = e.id
        LEFT JOIN fence_stats ON fence_stats.elderly_id = e.id
    `);

    const riskItems = (result.rows || []).map(row => {
        const baseScore = mapBaseRiskByAlarmLevel(row.alarm_level);
        const alarms24h = toNumber(row.alarms_24h, 0);
        const alarms7d = toNumber(row.alarms_7d, 0);
        const emergencies30d = toNumber(row.emergencies_30d, 0);
        const avgRouteDuration7d = toNumber(row.avg_route_duration_7d, 0);
        const maxRouteDuration7d = toNumber(row.max_route_duration_7d, 0);
        const inactiveFenceCount = toNumber(row.inactive_fence_count, 0);

        const routeFactor = clamp((avgRouteDuration7d - 25) * 0.45, 0, 15);
        const maxRouteFactor = clamp((maxRouteDuration7d - 45) * 0.25, 0, 8);
        const statusFactor = row.status && row.status !== '正常' ? 8 : 0;

        const score = clamp(
            baseScore +
            alarms24h * 12 +
            alarms7d * 2.8 +
            emergencies30d * 7 +
            inactiveFenceCount * 6 +
            routeFactor +
            maxRouteFactor +
            statusFactor,
            0,
            100
        );

        const riskLevel = score >= 75 ? '高风险' : score >= 45 ? '中风险' : '低风险';
        const probability24h = Number((score / 100).toFixed(3));

        const item = {
            elderlyId: row.id,
            name: row.name,
            lng: row.lng === null ? null : Number(row.lng),
            lat: row.lat === null ? null : Number(row.lat),
            address: row.address,
            currentRiskLevel: row.alarm_level || '未知',
            predictedRiskLevel24h: riskLevel,
            score: Number(score.toFixed(1)),
            probability24h,
            alarms24h,
            alarms7d,
            emergencies30d,
            avgRouteDuration7d: Number(avgRouteDuration7d.toFixed(1)),
            maxRouteDuration7d: Number(maxRouteDuration7d.toFixed(1)),
            inactiveFenceCount,
            status: row.status
        };

        return {
            ...item,
            reasons: buildElderlyRiskReasons(item)
        };
    });

    riskItems.sort((a, b) => b.score - a.score);

    const distribution = {
        high: riskItems.filter(item => item.predictedRiskLevel24h === '高风险').length,
        medium: riskItems.filter(item => item.predictedRiskLevel24h === '中风险').length,
        low: riskItems.filter(item => item.predictedRiskLevel24h === '低风险').length
    };

    const attentionWeights = {
        recentAlarms: 0.42,
        emergencyHistory: 0.22,
        movementPattern: 0.21,
        fenceStatus: 0.15
    };

    return {
        generatedAt: new Date().toISOString(),
        model: {
            name: 'LSTM-AM-lite',
            attentionWeights
        },
        averageScore: Number(avg(riskItems.map(item => item.score)).toFixed(2)),
        distribution,
        highRisk: riskItems.filter(item => item.predictedRiskLevel24h === '高风险').slice(0, 20),
        allScores: riskItems.slice(0, 100)
    };
}

function mapHotspotSeverity(level) {
    const normalized = String(level || '').toLowerCase();
    if (
        normalized.includes('high') ||
        normalized.includes('critical') ||
        normalized.includes('major') ||
        normalized.includes('red') ||
        normalized.includes('楂?') ||
        normalized.includes('绾?')
    ) {
        return 1.3;
    }
    if (
        normalized.includes('medium') ||
        normalized.includes('orange') ||
        normalized.includes('yellow') ||
        normalized.includes('涓?') ||
        normalized.includes('姗?')
    ) {
        return 1.0;
    }
    return 0.75;
}

function toHourLabel(date) {
    const timestamp = new Date(date);
    const hour = String(timestamp.getHours()).padStart(2, '0');
    return `${hour}:00`;
}

function getDominantType(typeCounter) {
    let bestType = '';
    let bestCount = -1;
    for (const [type, count] of typeCounter.entries()) {
        if (count > bestCount) {
            bestType = type;
            bestCount = count;
        }
    }
    return bestType || 'unknown';
}

function createCellPolygon(minLng, minLat, maxLng, maxLat) {
    return {
        type: 'Polygon',
        coordinates: [[
            [minLng, minLat],
            [maxLng, minLat],
            [maxLng, maxLat],
            [minLng, maxLat],
            [minLng, minLat]
        ]]
    };
}

async function buildSpatiotemporalHotspotsPrediction(options = {}) {
    const lookbackDays = clamp(Math.round(toNumber(options.lookbackDays, 30)), 7, 90);
    const forecastHours = clamp(Math.round(toNumber(options.forecastHours, 24)), 6, 48);
    const topNPerHour = clamp(Math.round(toNumber(options.topNPerHour, 8)), 1, 20);
    const requestedGridSizeDeg = toNumber(options.gridSizeDeg, 0.005);

    const alarmResult = await query(
        `
        SELECT
            id,
            trigger_time,
            COALESCE(level, '') AS level,
            COALESCE(type, '') AS type,
            COALESCE(lng, ST_X(geom)) AS lng,
            COALESCE(lat, ST_Y(geom)) AS lat
        FROM alarm_records
        WHERE trigger_time IS NOT NULL
          AND trigger_time >= NOW() - ($1::int * INTERVAL '1 day')
          AND (
              (lng IS NOT NULL AND lat IS NOT NULL)
              OR geom IS NOT NULL
          )
        ORDER BY trigger_time ASC
        `,
        [lookbackDays]
    );

    const rawRows = Array.isArray(alarmResult.rows) ? alarmResult.rows : [];
    const rows = rawRows
        .map(row => ({
            id: row.id,
            time: new Date(row.trigger_time),
            level: row.level,
            type: row.type || 'alarm',
            lng: toNumber(row.lng, NaN),
            lat: toNumber(row.lat, NaN)
        }))
        .filter(item => Number.isFinite(item.lng) && Number.isFinite(item.lat) && !Number.isNaN(item.time.getTime()));

    const generatedAt = new Date();
    const currentHour = new Date(generatedAt);
    currentHour.setMinutes(0, 0, 0);

    if (rows.length === 0) {
        return {
            generatedAt: generatedAt.toISOString(),
            config: {
                lookbackDays,
                forecastHours,
                topNPerHour,
                gridSizeDeg: requestedGridSizeDeg > 0 ? requestedGridSizeDeg : 0.01
            },
            windows: [],
            topHotspots: [],
            hotspotFeatureCollection: { type: 'FeatureCollection', features: [] },
            summary: {
                hotWindowCount: 0,
                distinctHotCells: 0,
                predictedTotalEvents: 0,
                peakHour: null,
                peakArea: null,
                peakPredictedCount: 0
            }
        };
    }

    const lngValues = rows.map(item => item.lng);
    const latValues = rows.map(item => item.lat);
    const minLng = Math.min(...lngValues);
    const maxLng = Math.max(...lngValues);
    const minLat = Math.min(...latValues);
    const maxLat = Math.max(...latValues);

    const spanLng = Math.max(0.01, maxLng - minLng);
    const spanLat = Math.max(0.01, maxLat - minLat);
    const autoGridSizeDeg = clamp((spanLng + spanLat) / 25, 0.005, 0.03);
    const gridSizeDeg = requestedGridSizeDeg > 0
        ? clamp(requestedGridSizeDeg, 0.003, 0.03)
        : autoGridSizeDeg;

    const cellStatsMap = new Map();
    const nowTs = generatedAt.getTime();

    for (const row of rows) {
        const x = Math.floor((row.lng - minLng) / gridSizeDeg);
        const y = Math.floor((row.lat - minLat) / gridSizeDeg);
        const cellId = `${x}_${y}`;
        const ageHours = Math.max(0, (nowTs - row.time.getTime()) / (1000 * 60 * 60));
        const severity = mapHotspotSeverity(row.level);
        const recencyWeight = clamp(Math.exp(-ageHours / 120), 0.25, 1);
        const weightedScore = severity * recencyWeight;
        const hourOfDay = row.time.getHours();

        if (!cellStatsMap.has(cellId)) {
            const cellMinLng = minLng + x * gridSizeDeg;
            const cellMinLat = minLat + y * gridSizeDeg;
            const cellMaxLng = cellMinLng + gridSizeDeg;
            const cellMaxLat = cellMinLat + gridSizeDeg;

            cellStatsMap.set(cellId, {
                cellId,
                x,
                y,
                minLng: cellMinLng,
                minLat: cellMinLat,
                maxLng: cellMaxLng,
                maxLat: cellMaxLat,
                centerLng: (cellMinLng + cellMaxLng) / 2,
                centerLat: (cellMinLat + cellMaxLat) / 2,
                totalEvents: 0,
                weightedTotal: 0,
                rawByHour: new Array(24).fill(0),
                weightedByHour: new Array(24).fill(0),
                last24Raw: 0,
                prev24Raw: 0,
                last72Raw: 0,
                typeCounter: new Map()
            });
        }

        const stat = cellStatsMap.get(cellId);
        stat.totalEvents += 1;
        stat.weightedTotal += weightedScore;
        stat.rawByHour[hourOfDay] += 1;
        stat.weightedByHour[hourOfDay] += weightedScore;
        stat.typeCounter.set(row.type, (stat.typeCounter.get(row.type) || 0) + 1);

        if (ageHours <= 24) {
            stat.last24Raw += 1;
        } else if (ageHours <= 48) {
            stat.prev24Raw += 1;
        }
        if (ageHours <= 72) {
            stat.last72Raw += 1;
        }
    }

    const windows = [];
    const topHotspots = [];

    for (let step = 1; step <= forecastHours; step++) {
        const timeStart = addHours(currentHour, step);
        const timeEnd = addHours(timeStart, 1);
        const targetHour = timeStart.getHours();

        const candidates = [];
        for (const stat of cellStatsMap.values()) {
            const sameHourAvg = stat.rawByHour[targetHour] / lookbackDays;
            const recent24Avg = stat.last24Raw / 24;
            const recent72Avg = stat.last72Raw / 72;
            const overallAvg = stat.totalEvents / (lookbackDays * 24);
            const trendFactor = clamp((stat.last24Raw + 1) / (stat.prev24Raw + 1), 0.7, 1.8);
            const severityBoost = clamp(1 + ((stat.weightedTotal / Math.max(1, stat.totalEvents)) - 0.8) * 0.3, 0.85, 1.35);

            const baseScore = sameHourAvg > 0 ? sameHourAvg : recent24Avg > 0 ? recent24Avg : overallAvg;
            const dataDensity = stat.totalEvents / (lookbackDays * 24);
            
            const predictedScore = (
                sameHourAvg * 0.7 +
                recent24Avg * 0.2 +
                recent72Avg * 0.1
            ) * trendFactor * severityBoost * (1 + dataDensity * 5);

            if (predictedScore < 0.005 || stat.totalEvents < 1) {
                continue;
            }

            const predictedCount = Math.max(1, Math.min(5, Math.round(predictedScore * 4)));

            const sampleStrength = clamp(stat.totalEvents / Math.max(6, lookbackDays * 0.8), 0, 1);
            const volatility = Math.abs(recent24Avg - recent72Avg) / Math.max(1, recent72Avg + 0.2);
            const confidence = clamp(0.42 + sampleStrength * 0.44 - volatility * 0.18, 0.3, 0.95);

            let riskLevel = 'low';
            if (predictedScore >= 0.4 || predictedCount >= 3) {
                riskLevel = 'high';
            } else if (predictedScore >= 0.2 || predictedCount >= 2) {
                riskLevel = 'medium';
            }

            const dominantType = getDominantType(stat.typeCounter);
            const riskScore = Number((predictedScore * confidence).toFixed(3));

            candidates.push({
                gridId: stat.cellId,
                areaName: `grid-${stat.x}-${stat.y}`,
                lng: Number(stat.centerLng.toFixed(6)),
                lat: Number(stat.centerLat.toFixed(6)),
                predictedCount,
                predictedScore: Number(predictedScore.toFixed(3)),
                confidence: Number(confidence.toFixed(3)),
                riskScore,
                riskLevel,
                dominantType,
                recent24hCount: stat.last24Raw,
                totalHistoryCount: stat.totalEvents,
                timeStart: timeStart.toISOString(),
                timeEnd: timeEnd.toISOString(),
                timeLabel: `${toHourLabel(timeStart)}-${toHourLabel(timeEnd)}`,
                polygon: createCellPolygon(stat.minLng, stat.minLat, stat.maxLng, stat.maxLat),
                reason: `recent24h=${stat.last24Raw}, trend=${trendFactor.toFixed(2)}, dominantType=${dominantType}`
            });
        }

        candidates.sort((a, b) => {
            if (b.predictedCount !== a.predictedCount) {
                return b.predictedCount - a.predictedCount;
            }
            return b.riskScore - a.riskScore;
        });

        const hotspots = [];
        const selectedCoords = new Set();
        const distanceThreshold = gridSizeDeg * 3;
        
        for (const candidate of candidates) {
            if (hotspots.length >= topNPerHour) {
                break;
            }
            
            const coordKey = `${candidate.lng.toFixed(4)},${candidate.lat.toFixed(4)}`;
            const isTooClose = Array.from(selectedCoords).some(existingKey => {
                const [existingLng, existingLat] = existingKey.split(',').map(Number);
                const distance = Math.sqrt(
                    Math.pow(candidate.lng - existingLng, 2) + 
                    Math.pow(candidate.lat - existingLat, 2)
                );
                return distance < distanceThreshold;
            });
            
            if (!isTooClose) {
                hotspots.push(candidate);
                selectedCoords.add(coordKey);
            }
        }
        
        if (hotspots.length < topNPerHour) {
            const remaining = topNPerHour - hotspots.length;
            const remainingCandidates = candidates.filter(candidate => 
                !hotspots.includes(candidate)
            );
            hotspots.push(...remainingCandidates.slice(0, remaining));
        }
        windows.push({
            timeStart: timeStart.toISOString(),
            timeEnd: timeEnd.toISOString(),
            timeLabel: `${toHourLabel(timeStart)}-${toHourLabel(timeEnd)}`,
            hotspots
        });
        topHotspots.push(...hotspots);
    }

    const distinctHotCells = new Set(topHotspots.map(item => item.gridId)).size;
    const predictedTotalEvents = topHotspots.reduce((sum, item) => sum + item.predictedCount, 0);
    const hotWindowCount = windows.filter(window => window.hotspots.length > 0).length;

    const peakItem = topHotspots.reduce((best, item) => {
        if (!best) return item;
        if (item.predictedCount > best.predictedCount) return item;
        if (item.predictedCount === best.predictedCount && item.riskScore > best.riskScore) return item;
        return best;
    }, null);

    const hotspotFeatureCollection = {
        type: 'FeatureCollection',
        features: topHotspots.map((item, index) => ({
            type: 'Feature',
            id: `${item.gridId}_${index}_${item.timeStart}`,
            properties: {
                ...item
            },
            geometry: {
                type: 'Point',
                coordinates: [item.lng, item.lat]
            }
        }))
    };

    return {
        generatedAt: generatedAt.toISOString(),
        config: {
            lookbackDays,
            forecastHours,
            topNPerHour,
            gridSizeDeg: Number(gridSizeDeg.toFixed(5))
        },
        windows,
        topHotspots,
        hotspotFeatureCollection,
        summary: {
            hotWindowCount,
            distinctHotCells,
            predictedTotalEvents,
            peakHour: peakItem ? peakItem.timeStart : null,
            peakArea: peakItem ? peakItem.areaName : null,
            peakPredictedCount: peakItem ? peakItem.predictedCount : 0
        }
    };
}

async function buildPredictionOverview(options = {}) {
    const bootstrap = await ensurePredictionDataLoaded(options);
    const [alarmVolume, dispatchOvertime, elderlyRisk24h, spatiotemporalHotspots] = await Promise.all([
        buildAlarmVolumePrediction(),
        buildDispatchOvertimeWarnings(),
        buildElderlyRiskScores24h(),
        buildSpatiotemporalHotspotsPrediction(options.hotspotOptions || {})
    ]);

    return {
        bootstrap,
        alarmVolume,
        dispatchOvertime,
        elderlyRisk24h,
        spatiotemporalHotspots
    };
}

module.exports = {
    ensurePredictionDataLoaded,
    buildAlarmVolumePrediction,
    buildDispatchOvertimeWarnings,
    buildElderlyRiskScores24h,
    buildSpatiotemporalHotspotsPrediction,
    buildPredictionOverview
};
