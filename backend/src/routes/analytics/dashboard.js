const express = require('express');
const router = express.Router();
const { query } = require('../../config/database');
const { optionalAuth } = require('../../middleware/auth.middleware');

router.use(optionalAuth);

const DASHBOARD_LAYER_KEYS = [
    'elderly',
    'facility',
    'community',
    'hospital',
    'alarms',
    'serviceAreas',
    'blindAreas',
    'emergencyTracks'
];

const POINT_LAYER_CONFIG = {
    elderly: {
        table: 'elderly',
        alias: 'e',
        idField: 'id',
        nameExpr: 'e.name',
        fields: [
            { expr: 'e.alarm_level', as: 'alarm_level' },
            { expr: 'e.status', as: 'status' },
            { expr: 'e.phone', as: 'phone' },
            { expr: 'e.address', as: 'address' }
        ],
        orderBy: 'id DESC'
    },
    facility: {
        table: 'facilities',
        alias: 'f',
        idField: 'id',
        nameExpr: 'f.name',
        fields: [
            { expr: 'f.type', as: 'type' },
            { expr: 'f.phone', as: 'phone' },
            { expr: 'f.address', as: 'address' }
        ],
        orderBy: 'id DESC'
    },
    community: {
        table: 'communities',
        alias: 'c',
        idField: 'id',
        nameExpr: 'c.name',
        fields: [
            { expr: 'c.type', as: 'type' },
            { expr: 'c.phone', as: 'phone' },
            { expr: 'c.address', as: 'address' }
        ],
        orderBy: 'id DESC'
    },
    hospital: {
        table: 'hospitals',
        alias: 'h',
        idField: 'id',
        nameExpr: 'h.name',
        fields: [
            { expr: 'h.type', as: 'type' },
            { expr: 'h.phone', as: 'phone' },
            { expr: 'h.address', as: 'address' }
        ],
        orderBy: 'id DESC'
    },
    alarms: {
        table: 'alarm_records',
        alias: 'a',
        idField: 'id',
        nameExpr: 'COALESCE(a.name, a.type, CONCAT(\'alarm-\', a.id::varchar))',
        fields: [
            { expr: 'a.type', as: 'type' },
            { expr: 'a.level', as: 'level' },
            { expr: 'a.status', as: 'status' },
            { expr: 'a.trigger_time', as: 'trigger_time' },
            { expr: 'a.elderly_id', as: 'elderly_id' },
            { expr: 'a.address', as: 'address' }
        ],
        timeField: 'trigger_time',
        orderBy: 'trigger_time DESC NULLS LAST, id DESC'
    }
};

const GEOMETRY_LAYER_CONFIG = {
    serviceAreas: {
        table: 'service_areas',
        alias: 'sa',
        geomExpr: 'sa.geom',
        idExpr: 'sa.id',
        nameExpr: 'COALESCE(sa.facility_name, CONCAT(\'service-area-\', sa.id::varchar))',
        fields: [
            { expr: 'sa.facility_id', as: 'facility_id' },
            { expr: 'sa.facility_type', as: 'facility_type' },
            { expr: 'sa.coverage_radius', as: 'coverage_radius' },
            { expr: 'sa.coverage_area', as: 'coverage_area' },
            { expr: 'sa.elderly_count', as: 'elderly_count' }
        ],
        limit: 1000,
        orderBy: 'sa.id DESC'
    },
    blindAreas: {
        table: 'service_blind_areas',
        alias: 'sba',
        geomExpr: 'sba.geom',
        idExpr: 'sba.id',
        nameExpr: 'COALESCE(sba.name, CONCAT(\'blind-area-\', sba.id::varchar))',
        fields: [
            { expr: 'sba.priority_level', as: 'priority_level' },
            { expr: 'sba.area_size', as: 'area_size' },
            { expr: 'sba.elderly_count', as: 'elderly_count' },
            { expr: 'sba.center_lng', as: 'center_lng' },
            { expr: 'sba.center_lat', as: 'center_lat' },
            { expr: 'sba.nearest_facility_distance', as: 'nearest_facility_distance' }
        ],
        limit: 1000,
        orderBy: 'sba.priority_level DESC, sba.elderly_count DESC'
    },
    emergencyTracks: {
        table: 'routes',
        alias: 'r',
        geomExpr: 'r.geom',
        idExpr: 'r.id',
        nameExpr: 'COALESCE(r.name, CONCAT(\'route-\', r.id::varchar))',
        fields: [
            { expr: 'r.elderly_id', as: 'elderly_id' },
            { expr: 'r.start_time', as: 'start_time' },
            { expr: 'r.end_time', as: 'end_time' },
            { expr: 'r.distance', as: 'distance' },
            { expr: 'r.duration', as: 'duration' },
            { expr: 'r.road_name', as: 'road_name' }
        ],
        timeExpr: 'COALESCE(r.start_time, r.created_at)',
        limit: 1200,
        orderBy: 'COALESCE(r.start_time, r.created_at) DESC NULLS LAST, r.id DESC'
    }
};

router.get('/overview', async (req, res, next) => {
    try {
        const result = await query(`
            SELECT
                (SELECT COUNT(*) FROM elderly) AS total_elderly,
                (
                    SELECT COUNT(*)
                    FROM elderly
                    WHERE LOWER(TRIM(COALESCE(alarm_level, ''))) IN (
                        '高风险', '高', '红', 'critical', 'high', 'major', 'red'
                    )
                ) AS high_risk_count,
                (
                    SELECT COUNT(*)
                    FROM emergencies
                    WHERE LOWER(TRIM(COALESCE(status, ''))) IN (
                        '待处理', '处理中', 'pending', 'processing'
                    )
                ) AS pending_emergencies,
                (SELECT COUNT(*) FROM facilities) AS total_facilities,
                (SELECT COUNT(*) FROM staff) AS total_staff,
                (
                    SELECT COUNT(*)
                    FROM dispatch_records
                    WHERE LOWER(TRIM(COALESCE(status, ''))) IN (
                        '待接单', '已接单', '处理中', 'pending', 'accepted', 'processing'
                    )
                ) AS active_dispatches,
                (
                    SELECT COUNT(*)
                    FROM alarm_records
                    WHERE DATE(trigger_time) = CURRENT_DATE
                ) AS today_alarms
        `);

        res.json(result.rows[0] || {});
    } catch (err) {
        next(err);
    }
});

router.get('/alarm-trend', async (req, res, next) => {
    try {
        const days = clampNumber(req.query.days, 7, 1, 60);
        const result = await query(`
            SELECT
                DATE_TRUNC('day', trigger_time) AS date,
                COUNT(*)::int AS total,
                COUNT(*) FILTER (
                    WHERE LOWER(TRIM(COALESCE(level, ''))) IN ('红', 'high', 'critical', 'major', 'red')
                )::int AS high,
                COUNT(*) FILTER (
                    WHERE LOWER(TRIM(COALESCE(level, ''))) IN ('橙', '中', 'medium', 'orange')
                )::int AS medium,
                COUNT(*) FILTER (
                    WHERE LOWER(TRIM(COALESCE(level, ''))) IN ('黄', '低', 'low', 'yellow')
                )::int AS low
            FROM alarm_records
            WHERE trigger_time >= NOW() - ($1::int * INTERVAL '1 day')
            GROUP BY DATE_TRUNC('day', trigger_time)
            ORDER BY date ASC
        `, [days]);

        res.json(result.rows);
    } catch (err) {
        next(err);
    }
});

