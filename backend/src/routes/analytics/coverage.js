const express = require('express');
const router = express.Router();
const { query } = require('../../config/database');
const { authMiddleware } = require('../../middleware/auth.middleware');

router.use(authMiddleware);

router.get('/coverage-summary', async (req, res) => {
    try {
        const result = await query(`
            SELECT
                facility_type,
                COUNT(*) as facility_count,
                SUM(elderly_within_service) as total_served,
                SUM(elderly_outside_service) as total_unserved,
                ROUND(AVG(coverage_rate)::numeric, 2) as avg_coverage_rate,
                ROUND(AVG(avg_distance_to_elderly)::numeric, 2) as avg_service_distance
            FROM facility_coverage_analysis
            WHERE analysis_date = CURRENT_DATE OR analysis_date IS NULL
            GROUP BY facility_type
        `);
        res.json({ success: true, data: result.rows });
    } catch (error) {
        console.error('Coverage summary error:', error);
        res.status(500).json({ success: false, message: '获取覆盖摘要失败' });
    }
});

router.get('/facility-points', async (req, res) => {
    try {
        const { facilityType } = req.query;
        const result = await query(`
            SELECT
                facility_id,
                facility_type,
                facility_name,
                lng,
                lat,
                service_radius,
                elderly_within_service,
                elderly_outside_service,
                coverage_rate,
                avg_distance_to_elderly
            FROM facility_coverage_analysis
            WHERE (analysis_date = CURRENT_DATE OR analysis_date IS NULL)
              AND lng IS NOT NULL
              AND lat IS NOT NULL
              AND ($1::varchar IS NULL OR facility_type = $1::varchar)
            ORDER BY coverage_rate DESC, elderly_within_service DESC, facility_id ASC
        `, [facilityType || null]);

        if (result.rows.length > 0) {
            return res.json({ success: true, data: result.rows });
        }

        const fallback = await query(`
            SELECT
                h.id AS facility_id,
                h.type AS facility_type,
                h.name AS facility_name,
                COALESCE(h.lng, ST_X(ST_PointOnSurface(h.geom)))::double precision AS lng,
                COALESCE(h.lat, ST_Y(ST_PointOnSurface(h.geom)))::double precision AS lat,
                NULL::integer AS service_radius,
                NULL::integer AS elderly_within_service,
                NULL::integer AS elderly_outside_service,
                NULL::double precision AS coverage_rate,
                NULL::double precision AS avg_distance_to_elderly
            FROM hospitals h
            WHERE ($1::varchar IS NULL OR h.type = $1::varchar)
              AND (
                h.lng IS NOT NULL
                OR h.lat IS NOT NULL
                OR h.geom IS NOT NULL
              )
            ORDER BY h.id ASC
        `, [facilityType || null]);

        return res.json({ success: true, data: fallback.rows });
    } catch (error) {
        console.error('Facility points error:', error);
        res.status(500).json({ success: false, message: '获取设施点数据失败' });
    }
});

router.get('/blind-areas', async (req, res) => {
    try {
        const { priority } = req.query;
        let sql = `
            SELECT sba.*, rp.priority_score, rp.recommended_facility_type,
                   rp.estimated_investment, ST_AsGeoJSON(sba.geom) as geojson
            FROM service_blind_areas sba
            LEFT JOIN resource_priority rp ON sba.id = rp.blind_area_id
        `;
        const params = [];

        if (priority) {
            params.push(priority);
            sql += ` WHERE sba.priority_level = $${params.length}`;
        }

        sql += ' ORDER BY sba.elderly_count DESC, sba.area_size DESC';

        const result = await query(sql, params);
        const features = result.rows.map(row => ({
            type: 'Feature',
            properties: {
                ...row,
                geojson: undefined,
                geom: undefined
            },
            geometry: row.geojson ? JSON.parse(row.geojson) : null
        }));

        res.json({
            type: 'FeatureCollection',
            features
        });
    } catch (error) {
        console.error('Blind areas error:', error);
        res.status(500).json({ success: false, message: '获取盲区列表失败' });
    }
});

router.get('/service-areas', async (req, res) => {
    try {
        const { facilityType, merged = 'true' } = req.query;
        const mergedView = String(merged).toLowerCase() !== 'false';

        let result;
        if (mergedView) {
            result = await query(`
                WITH filtered AS (
                    SELECT sa.geom, sa.coverage_radius
                    FROM service_areas sa
                    WHERE ($1::varchar IS NULL OR sa.facility_type = $1::varchar)
                      AND sa.geom IS NOT NULL
                ),
                unioned AS (
                    SELECT
                        ST_CollectionExtract(
                            ST_MakeValid(ST_UnaryUnion(ST_Collect(geom))),
                            3
                        ) AS geom,
                        COALESCE(MAX(coverage_radius), 0)::int AS coverage_radius
                    FROM filtered
                ),
                valid_elderly AS (
                    SELECT COALESCE(e.geom, ST_SetSRID(ST_MakePoint(e.lng, e.lat), 4326)) AS geom
                    FROM elderly e
                    WHERE e.geom IS NOT NULL OR (e.lng IS NOT NULL AND e.lat IS NOT NULL)
                )
                SELECT
                    NULL::integer AS id,
                    NULL::integer AS facility_id,
                    COALESCE($1::varchar, 'ALL') AS facility_type,
                    '总覆盖面'::varchar AS facility_name,
                    u.coverage_radius,
                    ST_Area(u.geom::geography)::double precision AS coverage_area,
                    COUNT(e.geom)::int AS elderly_count,
                    ST_AsGeoJSON(u.geom) AS geojson
                FROM unioned u
                LEFT JOIN valid_elderly e
                    ON u.geom IS NOT NULL
                   AND NOT ST_IsEmpty(u.geom)
                   AND ST_Covers(u.geom, e.geom)
                WHERE u.geom IS NOT NULL
                  AND NOT ST_IsEmpty(u.geom)
                GROUP BY u.geom, u.coverage_radius
            `, [facilityType || null]);
        } else {
            let sql = `
                SELECT sa.*, ST_AsGeoJSON(sa.geom) as geojson
                FROM service_areas sa
            `;
            const params = [];

            if (facilityType) {
                params.push(facilityType);
                sql += ` WHERE sa.facility_type = $${params.length}`;
            }

            sql += ' ORDER BY sa.elderly_count DESC';
            result = await query(sql, params);
        }

        const features = result.rows.map(row => ({
            type: 'Feature',
            properties: {
                ...row,
                geojson: undefined,
                geom: undefined
            },
            geometry: row.geojson ? JSON.parse(row.geojson) : null
        }));

        res.json({
            type: 'FeatureCollection',
            features
        });
    } catch (error) {
        console.error('Service areas error:', error);
        res.status(500).json({ success: false, message: '获取服务范围失败' });
    }
});