router.get('/elderly-distribution', async (req, res, next) => {
    try {
        const result = await query(`
            SELECT
                COALESCE(alarm_level, '未标注') AS risk_level,
                COUNT(*)::int AS count
            FROM elderly
            GROUP BY COALESCE(alarm_level, '未标注')
            ORDER BY count DESC
        `);
        res.json(result.rows);
    } catch (err) {
        next(err);
    }
});

router.get('/facility-coverage', async (req, res, next) => {
    try {
        const result = await query(`
            SELECT
                COALESCE(type, '未分类') AS type,
                COUNT(*)::int AS count
            FROM facilities
            GROUP BY COALESCE(type, '未分类')
            ORDER BY count DESC
        `);
        res.json(result.rows);
    } catch (err) {
        next(err);
    }
});

router.get('/staff-performance', async (req, res, next) => {
    try {
        const startDate = req.query.start_date || '1970-01-01';
        const endDate = req.query.end_date || '2100-01-01';
        const result = await query(`
            SELECT
                s.id,
                s.name,
                s.department,
                COUNT(d.id)::int AS total_dispatches,
                COUNT(d.id) FILTER (
                    WHERE LOWER(TRIM(COALESCE(d.status, ''))) IN ('已完成', 'done', 'completed')
                )::int AS completed,
                AVG(EXTRACT(EPOCH FROM (d.actual_arrival_time - d.dispatch_time)) / 60)
                    FILTER (WHERE d.actual_arrival_time IS NOT NULL AND d.dispatch_time IS NOT NULL)
                    ::double precision AS avg_response_time
            FROM staff s
            LEFT JOIN dispatch_records d
                ON d.staff_id = s.id
               AND d.dispatch_time >= $1::timestamp
               AND d.dispatch_time <= $2::timestamp
            GROUP BY s.id, s.name, s.department
            ORDER BY total_dispatches DESC, s.id ASC
        `, [startDate, endDate]);
        res.json(result.rows);
    } catch (err) {
        next(err);
    }
});

router.get('/realtime-status', async (req, res, next) => {
    try {
        const result = await query(`
            SELECT
                (
                    SELECT COUNT(*)
                    FROM emergencies
                    WHERE LOWER(TRIM(COALESCE(status, ''))) IN (
                        '待处理', '处理中', 'pending', 'processing'
                    )
                ) AS active_emergencies,
                (SELECT COUNT(*) FROM staff) AS on_duty_staff,
                (
                    SELECT COUNT(*)
                    FROM dispatch_records
                    WHERE LOWER(TRIM(COALESCE(status, ''))) IN (
                        '待接单', '已接单', '处理中', 'pending', 'accepted', 'processing'
                    )
                ) AS active_dispatches,
                (
                    SELECT COUNT(*)
                    FROM alarm_records
                    WHERE DATE(trigger_time) = CURRENT_DATE
                ) AS today_alarms
        `);
        res.json(result.rows[0] || {});
    } catch (err) {
        next(err);
    }
});

router.get('/heatmap-data', async (req, res, next) => {
    try {
        const result = await query(`
            WITH alarm_points AS (
                SELECT
                    CASE
                        WHEN a.geom IS NOT NULL THEN a.geom
                        WHEN a.lng IS NOT NULL AND a.lat IS NOT NULL THEN ST_SetSRID(ST_MakePoint(a.lng, a.lat), 4326)
                        ELSE NULL
                    END AS geom
                FROM alarm_records a
                WHERE a.trigger_time >= NOW() - INTERVAL '30 days'
            )
            SELECT
                ST_X(ap.geom)::double precision AS lng,
                ST_Y(ap.geom)::double precision AS lat,
                COUNT(*)::int AS weight
            FROM alarm_points ap
            WHERE ap.geom IS NOT NULL
            GROUP BY ST_X(ap.geom), ST_Y(ap.geom)
            ORDER BY weight DESC
            LIMIT 2000
        `);
        res.json(result.rows);
    } catch (err) {
        next(err);
    }
});

router.get('/age-distribution', async (req, res, next) => {
    try {
        const hasAge = await tableHasColumn('elderly', 'age');
        if (!hasAge) {
            const fallback = await query(`
                SELECT
                    CASE
                        WHEN LOWER(TRIM(COALESCE(alarm_level, ''))) IN ('高风险', '高', '红') THEN '高风险组'
                        WHEN LOWER(TRIM(COALESCE(alarm_level, ''))) IN ('中风险', '中', '橙') THEN '中风险组'
                        WHEN LOWER(TRIM(COALESCE(alarm_level, ''))) IN ('低风险', '低', '黄') THEN '低风险组'
                        ELSE '未标注'
                    END AS age_group,
                    COUNT(*)::int AS count
                FROM elderly
                GROUP BY age_group
                ORDER BY count DESC
            `);
            return res.json(fallback.rows);
        }

        const result = await query(`
            SELECT
                CASE
                    WHEN age < 60 THEN '60岁以下'
                    WHEN age >= 60 AND age < 70 THEN '60-69岁'
                    WHEN age >= 70 AND age < 80 THEN '70-79岁'
                    WHEN age >= 80 AND age < 90 THEN '80-89岁'
                    ELSE '90岁及以上'
                END AS age_group,
                COUNT(*)::int AS count
            FROM elderly
            GROUP BY age_group
            ORDER BY
                CASE age_group
                    WHEN '60岁以下' THEN 1
                    WHEN '60-69岁' THEN 2
                    WHEN '70-79岁' THEN 3
                    WHEN '80-89岁' THEN 4
                    ELSE 5
                END
        `);
        return res.json(result.rows);
    } catch (err) {
        next(err);
    }
});

router.get('/map-layers', async (req, res, next) => {
    try {
        const bbox = parseBboxParam(req.query.bbox) || [114.6, 25.5, 115.2, 26.1];
        const windowHours = parseTimeWindowHours(req.query.windowHours);
        const zoom = clampNumber(req.query.zoom, 12, 4, 20);
        const maxPoints = clampNumber(req.query.maxPoints, 1200, 200, 4000);
        const layers = parseLayerList(req.query.layers, DASHBOARD_LAYER_KEYS);
        const geometry = parseGeometryInput(req.query.geometry);
        if (req.query.geometry != null && !geometry) {
            return res.status(400).json({ success: false, message: 'Invalid geometry payload' });
        }
        const geometryText = geometry ? JSON.stringify(geometry) : null;
        const [gridLng, gridLat] = computeGridSize(bbox, zoom);

        const options = {
            bbox,
            windowHours,
            gridLng,
            gridLat,
            maxPoints,
            geometryText
        };

        const layerEntries = await Promise.all(
            layers.map(async (layerKey) => {
                if (POINT_LAYER_CONFIG[layerKey]) {
                    const layerPayload = await fetchPointLayerCollection(layerKey, options);
                    return [layerKey, layerPayload];
                }

                if (GEOMETRY_LAYER_CONFIG[layerKey]) {
                    const layerPayload = await fetchGeometryLayerCollection(layerKey, options);
                    return [layerKey, layerPayload];
                }

                return [layerKey, emptyFeatureCollection()];
            })
        );

        const layerMap = {};
        layerEntries.forEach(([key, value]) => {
            layerMap[key] = value;
        });

        res.json({
            success: true,
            data: {
                bbox,
                zoom,
                windowHours,
                geometry,
                layers: layerMap
            }
        });
    } catch (err) {
        next(err);
    }
});

router.post('/selection-summary', async (req, res, next) => {
    try {
        const geometry = parseGeometryInput(req.body?.geometry);
        if (!geometry) {
            return res.status(400).json({ success: false, message: 'Invalid geometry payload' });
        }

        const geometryText = JSON.stringify(geometry);
        const windowHours = parseTimeWindowHours(req.body?.windowHours);

        const summaryResult = await query(`
            WITH area AS (
                SELECT ST_SetSRID(ST_GeomFromGeoJSON($1), 4326) AS geom
            ),
            elderly_points AS (
                SELECT
                    e.id,
                    e.alarm_level,
                    ${pointGeometryExpression('e')} AS geom
                FROM elderly e
                WHERE ${pointGeometryExpression('e')} IS NOT NULL
            ),
            facility_points AS (
                SELECT
                    f.id,
                    ${pointGeometryExpression('f')} AS geom
                FROM facilities f
                WHERE ${pointGeometryExpression('f')} IS NOT NULL
            ),
            community_points AS (
                SELECT
                    c.id,
                    ${pointGeometryExpression('c')} AS geom
                FROM communities c
                WHERE ${pointGeometryExpression('c')} IS NOT NULL
            ),
            hospital_points AS (
                SELECT
                    h.id,
                    ${pointGeometryExpression('h')} AS geom
                FROM hospitals h
                WHERE ${pointGeometryExpression('h')} IS NOT NULL
            ),
            alarm_points AS (
                SELECT
                    a.id,
                    ${pointGeometryExpression('a')} AS geom
                FROM alarm_records a
                WHERE ${pointGeometryExpression('a')} IS NOT NULL
                  AND a.trigger_time >= NOW() - ($2::int * INTERVAL '1 hour')
            ),
            emergency_tracks AS (
                SELECT r.id, r.geom
                FROM routes r
                WHERE r.geom IS NOT NULL
                  AND COALESCE(r.start_time, r.created_at) >= NOW() - ($2::int * INTERVAL '1 hour')
            )
            SELECT
                (SELECT COUNT(*)::int FROM elderly_points ep, area ar WHERE ST_Intersects(ep.geom, ar.geom)) AS elderly_count,
                (
                    SELECT COUNT(*)::int
                    FROM elderly_points ep, area ar
                    WHERE ST_Intersects(ep.geom, ar.geom)
                      AND LOWER(TRIM(COALESCE(ep.alarm_level, ''))) IN (
                          '高风险', '高', '红', 'critical', 'high', 'major', 'red'
                      )
                ) AS high_risk_elderly_count,
                (SELECT COUNT(*)::int FROM facility_points fp, area ar WHERE ST_Intersects(fp.geom, ar.geom)) AS facility_count,
                (SELECT COUNT(*)::int FROM community_points cp, area ar WHERE ST_Intersects(cp.geom, ar.geom)) AS community_count,
                (SELECT COUNT(*)::int FROM hospital_points hp, area ar WHERE ST_Intersects(hp.geom, ar.geom)) AS hospital_count,
                (SELECT COUNT(*)::int FROM alarm_points ap, area ar WHERE ST_Intersects(ap.geom, ar.geom)) AS alarm_count,
                (
                    SELECT COUNT(*)::int
                    FROM service_areas sa, area ar
                    WHERE sa.geom IS NOT NULL
                      AND ST_Intersects(sa.geom, ar.geom)
                ) AS service_area_count,
                (
                    SELECT COUNT(*)::int
                    FROM service_blind_areas sba, area ar
                    WHERE sba.geom IS NOT NULL
                      AND ST_Intersects(sba.geom, ar.geom)
                ) AS blind_area_count,
                (
                    SELECT COUNT(*)::int
                    FROM emergency_tracks et, area ar
                    WHERE ST_Intersects(et.geom, ar.geom)
                ) AS emergency_track_count
        `, [geometryText, windowHours]);

        const alarmsResult = await query(`
            WITH area AS (
                SELECT ST_SetSRID(ST_GeomFromGeoJSON($1), 4326) AS geom
            ),
            alarm_points AS (
                SELECT
                    a.id,
                    a.type,
                    a.level,
                    a.status,
                    a.trigger_time,
                    a.address,
                    a.elderly_id,
                    ${pointGeometryExpression('a')} AS geom
                FROM alarm_records a
                WHERE ${pointGeometryExpression('a')} IS NOT NULL
                  AND a.trigger_time >= NOW() - ($2::int * INTERVAL '1 hour')
            )
            SELECT
                ap.id,
                ap.type,
                ap.level,
                ap.status,
                ap.trigger_time,
                ap.address,
                ap.elderly_id,
                e.name AS elderly_name,
                ST_X(ap.geom)::double precision AS lng,
                ST_Y(ap.geom)::double precision AS lat,
                ST_AsGeoJSON(ap.geom) AS geojson
            FROM alarm_points ap
            JOIN area ar ON ST_Intersects(ap.geom, ar.geom)
            LEFT JOIN elderly e ON e.id = ap.elderly_id
            ORDER BY ap.trigger_time DESC
            LIMIT 50
        `, [geometryText, windowHours]);

        res.json({
            success: true,
            data: {
                summary: summaryResult.rows[0] || {},
                recentAlarms: alarmsResult.rows.map(formatAlarmRow),
                geometry
            }
        });
    } catch (err) {
        next(err);
    }
});