router.get('/equality-analysis', async (req, res) => {
    try {
        const result = await query(`
            SELECT sea.*, ST_AsGeoJSON(b.geom) as boundary_geojson
            FROM service_equality_analysis sea
            LEFT JOIN boundaries b ON sea.boundary_id = b.id
            ORDER BY sea.ranking ASC
        `);

        const features = result.rows.map(row => ({
            type: 'Feature',
            properties: {
                ...row,
                boundary_geojson: undefined,
                geom: undefined
            },
            geometry: row.boundary_geojson ? JSON.parse(row.boundary_geojson) : null
        }));

        res.json({
            type: 'FeatureCollection',
            features
        });
    } catch (error) {
        console.error('Equality analysis error:', error);
        res.status(500).json({ success: false, message: '获取均等化分析失败' });
    }
});

router.get('/resource-priority', async (req, res) => {
    try {
        const { status } = req.query;
        let sql = `
            SELECT rp.*, sba.center_lng, sba.center_lat, sba.elderly_count as blind_area_elderly_count,
                   ST_AsGeoJSON(sba.geom) as blind_area_geojson
            FROM resource_priority rp
            LEFT JOIN service_blind_areas sba ON rp.blind_area_id = sba.id
        `;
        const params = [];

        if (status) {
            params.push(status);
            sql += ` WHERE rp.status = $${params.length}`;
        }

        sql += ' ORDER BY rp.priority_score DESC';

        const result = await query(sql, params);

        res.json({ success: true, data: result.rows });
    } catch (error) {
        console.error('Resource priority error:', error);
        res.status(500).json({ success: false, message: '获取资源优先级失败' });
    }
});