router.post('/risk-regions', async (req, res, next) => {
    try {
        const geometry = parseGeometryInput(req.body?.geometry);
        const geometryText = geometry ? JSON.stringify(geometry) : null;
        const windowHours = parseTimeWindowHours(req.body?.windowHours);

        const result = await query(`
            WITH filter_area AS (
                SELECT
                    CASE
                        WHEN $1::text IS NULL THEN NULL::geometry
                        ELSE ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)
                    END AS geom
            ),
            valid_boundaries AS (
                SELECT
                    b.id,
                    b.name,
                    COALESCE(
                        (
                            SELECT ST_Union(d.geom)
                            FROM ST_Dump(
                                ST_CollectionExtract(ST_MakeValid(b.geom), 3)
                            ) AS d
                        ),
                        CASE
                            WHEN b.lng IS NOT NULL AND b.lat IS NOT NULL THEN
                                ST_Buffer(
                                    ST_SetSRID(ST_MakePoint(b.lng, b.lat), 4326)::geography,
                                    500
                                )::geometry
                            ELSE NULL
                        END
                    ) AS geom
                FROM boundaries b
            ),
            filtered_boundaries AS (
                SELECT vb.*
                FROM valid_boundaries vb
                CROSS JOIN filter_area fa
                WHERE vb.geom IS NOT NULL
                  AND (fa.geom IS NULL OR ST_Intersects(vb.geom, fa.geom))
            ),
            elderly_points AS (
                SELECT
                    e.id,
                    ${pointGeometryExpression('e')} AS geom
                FROM elderly e
                WHERE ${pointGeometryExpression('e')} IS NOT NULL
            ),
            hospital_points AS (
                SELECT
                    h.id,
                    ${pointGeometryExpression('h')} AS geom
                FROM hospitals h
                WHERE ${pointGeometryExpression('h')} IS NOT NULL
            ),
            alarm_points AS (
                SELECT
                    a.id,
                    a.level,
                    ${pointGeometryExpression('a')} AS geom
                FROM alarm_records a
                WHERE ${pointGeometryExpression('a')} IS NOT NULL
                  AND a.trigger_time >= NOW() - ($2::int * INTERVAL '1 hour')
            ),
            stats AS (
                SELECT
                    fb.id,
                    fb.name,
                    ST_AsGeoJSON(fb.geom) AS geojson,
                    COALESCE(ec.elderly_count, 0)::int AS elderly_count,
                    COALESCE(hc.hospital_count, 0)::int AS hospital_count,
                    COALESCE(ac.alarm_count, 0)::int AS alarm_count,
                    COALESCE(ac.high_risk_alarm_count, 0)::int AS high_risk_alarm_count
                FROM filtered_boundaries fb
                LEFT JOIN LATERAL (
                    SELECT COUNT(*) AS elderly_count
                    FROM elderly_points ep
                    WHERE ST_Covers(fb.geom, ep.geom)
                ) ec ON true
                LEFT JOIN LATERAL (
                    SELECT COUNT(*) AS hospital_count
                    FROM hospital_points hp
                    WHERE ST_Covers(fb.geom, hp.geom)
                ) hc ON true
                LEFT JOIN LATERAL (
                    SELECT
                        COUNT(*) AS alarm_count,
                        COUNT(*) FILTER (
                            WHERE LOWER(TRIM(COALESCE(ap.level, ''))) IN (
                                '高风险', '高', '红', 'critical', 'high', 'major', 'red', 'orange', '橙'
                            )
                        ) AS high_risk_alarm_count
                    FROM alarm_points ap
                    WHERE ST_Covers(fb.geom, ap.geom)
                ) ac ON true
            ),
            scored AS (
                SELECT
                    s.*,
                    (
                        (s.high_risk_alarm_count * 2.0) +
                        (s.alarm_count * 1.2) +
                        (s.elderly_count * 0.35)
                    ) / GREATEST((s.hospital_count + 1), 1)::double precision AS raw_score
                FROM stats s
            ),
            normalized AS (
                SELECT
                    sc.*,
                    CASE
                        WHEN MAX(sc.raw_score) OVER () > 0
                            THEN sc.raw_score / MAX(sc.raw_score) OVER ()
                        ELSE 0
                    END AS risk_score
                FROM scored sc
            )
            SELECT
                n.id,
                n.name,
                n.geojson,
                n.elderly_count,
                n.hospital_count,
                n.alarm_count,
                n.high_risk_alarm_count,
                ROUND(n.risk_score::numeric, 4)::double precision AS risk_score,
                CASE
                    WHEN n.risk_score >= 0.75 THEN '高风险'
                    WHEN n.risk_score >= 0.50 THEN '中风险'
                    ELSE '低风险'
                END AS risk_level
            FROM normalized n
            ORDER BY n.risk_score DESC, n.high_risk_alarm_count DESC, n.alarm_count DESC, n.id ASC
            LIMIT 50
        `, [geometryText, windowHours]);

        res.json({
            success: true,
            data: result.rows.map(row => ({
                id: row.id,
                name: row.name,
                geometry: parseGeoJSON(row.geojson),
                riskScore: toNumber(row.risk_score, 0),
                riskLevel: row.risk_level,
                elderlyCount: toNumber(row.elderly_count, 0),
                hospitalCount: toNumber(row.hospital_count, 0),
                alarmCount: toNumber(row.alarm_count, 0),
                highRiskAlarmCount: toNumber(row.high_risk_alarm_count, 0)
            }))
        });
    } catch (err) {
        next(err);
    }
});

router.get('/point-detail', async (req, res, next) => {
    try {
        const layer = String(req.query.layer || '').trim();
        const id = toNumber(req.query.id, NaN);
        const windowHours = parseTimeWindowHours(req.query.windowHours);

        if (!layer || !Number.isFinite(id)) {
            return res.status(400).json({ success: false, message: 'Invalid layer or id' });
        }

        if (!['elderly', 'facility', 'community', 'hospital', 'alarms'].includes(layer)) {
            return res.status(400).json({ success: false, message: 'Unsupported layer' });
        }

        const detail = await loadPointDetail(layer, id, windowHours);
        if (!detail) {
            return res.status(404).json({ success: false, message: 'Record not found' });
        }

        res.json({
            success: true,
            data: detail
        });
    } catch (err) {
        next(err);
    }
});