router.post('/analyze-coverage', async (req, res) => {
    try {
        const { facilityType, serviceRadius, method, networkMinutes } = req.body || {};
        const parsedRadius = Number(serviceRadius);
        const radius = Number.isFinite(parsedRadius) && parsedRadius > 0 ? parsedRadius : 3000;
        const coverageMethod = normalizeCoverageMethod(method);
        const parsedNetworkMinutes = Number(networkMinutes);
        const minutes = Number.isFinite(parsedNetworkMinutes) && parsedNetworkMinutes > 0
            ? Math.min(120, parsedNetworkMinutes)
            : 15;

        const insertTask = await query(`
            INSERT INTO analysis_tasks (task_name, task_type, status, parameters, started_at)
            VALUES ('服务覆盖分析', 'coverage', 'running', $1, CURRENT_TIMESTAMP)
            RETURNING id
        `, [JSON.stringify({
            facilityType: facilityType || null,
            serviceRadius: radius,
            method: coverageMethod,
            networkMinutes: minutes
        })]);

        const taskId = insertTask.rows[0].id;

        try {
            if (facilityType) {
                await query('DELETE FROM service_areas WHERE facility_type = $1', [facilityType]);
                await query('DELETE FROM facility_coverage_analysis WHERE analysis_date = CURRENT_DATE AND facility_type = $1', [facilityType]);
            } else {
                await query('DELETE FROM service_areas');
                await query('DELETE FROM facility_coverage_analysis WHERE analysis_date = CURRENT_DATE');
            }

            let analysisResult;

            if (coverageMethod === 'network-isochrone') {
                const networkCoverageGeometry = await fetchHospitalNetworkCoverageGeometry(minutes);
                if (!networkCoverageGeometry) {
                    throw new Error('Network isochrone coverage geometry unavailable');
                }

                analysisResult = await query(`
                    WITH coverage_geom AS (
                        SELECT ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)) AS geom
                    ),
                    coverage_parts AS (
                        SELECT d.geom::geometry(Polygon, 4326) AS geom
                        FROM coverage_geom cg
                        CROSS JOIN LATERAL ST_Dump(
                            ST_CollectionExtract(cg.geom, 3)
                        ) AS d
                        WHERE d.geom IS NOT NULL
                          AND NOT ST_IsEmpty(d.geom)
                    ),
                    normalized_coverage AS (
                        SELECT geom
                        FROM coverage_parts
                        UNION ALL
                        SELECT ST_Buffer(ST_Centroid(cg.geom)::geography, 30)::geometry(Polygon, 4326) AS geom
                        FROM coverage_geom cg
                        WHERE NOT EXISTS (SELECT 1 FROM coverage_parts)
                    ),
                    coverage_union AS (
                        SELECT ST_UnaryUnion(ST_Collect(nc.geom)) AS geom
                        FROM normalized_coverage nc
                    ),
                    valid_elderly AS (
                        SELECT COALESCE(e.geom, ST_SetSRID(ST_MakePoint(e.lng, e.lat), 4326)) AS geom
                        FROM elderly e
                        WHERE e.geom IS NOT NULL OR (e.lng IS NOT NULL AND e.lat IS NOT NULL)
                    ),
                    elderly_stats AS (
                        SELECT
                            COUNT(*)::int AS total_elderly,
                            COUNT(*) FILTER (
                                WHERE cu.geom IS NOT NULL
                                  AND ST_Covers(cu.geom, ve.geom)
                            )::int AS elderly_within_service
                        FROM valid_elderly ve
                        CROSS JOIN coverage_union cu
                    ),
                    service_part_stats AS (
                        SELECT
                            nc.geom,
                            COUNT(ve.geom)::int AS elderly_count
                        FROM normalized_coverage nc
                        LEFT JOIN valid_elderly ve
                            ON ST_Covers(nc.geom, ve.geom)
                        GROUP BY nc.geom
                    ),
                    ins_service AS (
                        INSERT INTO service_areas
                        (facility_id, facility_type, facility_name, geom, coverage_radius, coverage_area, elderly_count)
                        SELECT
                            0,
                            COALESCE($2::varchar, 'network-isochrone'),
                            CONCAT('Network isochrone coverage ', $4::int, ' min'),
                            sps.geom,
                            $3::int,
                            ST_Area(sps.geom::geography)::double precision,
                            sps.elderly_count
                        FROM service_part_stats sps
                        RETURNING facility_id
                    ),
                    ins_coverage AS (
                        INSERT INTO facility_coverage_analysis
                        (facility_id, facility_type, facility_name, lng, lat, service_radius,
                         elderly_within_service, elderly_outside_service, coverage_rate,
                         avg_distance_to_elderly, analysis_date)
                        SELECT
                            0,
                            COALESCE($2::varchar, 'network-isochrone'),
                            CONCAT('Network isochrone coverage ', $4::int, ' min'),
                            NULL,
                            NULL,
                            $3::int,
                            es.elderly_within_service,
                            GREATEST(es.total_elderly - es.elderly_within_service, 0)::int,
                            CASE
                                WHEN es.total_elderly > 0
                                    THEN ROUND((es.elderly_within_service::numeric * 100.0 / es.total_elderly), 2)::double precision
                                ELSE 0
                            END,
                            0,
                            CURRENT_DATE
                        FROM elderly_stats es
                        RETURNING
                            facility_id,
                            facility_type,
                            facility_name,
                            service_radius,
                            elderly_within_service,
                            elderly_outside_service,
                            coverage_rate,
                            avg_distance_to_elderly
                    )
                    SELECT *
                    FROM ins_coverage
                `, [JSON.stringify(networkCoverageGeometry), facilityType || null, radius, minutes]);
            } else {
                analysisResult = await query(`
                    WITH valid_hospitals AS (
                        SELECT
                            h.id,
                            h.name,
                            h.type,
                            COALESCE(h.geom, ST_SetSRID(ST_MakePoint(h.lng, h.lat), 4326)) AS geom
                        FROM hospitals h
                        WHERE ($1::varchar IS NULL OR h.type = $1::varchar)
                          AND (h.geom IS NOT NULL OR (h.lng IS NOT NULL AND h.lat IS NOT NULL))
                    ),
                    valid_elderly AS (
                        SELECT
                            e.id,
                            COALESCE(e.geom, ST_SetSRID(ST_MakePoint(e.lng, e.lat), 4326)) AS geom
                        FROM elderly e
                        WHERE e.geom IS NOT NULL OR (e.lng IS NOT NULL AND e.lat IS NOT NULL)
                    ),
                    elderly_total AS (
                        SELECT COUNT(*)::int AS total_elderly
                        FROM valid_elderly
                    ),
                    region AS (
                        SELECT ST_Union(d.geom) AS geom
                        FROM boundaries b
                        CROSS JOIN LATERAL ST_Dump(
                            ST_CollectionExtract(ST_MakeValid(b.geom), 3)
                        ) AS d
                        WHERE b.geom IS NOT NULL
                    ),
                    service_buffers AS (
                        SELECT
                            vh.id AS facility_id,
                            vh.name AS facility_name,
                            vh.type AS facility_type,
                            vh.geom AS facility_geom,
                            ST_X(vh.geom)::double precision AS lng,
                            ST_Y(vh.geom)::double precision AS lat,
                            ST_Buffer(vh.geom::geography, $2)::geometry AS raw_geom
                        FROM valid_hospitals vh
                    ),
                    clipped_service AS (
                        SELECT
                            sb.*,
                            CASE
                                WHEN r.geom IS NOT NULL THEN ST_Intersection(sb.raw_geom, r.geom)
                                ELSE sb.raw_geom
                            END AS clipped_geom
                        FROM service_buffers sb
                        LEFT JOIN region r ON TRUE
                    ),
                    normalized_service AS (
                        SELECT
                            cs.facility_id,
                            cs.facility_name,
                            cs.facility_type,
                            cs.facility_geom,
                            cs.lng,
                            cs.lat,
                            COALESCE(
                                (
                                    SELECT d.geom
                                    FROM ST_Dump(
                                        ST_CollectionExtract(ST_MakeValid(cs.clipped_geom), 3)
                                    ) AS d
                                    ORDER BY ST_Area(d.geom::geography) DESC
                                    LIMIT 1
                                ),
                                ST_Buffer(cs.facility_geom::geography, LEAST($2::double precision * 0.2, 60))::geometry
                            ) AS service_geom
                        FROM clipped_service cs
                    ),
                    coverage_metrics AS (
                        SELECT
                            ns.facility_id,
                            ns.facility_name,
                            ns.facility_type,
                            ns.lng,
                            ns.lat,
                            ns.service_geom,
                            COALESCE(et.total_elderly, 0)::int AS total_elderly,
                            COUNT(e.id)::int AS elderly_within_service,
                            COALESCE((
                                SELECT AVG(ST_Distance(ns.facility_geom::geography, e2.geom::geography))
                                FROM valid_elderly e2
                            ), 0)::double precision AS avg_distance_to_elderly
                        FROM normalized_service ns
                        CROSS JOIN elderly_total et
                        LEFT JOIN valid_elderly e
                            ON ST_Covers(ns.service_geom, e.geom)
                        GROUP BY
                            ns.facility_id,
                            ns.facility_name,
                            ns.facility_type,
                            ns.lng,
                            ns.lat,
                            ns.service_geom,
                            ns.facility_geom,
                            et.total_elderly
                    ),
                    inserted_service_areas AS (
                        INSERT INTO service_areas
                        (facility_id, facility_type, facility_name, geom, coverage_radius, coverage_area, elderly_count)
                        SELECT
                            cm.facility_id,
                            cm.facility_type,
                            cm.facility_name,
                            ST_SetSRID(cm.service_geom, 4326),
                            $2::int,
                            ST_Area(cm.service_geom::geography)::double precision,
                            cm.elderly_within_service
                        FROM coverage_metrics cm
                        RETURNING facility_id
                    ),
                    inserted_coverage AS (
                        INSERT INTO facility_coverage_analysis
                        (facility_id, facility_type, facility_name, lng, lat, service_radius,
                         elderly_within_service, elderly_outside_service, coverage_rate,
                         avg_distance_to_elderly, analysis_date)
                        SELECT
                            cm.facility_id,
                            cm.facility_type,
                            cm.facility_name,
                            cm.lng,
                            cm.lat,
                            $2::int,
                            cm.elderly_within_service,
                            GREATEST(cm.total_elderly - cm.elderly_within_service, 0)::int,
                            CASE
                                WHEN cm.total_elderly > 0
                                    THEN ROUND((cm.elderly_within_service::numeric * 100.0 / cm.total_elderly), 2)::double precision
                                ELSE 0
                            END,
                            cm.avg_distance_to_elderly,
                            CURRENT_DATE
                        FROM coverage_metrics cm
                        RETURNING
                            facility_id,
                            facility_type,
                            facility_name,
                            service_radius,
                            elderly_within_service,
                            elderly_outside_service,
                            coverage_rate,
                            avg_distance_to_elderly
                    )
                    SELECT *
                    FROM inserted_coverage
                    ORDER BY coverage_rate DESC, elderly_within_service DESC, facility_id ASC
                `, [facilityType || null, radius]);
            }

            const coverageResults = analysisResult.rows.map(row => ({
                facilityId: Number(row.facility_id),
                facilityType: row.facility_type,
                facilityName: row.facility_name,
                serviceRadius: Number(row.service_radius || radius),
                withinService: Number(row.elderly_within_service || 0),
                outsideService: Number(row.elderly_outside_service || 0),
                coverageRate: Number(row.coverage_rate || 0),
                avgDistanceToElderly: Number(row.avg_distance_to_elderly || 0)
            }));

            const summary = coverageResults.reduce((acc, item) => {
                acc.facilityCount += 1;
                acc.withinService += item.withinService;
                acc.outsideService += item.outsideService;
                acc.avgCoverageRate += item.coverageRate;
                return acc;
            }, {
                facilityCount: 0,
                withinService: 0,
                outsideService: 0,
                avgCoverageRate: 0
            });

            if (summary.facilityCount > 0) {
                summary.avgCoverageRate = Number((summary.avgCoverageRate / summary.facilityCount).toFixed(2));
            }

            await query(`
                UPDATE analysis_tasks
                SET status = 'completed', result_data = $1, completed_at = CURRENT_TIMESTAMP
                WHERE id = $2
            `, [JSON.stringify({
                params: {
                    facilityType: facilityType || null,
                    serviceRadius: radius,
                    method: coverageMethod,
                    networkMinutes: minutes
                },
                summary,
                facilities: coverageResults
            }), taskId]);

            res.json({
                success: true,
                message: '覆盖分析完成',
                taskId,
                params: {
                    facilityType: facilityType || null,
                    serviceRadius: radius,
                    method: coverageMethod,
                    networkMinutes: minutes
                },
                summary,
                results: coverageResults
            });
        } catch (analysisError) {
            await query(`
                UPDATE analysis_tasks
                SET status = 'failed', error_message = $1, completed_at = CURRENT_TIMESTAMP
                WHERE id = $2
            `, [analysisError.message, taskId]);
            throw analysisError;
        }
    } catch (error) {
        console.error('Analyze coverage error:', error);
        res.status(500).json({ success: false, message: '执行覆盖分析失败' });
    }
});