async function fetchPointLayerCollection(layerKey, options) {
    const config = POINT_LAYER_CONFIG[layerKey];
    if (!config) return emptyFeatureCollection();

    const { bbox, windowHours, gridLng, gridLat, maxPoints, geometryText } = options;
    const hasTimeFilter = Boolean(config.timeField);
    const timeIndex = hasTimeFilter ? 5 : null;
    const geometryIndex = hasTimeFilter ? 6 : 5;
    const selectColumns = [
        `${config.alias}.${config.idField} AS id`,
        `${config.nameExpr} AS name`,
        ...config.fields.map(field => `${field.expr} AS ${field.as}`),
        `${pointGeometryExpression(config.alias)} AS geom`
    ].join(',\n                    ');
    const fieldColumns = ['id', 'name', ...config.fields.map(field => field.as)];
    const timeCondition = hasTimeFilter
        ? `AND ${config.alias}.${config.timeField} >= NOW() - ($${timeIndex}::int * INTERVAL '1 hour')`
        : '';

    const baseCte = `
        WITH filter_area AS (
            SELECT
                CASE
                    WHEN $${geometryIndex}::text IS NULL THEN NULL::geometry
                    ELSE ST_SetSRID(ST_GeomFromGeoJSON($${geometryIndex}), 4326)
                END AS geom
        ),
        points AS (
            SELECT
                ${selectColumns}
            FROM ${config.table} ${config.alias}
            WHERE ${pointGeometryExpression(config.alias)} IS NOT NULL
              ${timeCondition}
        ),
        filtered AS (
            SELECT p.*
            FROM points p
            CROSS JOIN filter_area fa
            WHERE ST_Intersects(p.geom, ST_MakeEnvelope($1, $2, $3, $4, 4326))
              AND (fa.geom IS NULL OR ST_Intersects(p.geom, fa.geom))
        )
    `;

    const countParams = hasTimeFilter
        ? [bbox[0], bbox[1], bbox[2], bbox[3], windowHours, geometryText]
        : [bbox[0], bbox[1], bbox[2], bbox[3], geometryText];

    const totalResult = await query(`${baseCte} SELECT COUNT(*)::int AS total FROM filtered`, countParams);
    const total = toNumber(totalResult.rows[0]?.total, 0);

    if (total > maxPoints) {
        const clusterLimit = Math.max(300, Math.floor(maxPoints * 1.5));
        const clusterParams = hasTimeFilter
            ? [bbox[0], bbox[1], bbox[2], bbox[3], windowHours, geometryText, gridLng, gridLat, clusterLimit]
            : [bbox[0], bbox[1], bbox[2], bbox[3], geometryText, gridLng, gridLat, clusterLimit];
        const gridLngIndex = hasTimeFilter ? 7 : 6;
        const gridLatIndex = hasTimeFilter ? 8 : 7;
        const clusterLimitIndex = hasTimeFilter ? 9 : 8;

        const clusterResult = await query(`
            ${baseCte}
            SELECT
                FLOOR((ST_X(geom) - $1) / NULLIF($${gridLngIndex}::double precision, 0))::int AS gx,
                FLOOR((ST_Y(geom) - $2) / NULLIF($${gridLatIndex}::double precision, 0))::int AS gy,
                COUNT(*)::int AS cluster_count,
                AVG(ST_X(geom))::double precision AS lng,
                AVG(ST_Y(geom))::double precision AS lat
            FROM filtered
            GROUP BY gx, gy
            ORDER BY cluster_count DESC
            LIMIT $${clusterLimitIndex}
        `, clusterParams);

        const features = clusterResult.rows.map(row => ({
            type: 'Feature',
            geometry: {
                type: 'Point',
                coordinates: [toNumber(row.lng, 0), toNumber(row.lat, 0)]
            },
            properties: {
                id: `cluster-${layerKey}-${row.gx}-${row.gy}`,
                name: `${layerKey}-cluster`,
                layerKey,
                isCluster: true,
                clusterCount: toNumber(row.cluster_count, 0)
            }
        }));

        return {
            type: 'FeatureCollection',
            features,
            meta: {
                total,
                returned: features.length,
                clustered: true,
                clusterField: 'clusterCount'
            }
        };
    }

    const dataParams = hasTimeFilter
        ? [bbox[0], bbox[1], bbox[2], bbox[3], windowHours, geometryText, maxPoints]
        : [bbox[0], bbox[1], bbox[2], bbox[3], geometryText, maxPoints];
    const dataLimitIndex = hasTimeFilter ? 7 : 6;

    const rowsResult = await query(`
        ${baseCte}
        SELECT
            ${fieldColumns.join(', ')},
            ST_X(geom)::double precision AS lng,
            ST_Y(geom)::double precision AS lat,
            ST_AsGeoJSON(geom) AS geojson
        FROM filtered
        ORDER BY ${config.orderBy || 'id DESC'}
        LIMIT $${dataLimitIndex}
    `, dataParams);

    const features = rowsResult.rows.map(row => {
        const properties = {
            layerKey,
            isCluster: false
        };
        fieldColumns.forEach(column => {
            properties[column] = row[column];
        });
        properties.lng = toNumber(row.lng, null);
        properties.lat = toNumber(row.lat, null);

        return {
            type: 'Feature',
            geometry: parseGeoJSON(row.geojson),
            properties
        };
    });

    return {
        type: 'FeatureCollection',
        features,
        meta: {
            total,
            returned: features.length,
            clustered: false
        }
    };
}

async function fetchGeometryLayerCollection(layerKey, options) {
    if (layerKey === 'serviceAreas') {
        if (!(await tableExists('service_areas'))) {
            return emptyFeatureCollection();
        }
        return fetchMergedServiceAreaCollection(options);
    }

    const config = GEOMETRY_LAYER_CONFIG[layerKey];
    if (!config) return emptyFeatureCollection();
    if (!(await tableExists(config.table))) {
        return emptyFeatureCollection();
    }

    const { bbox, windowHours, geometryText } = options;
    const hasTimeFilter = Boolean(config.timeExpr);
    const timeIndex = hasTimeFilter ? 5 : null;
    const geometryIndex = hasTimeFilter ? 6 : 5;
    const timeCondition = hasTimeFilter
        ? `AND ${config.timeExpr} >= NOW() - ($${timeIndex}::int * INTERVAL '1 hour')`
        : '';
    const params = hasTimeFilter
        ? [bbox[0], bbox[1], bbox[2], bbox[3], windowHours, geometryText, config.limit || 1000]
        : [bbox[0], bbox[1], bbox[2], bbox[3], geometryText, config.limit || 1000];
    const limitIndex = hasTimeFilter ? 7 : 6;
    const selectFields = [
        `${config.idExpr} AS id`,
        `${config.nameExpr} AS name`,
        ...config.fields.map(field => `${field.expr} AS ${field.as}`),
        `ST_AsGeoJSON(${config.geomExpr}) AS geojson`
    ].join(',\n                ');

    const rowsResult = await query(`
        WITH filter_area AS (
            SELECT
                CASE
                    WHEN $${geometryIndex}::text IS NULL THEN NULL::geometry
                    ELSE ST_SetSRID(ST_GeomFromGeoJSON($${geometryIndex}), 4326)
                END AS geom
        )
        SELECT
            ${selectFields}
        FROM ${config.table} ${config.alias}
        CROSS JOIN filter_area fa
        WHERE ${config.geomExpr} IS NOT NULL
          AND ST_Intersects(${config.geomExpr}, ST_MakeEnvelope($1, $2, $3, $4, 4326))
          AND (fa.geom IS NULL OR ST_Intersects(${config.geomExpr}, fa.geom))
          ${timeCondition}
        ORDER BY ${config.orderBy || `${config.alias}.id DESC`}
        LIMIT $${limitIndex}
    `, params);

    const features = rowsResult.rows
        .map(row => {
            const geometry = parseGeoJSON(row.geojson);
            if (!geometry) return null;
            const properties = {
                id: row.id,
                name: row.name,
                layerKey
            };
            config.fields.forEach(field => {
                properties[field.as] = row[field.as];
            });
            return {
                type: 'Feature',
                geometry,
                properties
            };
        })
        .filter(Boolean);

    return {
        type: 'FeatureCollection',
        features,
        meta: {
            total: features.length,
            returned: features.length,
            clustered: false
        }
    };
}