router.post('/analyze-blind-areas', async (req, res) => {
    try {
        const { serviceRadius, minBlindAreaSize, facilityType, method, networkMinutes } = req.body || {};

        const parsedRadius = Number(serviceRadius);
        const parsedMinSize = Number(minBlindAreaSize);
        const parsedNetworkMinutes = Number(networkMinutes);

        const radius = Number.isFinite(parsedRadius) && parsedRadius > 0 ? parsedRadius : 3000;
        const minSize = Number.isFinite(parsedMinSize) && parsedMinSize >= 0 ? parsedMinSize : 20000;
        const blindMethod = normalizeCoverageMethod(method);
        const minutes = Number.isFinite(parsedNetworkMinutes) && parsedNetworkMinutes > 0
            ? Math.min(120, parsedNetworkMinutes)
            : 15;

        const insertTask = await query(`
            INSERT INTO analysis_tasks (task_name, task_type, status, parameters, started_at)
            VALUES ('盲区识别分析', 'blind_area', 'running', $1, CURRENT_TIMESTAMP)
            RETURNING id
        `, [JSON.stringify({
            serviceRadius: radius,
            minBlindAreaSize: minSize,
            facilityType: facilityType || null,
            method: blindMethod,
            networkMinutes: minutes
        })]);

        const taskId = insertTask.rows[0].id;

        try {
            await query('DELETE FROM resource_priority WHERE blind_area_id IS NOT NULL');
            await query('DELETE FROM service_blind_areas');

            let networkCoverageGeometryJson = null;
            if (blindMethod === 'network-isochrone') {
                const networkCoverageGeometry = await fetchHospitalNetworkCoverageGeometry(minutes);
                if (!networkCoverageGeometry) {
                    throw new Error('Network isochrone coverage geometry unavailable');
                }
                networkCoverageGeometryJson = JSON.stringify(networkCoverageGeometry);
            }

            const blindAreasResult = await query(`
                WITH valid_boundaries AS (
                    SELECT
                        b.id AS boundary_id,
                        b.name AS boundary_name,
                        d.geom::geometry(Polygon, 4326) AS geom
                    FROM boundaries b
                    CROSS JOIN LATERAL ST_Dump(
                        ST_CollectionExtract(
                            ST_MakeValid(
                                COALESCE(
                                    b.geom,
                                    CASE
                                        WHEN b.lng IS NOT NULL AND b.lat IS NOT NULL
                                            THEN ST_Buffer(ST_SetSRID(ST_MakePoint(b.lng, b.lat), 4326)::geography, 500)::geometry
                                        ELSE NULL
                                    END
                                )
                            ),
                            3
                        )
                    ) AS d
                    WHERE COALESCE(
                        b.geom,
                        CASE
                            WHEN b.lng IS NOT NULL AND b.lat IS NOT NULL
                                THEN ST_Buffer(ST_SetSRID(ST_MakePoint(b.lng, b.lat), 4326)::geography, 500)::geometry
                            ELSE NULL
                        END
                    ) IS NOT NULL
                ),
                valid_hospitals AS (
                    SELECT
                        h.id,
                        h.name,
                        COALESCE(h.geom, ST_SetSRID(ST_MakePoint(h.lng, h.lat), 4326)) AS geom
                    FROM hospitals h
                    WHERE ($3::varchar IS NULL OR h.type = $3::varchar)
                      AND (h.geom IS NOT NULL OR (h.lng IS NOT NULL AND h.lat IS NOT NULL))
                ),
                coverage_union AS (
                    SELECT
                        CASE
                            WHEN $4::text IS NOT NULL THEN ST_SetSRID(ST_GeomFromGeoJSON($4), 4326)
                            ELSE (
                                SELECT ST_Union(ST_Buffer(vh.geom::geography, $1)::geometry)
                                FROM valid_hospitals vh
                            )
                        END AS geom
                ),
                blind_geom_by_boundary AS (
                    SELECT
                        vb.boundary_id,
                        vb.boundary_name,
                        CASE
                            WHEN cu.geom IS NULL THEN vb.geom
                            ELSE ST_Difference(vb.geom, cu.geom)
                        END AS geom
                    FROM valid_boundaries vb
                    LEFT JOIN coverage_union cu ON TRUE
                ),
                blind_polygons AS (
                    SELECT
                        bg.boundary_id,
                        bg.boundary_name,
                        d.geom::geometry(Polygon, 4326) AS geom
                    FROM blind_geom_by_boundary bg
                    CROSS JOIN LATERAL ST_Dump(
                        ST_CollectionExtract(
                            ST_MakeValid(bg.geom),
                            3
                        )
                    ) AS d
                    WHERE bg.geom IS NOT NULL
                      AND NOT ST_IsEmpty(bg.geom)
                ),
                valid_elderly AS (
                    SELECT
                        e.id,
                        COALESCE(e.geom, ST_SetSRID(ST_MakePoint(e.lng, e.lat), 4326)) AS geom
                    FROM elderly e
                    WHERE e.geom IS NOT NULL OR (e.lng IS NOT NULL AND e.lat IS NOT NULL)
                ),
                blind_with_stats AS (
                    SELECT
                        bp.boundary_id,
                        bp.boundary_name,
                        bp.geom,
                        ST_Area(bp.geom::geography)::double precision AS area_size,
                        ST_X(ST_PointOnSurface(bp.geom))::double precision AS center_lng,
                        ST_Y(ST_PointOnSurface(bp.geom))::double precision AS center_lat,
                        COUNT(e.id)::int AS elderly_count
                    FROM blind_polygons bp
                    LEFT JOIN valid_elderly e
                        ON ST_Covers(bp.geom, e.geom)
                    GROUP BY bp.boundary_id, bp.boundary_name, bp.geom
                ),
                filtered AS (
                    SELECT *
                    FROM blind_with_stats
                    WHERE area_size >= $2
                      AND elderly_count > 0
                )
                SELECT
                    f.boundary_id,
                    f.boundary_name,
                    ST_AsEWKT(f.geom) AS geom_wkt,
                    f.area_size,
                    f.center_lng,
                    f.center_lat,
                    f.elderly_count,
                    nh.id AS nearest_facility_id,
                    nh.name AS nearest_facility_name,
                    ST_Distance(
                        ST_SetSRID(ST_MakePoint(f.center_lng, f.center_lat), 4326)::geography,
                        nh.geom::geography
                    )::double precision AS nearest_distance
                FROM filtered f
                LEFT JOIN LATERAL (
                    SELECT vh.id, vh.name, vh.geom
                    FROM valid_hospitals vh
                    ORDER BY ST_SetSRID(ST_MakePoint(f.center_lng, f.center_lat), 4326) <-> vh.geom
                    LIMIT 1
                ) nh ON TRUE
                ORDER BY f.elderly_count DESC, f.area_size DESC
            `, [radius, minSize, facilityType || null, networkCoverageGeometryJson]);

            const blindAreas = blindAreasResult.rows;
            const totalBlindElderly = blindAreas.reduce((sum, item) => sum + Number(item.elderly_count || 0), 0);

            for (let index = 0; index < blindAreas.length; index += 1) {
                const area = blindAreas[index];
                const areaSize = Number(area.area_size || 0);
                const priorityScore = calculatePriorityScore(area.elderly_count, areaSize);
                const priorityLevel = priorityScore > 0.8 ? '高' : priorityScore > 0.5 ? '中' : '低';

                const insertResult = await query(`
                    INSERT INTO service_blind_areas
                    (name, geom, center_lng, center_lat, area_size, elderly_count,
                     nearest_facility_id, nearest_facility_distance, priority_level)
                    VALUES ($1, ST_GeomFromEWKT($2), $3, $4, $5, $6, $7, $8, $9)
                    RETURNING id
                `, [
                    `盲区_${area.boundary_name || area.boundary_id}_${index + 1}`,
                    area.geom_wkt,
                    area.center_lng,
                    area.center_lat,
                    areaSize,
                    area.elderly_count,
                    area.nearest_facility_id,
                    area.nearest_distance,
                    priorityLevel
                ]);

                const blindAreaId = insertResult.rows[0].id;

                await query(`
                    INSERT INTO resource_priority
                    (blind_area_id, blind_area_name, priority_score, elderly_count,
                     recommended_facility_type, recommended_location_lng, recommended_location_lat)
                    VALUES ($1, $2, $3, $4, $5, $6, $7)
                `, [
                    blindAreaId,
                    `盲区_${blindAreaId}`,
                    priorityScore,
                    area.elderly_count,
                    '诊所',
                    area.center_lng,
                    area.center_lat
                ]);
            }

            await query(`
                UPDATE analysis_tasks
                SET status = 'completed', result_data = $1, completed_at = CURRENT_TIMESTAMP
                WHERE id = $2
            `, [JSON.stringify({
                totalBlindElderly,
                blindAreaCount: blindAreas.length,
                params: {
                    serviceRadius: radius,
                    minBlindAreaSize: minSize,
                    facilityType: facilityType || null,
                    method: blindMethod,
                    networkMinutes: minutes
                }
            }), taskId]);

            res.json({
                success: true,
                message: '盲区分析完成',
                taskId,
                results: {
                    totalBlindElderly,
                    blindAreaCount: blindAreas.length,
                    params: {
                        serviceRadius: radius,
                        minBlindAreaSize: minSize,
                        facilityType: facilityType || null,
                        method: blindMethod,
                        networkMinutes: minutes
                    }
                }
            });
        } catch (analysisError) {
            await query(`
                UPDATE analysis_tasks
                SET status = 'failed', error_message = $1, completed_at = CURRENT_TIMESTAMP
                WHERE id = $2
            `, [analysisError.message, taskId]);
            throw analysisError;
        }
    } catch (error) {
        console.error('Analyze blind areas error:', error);
        res.status(500).json({ success: false, message: '执行盲区分析失败' });
    }
});

router.post('/analyze-equality', async (req, res) => {
    try {
        const { serviceRadius, facilityPer1000Target, staffPer1000Target } = req.body || {};

        const parsedRadius = Number(serviceRadius);
        const parsedFacilityTarget = Number(facilityPer1000Target);
        const parsedStaffTarget = Number(staffPer1000Target);

        const radius = Number.isFinite(parsedRadius) && parsedRadius > 0 ? parsedRadius : 3000;
        const facilityTarget = Number.isFinite(parsedFacilityTarget) && parsedFacilityTarget > 0
            ? parsedFacilityTarget
            : 5;
        const staffTarget = Number.isFinite(parsedStaffTarget) && parsedStaffTarget > 0
            ? parsedStaffTarget
            : 25;
        const distanceRelaxFactor = 1.5;

        const insertTask = await query(`
            INSERT INTO analysis_tasks (task_name, task_type, status, parameters, started_at)
            VALUES ('均等化分析', 'equality', 'running', $1, CURRENT_TIMESTAMP)
            RETURNING id
        `, [JSON.stringify({
            serviceRadius: radius,
            facilityPer1000Target: facilityTarget,
            staffPer1000Target: staffTarget
        })]);

        const taskId = insertTask.rows[0].id;

        try {
            await query('DELETE FROM service_equality_analysis');

            const analysisResult = await query(`
                WITH valid_boundaries AS (
                    SELECT
                        b.id,
                        b.name,
                        CASE
                            WHEN b.geom IS NOT NULL THEN
                                COALESCE(
                                    (
                                        SELECT ST_Union(d.geom)
                                        FROM ST_Dump(
                                            ST_CollectionExtract(ST_MakeValid(b.geom), 3)
                                        ) AS d
                                    ),
                                    NULL
                                )
                            WHEN b.lng IS NOT NULL AND b.lat IS NOT NULL THEN
                                ST_Buffer(
                                    ST_SetSRID(ST_MakePoint(b.lng, b.lat), 4326)::geography,
                                    500
                                )::geometry
                            ELSE NULL
                        END AS geom
                    FROM boundaries b
                ),
                valid_elderly AS (
                    SELECT
                        e.id,
                        COALESCE(e.geom, ST_SetSRID(ST_MakePoint(e.lng, e.lat), 4326)) AS geom
                    FROM elderly e
                    WHERE e.geom IS NOT NULL OR (e.lng IS NOT NULL AND e.lat IS NOT NULL)
                ),
                valid_hospitals AS (
                    SELECT
                        h.id,
                        COALESCE(h.geom, ST_SetSRID(ST_MakePoint(h.lng, h.lat), 4326)) AS geom
                    FROM hospitals h
                    WHERE h.geom IS NOT NULL OR (h.lng IS NOT NULL AND h.lat IS NOT NULL)
                ),
                valid_staff AS (
                    SELECT
                        s.id,
                        COALESCE(s.geom, ST_SetSRID(ST_MakePoint(s.lng, s.lat), 4326)) AS geom
                    FROM staff s
                    WHERE s.geom IS NOT NULL OR (s.lng IS NOT NULL AND s.lat IS NOT NULL)
                ),
                elderly_with_boundary AS (
                    SELECT
                        vb.id AS boundary_id,
                        vb.name AS boundary_name,
                        e.id AS elderly_id,
                        e.geom AS elderly_geom
                    FROM valid_boundaries vb
                    LEFT JOIN valid_elderly e
                        ON vb.geom IS NOT NULL
                       AND ST_Covers(vb.geom, e.geom)
                ),
                elderly_distance AS (
                    SELECT
                        eb.boundary_id,
                        eb.boundary_name,
                        eb.elderly_id,
                        nearest.nearest_distance
                    FROM elderly_with_boundary eb
                    LEFT JOIN LATERAL (
                        SELECT ST_Distance(eb.elderly_geom::geography, h.geom::geography) AS nearest_distance
                        FROM valid_hospitals h
                        WHERE eb.elderly_geom IS NOT NULL
                        ORDER BY eb.elderly_geom <-> h.geom
                        LIMIT 1
                    ) nearest ON eb.elderly_id IS NOT NULL
                ),
                elderly_stats AS (
                    SELECT
                        boundary_id,
                        boundary_name,
                        COUNT(elderly_id)::int AS total_elderly,
                        COUNT(*) FILTER (WHERE elderly_id IS NOT NULL AND nearest_distance <= $1)::int
                            AS elderly_with_facility_access,
                        AVG(nearest_distance) FILTER (WHERE elderly_id IS NOT NULL AND nearest_distance IS NOT NULL)
                            ::double precision AS avg_service_distance
                    FROM elderly_distance
                    GROUP BY boundary_id, boundary_name
                ),
                facility_stats AS (
                    SELECT
                        vb.id AS boundary_id,
                        COUNT(h.id)::int AS facility_count
                    FROM valid_boundaries vb
                    LEFT JOIN valid_hospitals h
                        ON vb.geom IS NOT NULL
                       AND ST_Covers(vb.geom, h.geom)
                    GROUP BY vb.id
                ),
                staff_stats AS (
                    SELECT
                        vb.id AS boundary_id,
                        COUNT(s.id)::int AS staff_count
                    FROM valid_boundaries vb
                    LEFT JOIN valid_staff s
                        ON vb.geom IS NOT NULL
                       AND ST_Covers(vb.geom, s.geom)
                    GROUP BY vb.id
                ),
                merged AS (
                    SELECT
                        vb.id AS boundary_id,
                        vb.name AS boundary_name,
                        COALESCE(es.total_elderly, 0)::int AS total_elderly,
                        COALESCE(es.elderly_with_facility_access, 0)::int AS elderly_with_facility_access,
                        GREATEST(
                            COALESCE(es.total_elderly, 0) - COALESCE(es.elderly_with_facility_access, 0),
                            0
                        )::int AS elderly_without_facility_access,
                        COALESCE(fs.facility_count, 0)::int AS facility_count,
                        COALESCE(ss.staff_count, 0)::int AS staff_count,
                        COALESCE(es.avg_service_distance, 0)::double precision AS avg_service_distance
                    FROM valid_boundaries vb
                    LEFT JOIN elderly_stats es ON es.boundary_id = vb.id
                    LEFT JOIN facility_stats fs ON fs.boundary_id = vb.id
                    LEFT JOIN staff_stats ss ON ss.boundary_id = vb.id
                ),
                scored AS (
                    SELECT
                        m.*,
                        CASE
                            WHEN m.total_elderly > 0
                                THEN LEAST(GREATEST(m.elderly_with_facility_access::double precision / m.total_elderly, 0), 1)
                            ELSE 0
                        END AS coverage_rate,
                        CASE
                            WHEN m.total_elderly > 0
                                THEN LEAST((m.facility_count::double precision * 1000 / m.total_elderly) / $2, 1)
                            ELSE 0
                        END AS facility_support_score,
                        CASE
                            WHEN m.total_elderly > 0
                                THEN LEAST((m.staff_count::double precision * 1000 / m.total_elderly) / $3, 1)
                            ELSE 0
                        END AS staff_support_score,
                        CASE
                            WHEN m.total_elderly > 0
                                THEN GREATEST(0, 1 - (m.avg_service_distance / ($1 * $4)))
                            ELSE 0
                        END AS distance_score
                    FROM merged m
                ),
                ranked AS (
                    SELECT
                        s.*,
                        ROUND(
                            (
                                0.60 * s.coverage_rate +
                                0.15 * s.facility_support_score +
                                0.15 * s.staff_support_score +
                                0.10 * s.distance_score
                            )::numeric,
                            4
                        )::double precision AS service_equality_index,
                        ROW_NUMBER() OVER (
                            ORDER BY
                                (
                                    0.60 * s.coverage_rate +
                                    0.15 * s.facility_support_score +
                                    0.15 * s.staff_support_score +
                                    0.10 * s.distance_score
                                ) DESC,
                                s.total_elderly DESC,
                                s.boundary_id ASC
                        ) AS ranking
                    FROM scored s
                ),
                inserted AS (
                    INSERT INTO service_equality_analysis
                    (boundary_id, boundary_name, total_elderly, elderly_with_facility_access,
                     elderly_without_facility_access, facility_count, staff_count,
                     avg_service_distance, service_equality_index, ranking)
                    SELECT
                        boundary_id,
                        boundary_name,
                        total_elderly,
                        elderly_with_facility_access,
                        elderly_without_facility_access,
                        facility_count,
                        staff_count,
                        avg_service_distance,
                        service_equality_index,
                        ranking
                    FROM ranked
                    RETURNING
                        boundary_id,
                        boundary_name,
                        total_elderly,
                        elderly_with_facility_access,
                        elderly_without_facility_access,
                        facility_count,
                        staff_count,
                        avg_service_distance,
                        service_equality_index,
                        ranking
                )
                SELECT *
                FROM inserted
                ORDER BY ranking ASC
            `, [radius, facilityTarget, staffTarget, distanceRelaxFactor]);

            const equalityResults = analysisResult.rows.map(row => ({
                boundaryId: row.boundary_id,
                boundaryName: row.boundary_name,
                totalElderly: Number(row.total_elderly || 0),
                elderlyWithFacilityAccess: Number(row.elderly_with_facility_access || 0),
                elderlyWithoutFacilityAccess: Number(row.elderly_without_facility_access || 0),
                facilityCount: Number(row.facility_count || 0),
                staffCount: Number(row.staff_count || 0),
                avgServiceDistance: Number(row.avg_service_distance || 0),
                equalityIndex: Number(row.service_equality_index || 0),
                ranking: Number(row.ranking || 0)
            }));

            await query(`
                UPDATE analysis_tasks
                SET status = 'completed', result_data = $1, completed_at = CURRENT_TIMESTAMP
                WHERE id = $2
            `, [JSON.stringify({
                totalBoundaries: equalityResults.length,
                params: {
                    serviceRadius: radius,
                    facilityPer1000Target: facilityTarget,
                    staffPer1000Target: staffTarget
                },
                ranking: equalityResults
            }), taskId]);

            res.json({
                success: true,
                message: '均等化分析完成',
                taskId,
                results: equalityResults,
                params: {
                    serviceRadius: radius,
                    facilityPer1000Target: facilityTarget,
                    staffPer1000Target: staffTarget
                }
            });
        } catch (analysisError) {
            await query(`
                UPDATE analysis_tasks
                SET status = 'failed', error_message = $1, completed_at = CURRENT_TIMESTAMP
                WHERE id = $2
            `, [analysisError.message, taskId]);
            throw analysisError;
        }
    } catch (error) {
        console.error('Analyze equality error:', error);
        res.status(500).json({ success: false, message: '执行均等化分析失败' });
    }
});