async function fetchMergedServiceAreaCollection(options) {
    const { bbox, geometryText } = options;

    if (!(await tableExists('service_areas'))) {
        return emptyFeatureCollection();
    }

    const rowsResult = await query(`
        WITH filter_area AS (
            SELECT
                CASE
                    WHEN $5::text IS NULL THEN NULL::geometry
                    ELSE ST_SetSRID(ST_GeomFromGeoJSON($5), 4326)
                END AS geom
        ),
        filtered AS (
            SELECT
                sa.id,
                sa.geom,
                sa.elderly_count,
                sa.coverage_area
            FROM service_areas sa
            CROSS JOIN filter_area fa
            WHERE sa.geom IS NOT NULL
              AND ST_Intersects(sa.geom, ST_MakeEnvelope($1, $2, $3, $4, 4326))
              AND (fa.geom IS NULL OR ST_Intersects(sa.geom, fa.geom))
        ),
        merged AS (
            SELECT
                COUNT(*)::int AS source_count,
                COALESCE(SUM(filtered.elderly_count), 0)::int AS elderly_count,
                COALESCE(SUM(filtered.coverage_area), 0)::double precision AS coverage_area,
                ST_CollectionExtract(
                    ST_MakeValid(ST_UnaryUnion(ST_Collect(filtered.geom))),
                    3
                ) AS geom
            FROM filtered
        )
        SELECT
            source_count,
            elderly_count,
            coverage_area,
            ST_AsGeoJSON(geom) AS geojson
        FROM merged
        WHERE geom IS NOT NULL
    `, [bbox[0], bbox[1], bbox[2], bbox[3], geometryText]);

    if (!rowsResult.rows.length) {
        return emptyFeatureCollection();
    }

    const row = rowsResult.rows[0];
    const geometry = parseGeoJSON(row.geojson);
    if (!geometry) {
        return emptyFeatureCollection();
    }

    const sourceCount = toNumber(row.source_count, 0);
    const feature = {
        type: 'Feature',
        geometry,
        properties: {
            id: 'service-areas-merged',
            name: 'merged-service-areas',
            layerKey: 'serviceAreas',
            merged: true,
            sourceCount,
            elderly_count: toNumber(row.elderly_count, 0),
            coverage_area: toNumber(row.coverage_area, 0)
        }
    };

    return {
        type: 'FeatureCollection',
        features: [feature],
        meta: {
            total: sourceCount,
            returned: 1,
            clustered: false,
            merged: true
        }
    };
}

async function loadPointDetail(layer, id, windowHours) {
    if (layer === 'elderly') {
        const baseResult = await query(`
            SELECT
                e.id,
                e.name,
                e.alarm_level,
                e.status,
                e.phone,
                e.address,
                ST_X(${pointGeometryExpression('e')})::double precision AS lng,
                ST_Y(${pointGeometryExpression('e')})::double precision AS lat,
                ST_AsGeoJSON(${pointGeometryExpression('e')}) AS geojson
            FROM elderly e
            WHERE e.id = $1
              AND ${pointGeometryExpression('e')} IS NOT NULL
            LIMIT 1
        `, [id]);
        if (!baseResult.rows.length) return null;

        const base = baseResult.rows[0];
        const geometryText = base.geojson;
        const recentAlarms = await fetchRecentAlarmsByElderlyId(id, windowHours, 12);
        const nearestCoverage = await fetchNearestCoverageByGeometry(geometryText);

        return {
            layer,
            id: base.id,
            basic: {
                id: base.id,
                name: base.name,
                riskLevel: base.alarm_level,
                status: base.status,
                phone: base.phone,
                address: base.address,
                lng: toNumber(base.lng, null),
                lat: toNumber(base.lat, null)
            },
            recentAlarms,
            coverage: nearestCoverage
        };
    }

    if (layer === 'facility') {
        const baseResult = await query(`
            SELECT
                f.id,
                f.name,
                f.type,
                f.phone,
                f.address,
                ST_X(${pointGeometryExpression('f')})::double precision AS lng,
                ST_Y(${pointGeometryExpression('f')})::double precision AS lat,
                ST_AsGeoJSON(${pointGeometryExpression('f')}) AS geojson
            FROM facilities f
            WHERE f.id = $1
              AND ${pointGeometryExpression('f')} IS NOT NULL
            LIMIT 1
        `, [id]);
        if (!baseResult.rows.length) return null;

        const base = baseResult.rows[0];
        const geometryText = base.geojson;
        const recentAlarms = await fetchRecentAlarmsNearGeometry(geometryText, windowHours, 2000, 12);
        const coverage = await fetchCoverageByFacilityId(id) || await fetchNearestCoverageByGeometry(geometryText);

        return {
            layer,
            id: base.id,
            basic: {
                id: base.id,
                name: base.name,
                type: base.type,
                phone: base.phone,
                address: base.address,
                lng: toNumber(base.lng, null),
                lat: toNumber(base.lat, null)
            },
            recentAlarms,
            coverage
        };
    }

    if (layer === 'community') {
        const baseResult = await query(`
            SELECT
                c.id,
                c.name,
                c.type,
                c.phone,
                c.address,
                ST_X(${pointGeometryExpression('c')})::double precision AS lng,
                ST_Y(${pointGeometryExpression('c')})::double precision AS lat,
                ST_AsGeoJSON(${pointGeometryExpression('c')}) AS geojson
            FROM communities c
            WHERE c.id = $1
              AND ${pointGeometryExpression('c')} IS NOT NULL
            LIMIT 1
        `, [id]);
        if (!baseResult.rows.length) return null;

        const base = baseResult.rows[0];
        const geometryText = base.geojson;
        const recentAlarms = await fetchRecentAlarmsNearGeometry(geometryText, windowHours, 2000, 12);
        const nearestCoverage = await fetchNearestCoverageByGeometry(geometryText);

        return {
            layer,
            id: base.id,
            basic: {
                id: base.id,
                name: base.name,
                type: base.type,
                phone: base.phone,
                address: base.address,
                lng: toNumber(base.lng, null),
                lat: toNumber(base.lat, null)
            },
            recentAlarms,
            coverage: nearestCoverage
        };
    }

    if (layer === 'hospital') {
        const baseResult = await query(`
            SELECT
                h.id,
                h.name,
                h.type,
                h.phone,
                h.address,
                ST_X(${pointGeometryExpression('h')})::double precision AS lng,
                ST_Y(${pointGeometryExpression('h')})::double precision AS lat,
                ST_AsGeoJSON(${pointGeometryExpression('h')}) AS geojson
            FROM hospitals h
            WHERE h.id = $1
              AND ${pointGeometryExpression('h')} IS NOT NULL
            LIMIT 1
        `, [id]);
        if (!baseResult.rows.length) return null;

        const base = baseResult.rows[0];
        const geometryText = base.geojson;
        const recentAlarms = await fetchRecentAlarmsNearGeometry(geometryText, windowHours, 2500, 12);
        const coverage = await fetchCoverageByFacilityId(id) || await fetchNearestCoverageByGeometry(geometryText);

        return {
            layer,
            id: base.id,
            basic: {
                id: base.id,
                name: base.name,
                type: base.type,
                phone: base.phone,
                address: base.address,
                lng: toNumber(base.lng, null),
                lat: toNumber(base.lat, null)
            },
            recentAlarms,
            coverage
        };
    }

    if (layer === 'alarms') {
        const baseResult = await query(`
            SELECT
                a.id,
                a.name,
                a.type,
                a.level,
                a.status,
                a.trigger_time,
                a.address,
                a.elderly_id,
                e.name AS elderly_name,
                ST_X(${pointGeometryExpression('a')})::double precision AS lng,
                ST_Y(${pointGeometryExpression('a')})::double precision AS lat,
                ST_AsGeoJSON(${pointGeometryExpression('a')}) AS geojson
            FROM alarm_records a
            LEFT JOIN elderly e ON e.id = a.elderly_id
            WHERE a.id = $1
              AND ${pointGeometryExpression('a')} IS NOT NULL
            LIMIT 1
        `, [id]);
        if (!baseResult.rows.length) return null;

        const base = baseResult.rows[0];
        const geometryText = base.geojson;
        const recentAlarms = base.elderly_id
            ? await fetchRecentAlarmsByElderlyId(base.elderly_id, windowHours, 12)
            : await fetchRecentAlarmsNearGeometry(geometryText, windowHours, 2000, 12);
        const nearestCoverage = await fetchNearestCoverageByGeometry(geometryText);

        return {
            layer,
            id: base.id,
            basic: {
                id: base.id,
                name: base.name,
                type: base.type,
                level: base.level,
                status: base.status,
                triggerTime: base.trigger_time,
                elderlyId: base.elderly_id,
                elderlyName: base.elderly_name,
                address: base.address,
                lng: toNumber(base.lng, null),
                lat: toNumber(base.lat, null)
            },
            recentAlarms,
            coverage: nearestCoverage
        };
    }

    return null;
}