router.get('/task/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const result = await query(
            'SELECT * FROM analysis_tasks WHERE id = $1',
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ success: false, message: '任务不存在' });
        }

        res.json({ success: true, data: result.rows[0] });
    } catch (error) {
        console.error('Get task error:', error);
        res.status(500).json({ success: false, message: '获取任务状态失败' });
    }
});

router.get('/statistics', async (req, res) => {
    try {
        const [coverageSummary, blindAreasCount, priorityList, equalityRanking] = await Promise.all([
            query(`
                SELECT
                    COALESCE(facility_type, '总计') as facility_type,
                    COUNT(*) as facility_count,
                    SUM(elderly_within_service) as total_served,
                    SUM(elderly_outside_service) as total_unserved,
                    ROUND(AVG(coverage_rate)::numeric, 2) as avg_coverage_rate
                FROM facility_coverage_analysis
                GROUP BY ROLLUP(facility_type)
            `),
            query('SELECT COUNT(*) as total_blind_areas, SUM(elderly_count) as total_blind_elderly FROM service_blind_areas'),
            query(`
                SELECT priority_level, COUNT(*) as count
                FROM service_blind_areas
                GROUP BY priority_level
            `),
            query(`
                SELECT COUNT(*) as total_boundaries,
                       ROUND(AVG(service_equality_index)::numeric, 2) as avg_equality_index
                FROM service_equality_analysis
            `)
        ]);

        res.json({
            success: true,
            data: {
                coverageSummary: coverageSummary.rows,
                blindAreasStatistics: {
                    totalBlindAreas: parseInt(blindAreasCount.rows[0].total_blind_areas),
                    totalBlindElderly: parseInt(blindAreasCount.rows[0].total_blind_elderly),
                    priorityDistribution: priorityList.rows
                },
                equalityStatistics: equalityRanking.rows[0]
            }
        });
    } catch (error) {
        console.error('Statistics error:', error);
        res.status(500).json({ success: false, message: '获取统计数据失败' });
    }
});