async function fetchRecentAlarmsByElderlyId(elderlyId, windowHours, limit) {
    const result = await query(`
        SELECT
            a.id,
            a.type,
            a.level,
            a.status,
            a.trigger_time,
            a.address,
            a.elderly_id,
            e.name AS elderly_name,
            ST_X(${pointGeometryExpression('a')})::double precision AS lng,
            ST_Y(${pointGeometryExpression('a')})::double precision AS lat,
            ST_AsGeoJSON(${pointGeometryExpression('a')}) AS geojson
        FROM alarm_records a
        LEFT JOIN elderly e ON e.id = a.elderly_id
        WHERE a.elderly_id = $1
          AND a.trigger_time >= NOW() - ($2::int * INTERVAL '1 hour')
          AND ${pointGeometryExpression('a')} IS NOT NULL
        ORDER BY a.trigger_time DESC
        LIMIT $3
    `, [elderlyId, windowHours, limit]);
    return result.rows.map(formatAlarmRow);
}

async function fetchRecentAlarmsNearGeometry(geometryText, windowHours, radiusMeters, limit) {
    const result = await query(`
        WITH target AS (
            SELECT ST_SetSRID(ST_GeomFromGeoJSON($1), 4326) AS geom
        ),
        alarm_points AS (
            SELECT
                a.id,
                a.type,
                a.level,
                a.status,
                a.trigger_time,
                a.address,
                a.elderly_id,
                ${pointGeometryExpression('a')} AS geom
            FROM alarm_records a
            WHERE ${pointGeometryExpression('a')} IS NOT NULL
              AND a.trigger_time >= NOW() - ($2::int * INTERVAL '1 hour')
        )
        SELECT
            ap.id,
            ap.type,
            ap.level,
            ap.status,
            ap.trigger_time,
            ap.address,
            ap.elderly_id,
            e.name AS elderly_name,
            ST_X(ap.geom)::double precision AS lng,
            ST_Y(ap.geom)::double precision AS lat,
            ST_AsGeoJSON(ap.geom) AS geojson
        FROM alarm_points ap
        LEFT JOIN elderly e ON e.id = ap.elderly_id
        CROSS JOIN target t
        WHERE ST_DWithin(ap.geom::geography, t.geom::geography, $3::double precision)
        ORDER BY ap.trigger_time DESC
        LIMIT $4
    `, [geometryText, windowHours, radiusMeters, limit]);
    return result.rows.map(formatAlarmRow);
}

async function fetchCoverageByFacilityId(facilityId) {
    const result = await query(`
        SELECT
            fca.facility_id,
            fca.facility_type,
            fca.facility_name,
            fca.service_radius,
            fca.coverage_rate,
            fca.elderly_within_service,
            fca.elderly_outside_service,
            fca.avg_distance_to_elderly,
            fca.analysis_date
        FROM facility_coverage_analysis fca
        WHERE fca.facility_id = $1
        ORDER BY
            CASE WHEN fca.analysis_date = CURRENT_DATE THEN 0 ELSE 1 END,
            fca.analysis_date DESC NULLS LAST,
            fca.id DESC
        LIMIT 1
    `, [facilityId]);
    if (!result.rows.length) return null;
    const row = result.rows[0];
    return {
        facilityId: row.facility_id,
        facilityType: row.facility_type,
        facilityName: row.facility_name,
        serviceRadius: toNumber(row.service_radius, null),
        coverageRate: toNumber(row.coverage_rate, null),
        elderlyWithinService: toNumber(row.elderly_within_service, null),
        elderlyOutsideService: toNumber(row.elderly_outside_service, null),
        avgDistanceToElderly: toNumber(row.avg_distance_to_elderly, null),
        analysisDate: row.analysis_date
    };
}

async function fetchNearestCoverageByGeometry(geometryText) {
    const result = await query(`
        WITH target AS (
            SELECT ST_SetSRID(ST_GeomFromGeoJSON($1), 4326) AS geom
        ),
        coverage_points AS (
            SELECT
                fca.facility_id,
                fca.facility_type,
                fca.facility_name,
                fca.service_radius,
                fca.coverage_rate,
                fca.elderly_within_service,
                fca.elderly_outside_service,
                fca.avg_distance_to_elderly,
                fca.analysis_date,
                CASE
                    WHEN fca.lng IS NOT NULL AND fca.lat IS NOT NULL
                        THEN ST_SetSRID(ST_MakePoint(fca.lng, fca.lat), 4326)
                    ELSE NULL
                END AS geom
            FROM facility_coverage_analysis fca
            WHERE fca.lng IS NOT NULL
              AND fca.lat IS NOT NULL
              AND (
                  fca.analysis_date = CURRENT_DATE
                  OR fca.analysis_date IS NULL
              )
        )
        SELECT
            cp.facility_id,
            cp.facility_type,
            cp.facility_name,
            cp.service_radius,
            cp.coverage_rate,
            cp.elderly_within_service,
            cp.elderly_outside_service,
            cp.avg_distance_to_elderly,
            cp.analysis_date,
            ST_Distance(cp.geom::geography, t.geom::geography)::double precision AS distance_m
        FROM coverage_points cp
        CROSS JOIN target t
        WHERE cp.geom IS NOT NULL
        ORDER BY distance_m ASC
        LIMIT 1
    `, [geometryText]);

    if (!result.rows.length) return null;
    const row = result.rows[0];
    const serviceRadius = toNumber(row.service_radius, null);
    const distanceMeters = toNumber(row.distance_m, null);

    return {
        facilityId: row.facility_id,
        facilityType: row.facility_type,
        facilityName: row.facility_name,
        serviceRadius,
        coverageRate: toNumber(row.coverage_rate, null),
        elderlyWithinService: toNumber(row.elderly_within_service, null),
        elderlyOutsideService: toNumber(row.elderly_outside_service, null),
        avgDistanceToElderly: toNumber(row.avg_distance_to_elderly, null),
        analysisDate: row.analysis_date,
        distanceMeters,
        inServiceRange: Number.isFinite(serviceRadius) && Number.isFinite(distanceMeters)
            ? distanceMeters <= serviceRadius
            : null
    };
}

async function tableHasColumn(tableName, columnName) {
    const result = await query(`
        SELECT EXISTS (
            SELECT 1
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = $1
              AND column_name = $2
        ) AS exists
    `, [tableName, columnName]);
    return Boolean(result.rows[0]?.exists);
}

async function tableExists(tableName) {
    const result = await query(`
        SELECT to_regclass($1) IS NOT NULL AS exists
    `, [`public.${tableName}`]);
    return Boolean(result.rows[0]?.exists);
}

function pointGeometryExpression(alias) {
    return `
        CASE
            WHEN ${alias}.geom IS NOT NULL THEN ${alias}.geom
            WHEN ${alias}.lng IS NOT NULL AND ${alias}.lat IS NOT NULL
                THEN ST_SetSRID(ST_MakePoint(${alias}.lng, ${alias}.lat), 4326)
            ELSE NULL
        END
    `;
}

function parseBboxParam(rawValue) {
    if (Array.isArray(rawValue) && rawValue.length === 4) {
        const bbox = rawValue.map(item => Number(item));
        return isValidBbox(bbox) ? bbox : null;
    }

    if (typeof rawValue !== 'string') return null;
    const parts = rawValue.split(',').map(item => Number(item.trim()));
    if (!isValidBbox(parts)) return null;
    return parts;
}

function isValidBbox(bbox) {
    if (!Array.isArray(bbox) || bbox.length !== 4) return false;
    const [minLng, minLat, maxLng, maxLat] = bbox;
    if (![minLng, minLat, maxLng, maxLat].every(Number.isFinite)) return false;
    if (minLng >= maxLng || minLat >= maxLat) return false;
    if (minLng < -180 || maxLng > 180 || minLat < -90 || maxLat > 90) return false;
    return true;
}

function parseTimeWindowHours(rawValue) {
    if (typeof rawValue === 'string') {
        const normalized = rawValue.trim().toLowerCase();
        if (normalized === '24h') return 24;
        if (normalized === '7d') return 24 * 7;
        if (normalized === '30d') return 24 * 30;
    }
    return clampNumber(rawValue, 24, 1, 24 * 30);
}

function parseLayerList(rawValue, defaults) {
    if (!rawValue) return [...defaults];

    let values = [];
    if (Array.isArray(rawValue)) {
        values = rawValue;
    } else if (typeof rawValue === 'string') {
        const trimmed = rawValue.trim();
        if (trimmed.startsWith('[')) {
            try {
                const parsed = JSON.parse(trimmed);
                values = Array.isArray(parsed) ? parsed : [];
            } catch (_error) {
                values = trimmed.split(',');
            }
        } else {
            values = trimmed.split(',');
        }
    }

    const normalized = values
        .map(item => String(item || '').trim())
        .filter(item => defaults.includes(item));

    return normalized.length ? Array.from(new Set(normalized)) : [...defaults];
}

function computeGridSize(bbox, zoom) {
    const lngSpan = Math.max(bbox[2] - bbox[0], 0.01);
    const latSpan = Math.max(bbox[3] - bbox[1], 0.01);
    const cells = Math.max(18, Math.min(80, 20 + Math.floor(zoom * 2)));
    const gridLng = Math.max(lngSpan / cells, 0.0008);
    const gridLat = Math.max(latSpan / cells, 0.0008);
    return [gridLng, gridLat];
}

function parseGeometryInput(input) {
    if (!input) return null;
    let parsed = input;
    if (typeof input === 'string') {
        try {
            parsed = JSON.parse(input);
        } catch (_error) {
            return null;
        }
    }
    if (!parsed || typeof parsed !== 'object') {
        return null;
    }

    if (parsed.type === 'Feature' && parsed.geometry && typeof parsed.geometry === 'object') {
        return parsed.geometry;
    }

    if (parsed.type === 'FeatureCollection') {
        const firstGeometry = Array.isArray(parsed.features)
            ? parsed.features.find(feature => feature?.geometry)?.geometry
            : null;
        if (!firstGeometry || typeof firstGeometry !== 'object') {
            return null;
        }
        return firstGeometry;
    }

    const geometryTypes = new Set([
        'Point',
        'MultiPoint',
        'LineString',
        'MultiLineString',
        'Polygon',
        'MultiPolygon',
        'GeometryCollection'
    ]);
    if (geometryTypes.has(parsed.type)) {
        return parsed;
    }
    return null;
}

function parseGeoJSON(value) {
    if (!value) return null;
    if (typeof value === 'string') {
        try {
            return JSON.parse(value);
        } catch (_error) {
            return null;
        }
    }
    if (typeof value === 'object') {
        return JSON.parse(JSON.stringify(value));
    }
    return null;
}

function formatAlarmRow(row) {
    return {
        id: row.id,
        type: row.type,
        level: row.level,
        status: row.status,
        trigger_time: row.trigger_time,
        address: row.address,
        elderly_id: row.elderly_id,
        elderly_name: row.elderly_name,
        lng: toNumber(row.lng, null),
        lat: toNumber(row.lat, null),
        geometry: parseGeoJSON(row.geojson)
    };
}

function emptyFeatureCollection() {
    return {
        type: 'FeatureCollection',
        features: [],
        meta: {
            total: 0,
            returned: 0,
            clustered: false
        }
    };
}

function clampNumber(value, defaultValue, min, max) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return defaultValue;
    return Math.min(max, Math.max(min, numeric));
}

function toNumber(value, fallback) {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : fallback;
}

module.exports = router;