function normalizeCoverageMethod(methodValue) {
    if (typeof methodValue !== 'string') {
        return 'euclidean';
    }

    const normalized = methodValue.trim().toLowerCase();
    if (normalized === 'network' || normalized === 'network-isochrone' || normalized === 'isochrone-network') {
        return 'network-isochrone';
    }

    return 'euclidean';
}

async function fetchHospitalNetworkCoverageGeometry(minutes) {
    const serverPort = Number(process.env.PORT) || 3000;
    const queryString = new URLSearchParams({
        target: 'hospital',
        hospitalMinutes: String(minutes)
    }).toString();
    const requestUrl = `http://127.0.0.1:${serverPort}/api/map/isochrone-coverage?${queryString}`;

    const response = await fetch(requestUrl, { method: 'GET' });
    if (!response.ok) {
        throw new Error(`Map isochrone coverage request failed: ${response.status}`);
    }

    const payload = await response.json();
    const features = Array.isArray(payload?.features) ? payload.features : [];
    const targetFeature = features.find(feature =>
        feature?.geometry &&
        feature?.properties?.analysisType === 'hospital_coverage'
    );

    return targetFeature?.geometry || null;
}

function calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c * 1000;
}

function calculatePriorityScore(elderlyCount, areaSize) {
    const elderlyWeight = 0.6;
    const areaWeight = 0.4;

    const normalizedElderly = Math.min(elderlyCount / 50, 1);
    const normalizedArea = Math.min(areaSize / 5000000, 1);

    return elderlyWeight * normalizedElderly + areaWeight * normalizedArea;
}

module.exports = router;
