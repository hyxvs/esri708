const express = require('express');
const router = express.Router();
const { query } = require('../../config/database');
const { authMiddleware, optionalAuth } = require('../../middleware/auth.middleware');

router.use(optionalAuth);

const ISOCHRONE_DEFAULT_BREAKS = [5, 10, 15];
const ISOCHRONE_COLOR_SCALE = [
    'rgba(255, 0, 0, 0.60)',
    'rgba(255, 165, 0, 0.40)',
    'rgba(0, 0, 255, 0.22)',
    'rgba(76, 175, 80, 0.20)'
];

const coverageCache = {
    roadGraphs: {},
    results: {},
    timestamp: null
};

function getCacheKey(target, hospitalMinutes, parkMinutes) {
    return `${target}_${hospitalMinutes}_${parkMinutes}`;
}

function invalidateCache() {
    coverageCache.roadGraphs = {};
    coverageCache.results = {};
    coverageCache.timestamp = null;
}

setInterval(invalidateCache, 30 * 60 * 1000);

router.get('/boundaries', async (req, res, next) => {
    try {
        const result = await query(
            'SELECT id, name, type, lng, lat, address, phone, ST_AsGeoJSON(geom) as geojson FROM boundaries'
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

router.get('/communities', async (req, res, next) => {
    try {
        const result = await query(
            'SELECT *, ST_AsGeoJSON(geom) as geojson FROM communities'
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

router.get('/roads', async (req, res, next) => {
    try {
        const result = await query(
            'SELECT *, ST_AsGeoJSON(geom) as geojson FROM roads'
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

router.get('/hospitals', async (req, res, next) => {
    try {
        const result = await query(
            'SELECT *, ST_AsGeoJSON(geom) as geojson FROM hospitals'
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

router.get('/parks', async (req, res, next) => {
    try {
        const result = await query(
            'SELECT *, ST_AsGeoJSON(geom) as geojson FROM parks'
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

router.get('/all-layers', async (req, res, next) => {
    try {
        const [boundaries, communities, roads, hospitals, parks] = await Promise.all([
            query('SELECT *, ST_AsGeoJSON(geom) as geojson FROM boundaries'),
            query('SELECT *, ST_AsGeoJSON(geom) as geojson FROM communities'),
            query('SELECT *, ST_AsGeoJSON(geom) as geojson FROM roads'),
            query('SELECT *, ST_AsGeoJSON(geom) as geojson FROM hospitals'),
            query('SELECT *, ST_AsGeoJSON(geom) as geojson FROM parks')
        ]);

        res.json({
            boundaries: {
                type: 'FeatureCollection',
                features: boundaries.rows.map(row => ({
                    type: 'Feature',
                    properties: { ...row, geojson: undefined, geom: undefined },
                    geometry: row.geojson ? JSON.parse(row.geojson) : null
                }))
            },
            communities: {
                type: 'FeatureCollection',
                features: communities.rows.map(row => ({
                    type: 'Feature',
                    properties: { ...row, geojson: undefined, geom: undefined },
                    geometry: row.geojson ? JSON.parse(row.geojson) : null
                }))
            },
            roads: {
                type: 'FeatureCollection',
                features: roads.rows.map(row => ({
                    type: 'Feature',
                    properties: { ...row, geojson: undefined, geom: undefined },
                    geometry: row.geojson ? JSON.parse(row.geojson) : null
                }))
            },
            hospitals: {
                type: 'FeatureCollection',
                features: hospitals.rows.map(row => ({
                    type: 'Feature',
                    properties: { ...row, geojson: undefined, geom: undefined },
                    geometry: row.geojson ? JSON.parse(row.geojson) : null
                }))
            },
            parks: {
                type: 'FeatureCollection',
                features: parks.rows.map(row => ({
                    type: 'Feature',
                    properties: { ...row, geojson: undefined, geom: undefined },
                    geometry: row.geojson ? JSON.parse(row.geojson) : null
                }))
            }
        });
    } catch (err) {
        next(err);
    }
});

router.get('/buffer', async (req, res, next) => {
    try {
        const { lng, lat, radius, layer } = req.query;

        const layerTableMap = {
            'communities': 'communities',
            'hospitals': 'hospitals',
            'parks': 'parks',
            'facilities': 'facilities',
            'elderly': 'elderly'
        };

        const tableName = layerTableMap[layer] || 'facilities';

        const result = await query(
            `SELECT *, ST_AsGeoJSON(geom) as geojson,
                    ST_Distance(geom::geography, ST_MakePoint($1, $2)::geography) as distance
             FROM ${tableName}
             WHERE ST_DWithin(geom::geography, ST_MakePoint($1, $2)::geography, $3)
             ORDER BY distance`,
            [lng, lat, radius]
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

// 等时圈计算 - 使用Dijkstra算法
router.get('/isochrone', async (req, res, next) => {
    try {
        const { lng, lat, mode = 'walking' } = req.query;
        const startPoint = [parseFloat(lng), parseFloat(lat)];

        if (!Number.isFinite(startPoint[0]) || !Number.isFinite(startPoint[1])) {
            return res.status(400).json({ error: 'Invalid lng/lat parameters' });
        }

        const minuteBreaks = parseIsochroneBreaks(req.query.breaks);
        const maxMinutes = minuteBreaks[minuteBreaks.length - 1];
        const colorMap = buildIsochroneColorMap(minuteBreaks);

        const enhancedRoadsResult = await query(`
            SELECT
                id,
                avg_slope,
                ST_AsGeoJSON(geom) AS geojson,
                COALESCE(NULLIF(to_jsonb(r)->>'elderly_walking_speed', '')::double precision, NULL) AS elderly_walking_speed,
                COALESCE(NULLIF(to_jsonb(r)->>'speed_limit', '')::double precision, NULL) AS speed_limit
            FROM roads r
            WHERE geom IS NOT NULL
        `);

        const graph = buildRoadGraph(enhancedRoadsResult.rows, mode);
        if (graph.nodes.length === 0 || graph.edges.length === 0) {
            const fallbackFeatures = minuteBreaks.map(minutes => ({
                type: 'Feature',
                geometry: generateFallbackCircle(
                    startPoint,
                    Math.max(80, getModeSpeedKmh(mode) * 1000 * (minutes / 60) * 0.35)
                ),
                properties: {
                    minutes,
                    mode,
                    color: colorMap[minutes]
                }
            }));

            return res.json({
                type: 'FeatureCollection',
                features: fallbackFeatures
            });
        }

        const nearestNode = findNearestGraphNode(startPoint, graph.nodes);
        const accessSpeedMetersPerMinute = (getModeSpeedKmh(mode) * 1000) / 60;
        const accessMinutes = nearestNode.distanceMeters / accessSpeedMetersPerMinute;
        const distances = runIsoDijkstra(graph, nearestNode.nodeId, maxMinutes, accessMinutes);

        const enhancedFeatures = [];
        for (const minutes of minuteBreaks) {
            const segments = collectReachableRoadSegments(graph, distances, minutes);
            const geometry = await buildIsochroneGeometry(startPoint, segments, mode, minutes);
            if (!geometry) {
                continue;
            }

            enhancedFeatures.push({
                type: 'Feature',
                geometry,
                properties: {
                    minutes,
                    mode,
                    color: colorMap[minutes]
                }
            });
        }

        if (enhancedFeatures.length > 0) {
            return res.json({
                type: 'FeatureCollection',
                features: enhancedFeatures
            });
        }

        // 1. 获取所有道路数据
        return res.json({
            type: 'FeatureCollection',
            features: minuteBreaks.map(minutes => ({
                type: 'Feature',
                geometry: generateFallbackCircle(
                    startPoint,
                    Math.max(80, getModeSpeedKmh(mode) * 1000 * (minutes / 60) * 0.35)
                ),
                properties: {
                    minutes,
                    mode,
                    color: colorMap[minutes]
                }
            }))
        });

        const roadsResult = await query(
            'SELECT id, name, road_type, elderly_walking_speed, length, avg_slope, ST_AsGeoJSON(geom) as geojson FROM roads'
        );

        // 2. 构建道路网络
        const roads = roadsResult.rows.map(row => ({
            id: row.id,
            name: row.name,
            roadType: row.road_type,
            elderlyWalkingSpeed: row.elderly_walking_speed,
            length: row.length,
            avgSlope: row.avg_slope,
            geometry: JSON.parse(row.geojson)
        }));

        // 3. 计算从起点到所有道路的距离和时间
        const timePoints = { 5: [], 10: [], 15: [] };

        for (const road of roads) {
            // 计算道路与起点的最近距离
            const closestPoint = findClosestPointOnLine(startPoint, road.geometry.coordinates);
            const distance = calculateDistance(startPoint, closestPoint);
            
            // 只支持步行模式
            const speed = road.elderlyWalkingSpeed || 3.5; // km/h

            // 考虑坡度影响（坡度每增加1%，速度降低5%）
            const slopeFactor = Math.max(0.5, 1 - (road.avgSlope * 0.05));
            const adjustedSpeed = speed * slopeFactor;

            // 计算时间（分钟）
            const time = (distance / 1000) / (adjustedSpeed / 60);

            // 分别添加到不同时间的点集
            if (time <= 15) {
                timePoints[15].push(closestPoint);
                if (time <= 10) {
                    timePoints[10].push(closestPoint);
                    if (time <= 5) {
                        timePoints[5].push(closestPoint);
                    }
                }
            }
        }

        // 4. 生成等时圈多边形
        const isochrones = [];
        const colors = {
            5: 'rgba(255, 0, 0, 0.6)',    // 红色
            10: 'rgba(255, 165, 0, 0.4)',  // 橙色
            15: 'rgba(0, 0, 255, 0.2)'     // 蓝色
        };

        for (const [minutes, points] of Object.entries(timePoints)) {
            const polygon = generateIsochronePolygon(points, startPoint);
            isochrones.push({
                type: 'Feature',
                geometry: polygon,
                properties: {
                    minutes: parseInt(minutes),
                    mode: mode,
                    color: colors[minutes]
                }
            });
        }

        res.json({
            type: 'FeatureCollection',
            features: isochrones
        });
    } catch (err) {
        next(err);
    }
});

const handleIsochroneCoverage = async (req, res, next) => {
    try {
        const target = parseCoverageTarget(req.query.target);
        if (!target) {
            return res.status(400).json({
                error: 'Invalid target parameter, expected one of: hospital, park, all'
            });
        }

        const needHospital = target === 'all' || target === 'hospital';
        const needPark = target === 'all' || target === 'park';
        const hospitalMinutes = parsePositiveMinutes(req.query.hospitalMinutes, 15);
        const parkMinutes = parsePositiveMinutes(req.query.parkMinutes, 15);

        const cacheKey = getCacheKey(target, hospitalMinutes, parkMinutes);
        if (coverageCache.results[cacheKey]) {
            return res.json(coverageCache.results[cacheKey]);
        }

        const [roadsResult, hospitalsResult, parksResult] = await Promise.all([
            query(`
                SELECT
                    id,
                    avg_slope,
                    ST_AsGeoJSON(COALESCE(geom, ST_SetSRID(ST_MakePoint(lng, lat), 4326))) AS geojson,
                    COALESCE(NULLIF(to_jsonb(r)->>'elderly_walking_speed', '')::double precision, NULL) AS elderly_walking_speed,
                    COALESCE(NULLIF(to_jsonb(r)->>'speed_limit', '')::double precision, NULL) AS speed_limit
                FROM roads r
                WHERE geom IS NOT NULL OR (lng IS NOT NULL AND lat IS NOT NULL)
            `),
            needHospital ? query(`
                SELECT id, name, ST_AsGeoJSON(ST_PointOnSurface(COALESCE(geom, ST_SetSRID(ST_MakePoint(lng, lat), 4326)))) AS center_geojson
                FROM hospitals
                WHERE geom IS NOT NULL OR (lng IS NOT NULL AND lat IS NOT NULL)
            `) : Promise.resolve({ rows: [] }),
            needPark ? query(`
                SELECT id, name, ST_AsGeoJSON(ST_PointOnSurface(COALESCE(geom, ST_SetSRID(ST_MakePoint(lng, lat), 4326)))) AS center_geojson
                FROM parks
                WHERE geom IS NOT NULL OR (lng IS NOT NULL AND lat IS NOT NULL)
            `) : Promise.resolve({ rows: [] })
        ]);

        const hospitalCenters = needHospital ? parseCenterRows(hospitalsResult.rows) : [];
        const parkCenters = needPark ? parseCenterRows(parksResult.rows) : [];

        let walkingGraph = coverageCache.roadGraphs['walking'];
        let elderlyWalkingGraph = coverageCache.roadGraphs['elderly-walking'];

        if (!walkingGraph && needHospital) {
            walkingGraph = buildRoadGraph(roadsResult.rows, 'walking');
            coverageCache.roadGraphs['walking'] = walkingGraph;
        }
        if (!elderlyWalkingGraph && needPark) {
            elderlyWalkingGraph = buildRoadGraph(roadsResult.rows, 'elderly-walking');
            coverageCache.roadGraphs['elderly-walking'] = elderlyWalkingGraph;
        }

        const [hospitalIsochrones, parkIsochrones] = await Promise.all([
            needHospital ? buildCoverageIsochronesForCenters({
                centers: hospitalCenters,
                graph: walkingGraph,
                minutes: hospitalMinutes,
                mode: 'walking'
            }) : Promise.resolve([]),
            needPark ? buildCoverageIsochronesForCenters({
                centers: parkCenters,
                graph: elderlyWalkingGraph,
                minutes: parkMinutes,
                mode: 'elderly-walking'
            }) : Promise.resolve([])
        ]);

        const hospitalUnionGeometry = needHospital
            ? await mergeIsochroneGeometries(hospitalIsochrones.map(item => item.geometry))
            : null;
        const parkUnionGeometry = needPark
            ? await mergeIsochroneGeometries(parkIsochrones.map(item => item.geometry))
            : null;
        const combinedCoverageGeometry = await mergeIsochroneGeometries(
            [hospitalUnionGeometry, parkUnionGeometry].filter(Boolean)
        );

        const features = [];

        if (hospitalUnionGeometry) {
            features.push({
                type: 'Feature',
                geometry: hospitalUnionGeometry,
                properties: {
                    analysisType: 'hospital_coverage',
                    label: '医院15分钟步行覆盖区',
                    minutes: hospitalMinutes,
                    mode: 'walking',
                    centerCount: hospitalCenters.length
                }
            });
        }

        if (parkUnionGeometry) {
            features.push({
                type: 'Feature',
                geometry: parkUnionGeometry,
                properties: {
                    analysisType: 'park_coverage',
                    label: '公园15分钟老年步行覆盖区',
                    minutes: parkMinutes,
                    mode: 'elderly-walking',
                    centerCount: parkCenters.length
                }
            });
        }

        const result = {
            type: 'FeatureCollection',
            features,
            meta: {
                target,
                hospitalMinutes,
                parkMinutes,
                hospitalCenterCount: hospitalCenters.length,
                parkCenterCount: parkCenters.length,
                hospitalIsochroneCount: hospitalIsochrones.length,
                parkIsochroneCount: parkIsochrones.length,
                hasCoverage: Boolean(combinedCoverageGeometry)
            }
        };

        coverageCache.results[cacheKey] = result;
        res.json(result);
    } catch (err) {
        next(err);
    }
};

router.get('/isochrone-coverage', handleIsochroneCoverage);
router.get('/isochroneCoverage', handleIsochroneCoverage);
router.get('/isochrone/coverage', handleIsochroneCoverage);

// 空间查询API - 根据绘制的图形查询数据
router.post('/spatial-query', async (req, res, next) => {
    try {
        const { geometry, layers } = req.body;
        
        console.log('Received spatial query request:', {
            geometry: geometry,
            layers: layers
        });
        
        if (!geometry || !layers || !Array.isArray(layers)) {
            return res.status(400).json({ error: 'Invalid request parameters' });
        }
        
        // 定义图层与表名的映射
        const layerTableMap = {
            'elderly': 'elderly',
            'facility': 'facilities',
            'emergency': 'emergencies',
            'community': 'communities',
            'hospital': 'hospitals',
            'alarm': 'alarm_records',
            'boundary': 'boundaries'
        };

        const results = [];

        // 对每个图层执行空间查询
        for (const layer of layers) {
            const tableName = layerTableMap[layer];
            if (!tableName) continue;

            console.log(`Processing layer: ${layer} (table: ${tableName})`);

            // 使用 COALESCE 处理 geom 为 NULL 但有 lng/lat 的行，与 spatial-data 接口保持一致
            const querySql = `
                SELECT *,
                       ST_AsGeoJSON(t.point_geom) as geojson,
                       ST_Distance(t.point_geom::geography, ST_Centroid(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326))::geography) as distance
                FROM (
                    SELECT *, COALESCE(geom, ST_SetSRID(ST_MakePoint(lng, lat), 4326)) AS point_geom
                    FROM ${tableName}
                    WHERE geom IS NOT NULL OR (lng IS NOT NULL AND lat IS NOT NULL)
                ) t
                WHERE ST_Intersects(t.point_geom, ST_SetSRID(ST_GeomFromGeoJSON($1), 4326))
                ORDER BY distance
                LIMIT 100
            `;

            console.log(`Executing SQL for ${tableName}:`, querySql);

            const result = await query(querySql, [JSON.stringify(geometry)]);

            console.log(`Query result for ${tableName}:`, result.rows.length, 'rows');

            // 处理查询结果
            const layerResults = result.rows.map(row => {
                const { point_geom, geom, ...rest } = row;
                return {
                    ...rest,
                    layer: layer,
                    geojson: row.geojson ? JSON.parse(row.geojson) : null
                };
            });

            results.push(...layerResults);
        }
        
        console.log('Final spatial query results:', results.length, 'total rows');
        
        res.json(results);
    } catch (err) {
        console.error('Spatial query error:', err);
        next(err);
    }
});

// 辅助函数：计算两点之间的距离（米）
function calculateDistance(point1, point2) {
    const [lng1, lat1] = point1;
    const [lng2, lat2] = point2;
    const R = 6371000; // 地球半径（米）
    const φ1 = lat1 * Math.PI / 180;
    const φ2 = lat2 * Math.PI / 180;
    const Δφ = (lat2 - lat1) * Math.PI / 180;
    const Δλ = (lng2 - lng1) * Math.PI / 180;

    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
        Math.cos(φ1) * Math.cos(φ2) *
        Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
}

// 辅助函数：找到线段上距离点最近的点
function findClosestPointOnLine(point, lineCoordinates) {
    let closestPoint = lineCoordinates[0];
    let minDistance = calculateDistance(point, closestPoint);

    for (let i = 1; i < lineCoordinates.length; i++) {
        const p1 = lineCoordinates[i - 1];
        const p2 = lineCoordinates[i];
        
        const closest = getClosestPointOnSegment(point, p1, p2);
        const distance = calculateDistance(point, closest);

        if (distance < minDistance) {
            minDistance = distance;
            closestPoint = closest;
        }
    }

    return closestPoint;
}

// 辅助函数：找到线段上距离点最近的点
function getClosestPointOnSegment(point, p1, p2) {
    const [x, y] = point;
    const [x1, y1] = p1;
    const [x2, y2] = p2;

    const A = x - x1;
    const B = y - y1;
    const C = x2 - x1;
    const D = y2 - y1;

    const dot = A * C + B * D;
    const lenSq = C * C + D * D;
    let param = -1;

    if (lenSq !== 0) {
        param = dot / lenSq;
    }

    let xx, yy;

    if (param < 0) {
        xx = x1;
        yy = y1;
    } else if (param > 1) {
        xx = x2;
        yy = y2;
    } else {
        xx = x1 + param * C;
        yy = y1 + param * D;
    }

    return [xx, yy];
}

// 辅助函数：生成等时圈多边形
function generateIsochronePolygon(points, center) {
    if (points.length < 3) {
        return {
            type: 'Polygon',
            coordinates: [[center, center, center]]
        };
    }

    // 对points按角度排序
    points.sort((a, b) => {
        const angleA = Math.atan2(a[1] - center[1], a[0] - center[0]);
        const angleB = Math.atan2(b[1] - center[1], b[0] - center[0]);
        return angleA - angleB;
    });

    // 简化点集，减少点数，使用更大的容差参数以获得更平滑的效果
    const simplifiedPoints = simplifyPoints(points, 0.005);
    
    if (simplifiedPoints.length < 3) {
        return {
            type: 'Polygon',
            coordinates: [[center, center, center]]
        };
    }

    // 添加中心点到多边形
    const polygonPoints = [...simplifiedPoints, simplifiedPoints[0]];

    return {
        type: 'Polygon',
        coordinates: [polygonPoints]
    };
}

// 辅助函数：简化点集（道格拉斯-普克算法）
function simplifyPoints(points, tolerance) {
    if (points.length <= 2) return points;
    
    let maxDistance = 0;
    let maxIndex = 0;
    
    for (let i = 1; i < points.length - 1; i++) {
        const distance = pointToLineDistance(points[i], points[0], points[points.length - 1]);
        if (distance > maxDistance) {
            maxDistance = distance;
            maxIndex = i;
        }
    }
    
    if (maxDistance > tolerance) {
        const left = simplifyPoints(points.slice(0, maxIndex + 1), tolerance);
        const right = simplifyPoints(points.slice(maxIndex), tolerance);
        return left.slice(0, left.length - 1).concat(right);
    } else {
        return [points[0], points[points.length - 1]];
    }
}

// 辅助函数：计算点到线段的距离
function pointToLineDistance(point, lineStart, lineEnd) {
    const [x, y] = point;
    const [x1, y1] = lineStart;
    const [x2, y2] = lineEnd;
    
    const A = x - x1;
    const B = y - y1;
    const C = x2 - x1;
    const D = y2 - y1;
    
    const dot = A * C + B * D;
    const lenSq = C * C + D * D;
    let param = -1;
    
    if (lenSq !== 0) {
        param = dot / lenSq;
    }
    
    let xx, yy;
    
    if (param < 0) {
        xx = x1;
        yy = y1;
    } else if (param > 1) {
        xx = x2;
        yy = y2;
    } else {
        xx = x1 + param * C;
        yy = y1 + param * D;
    }
    
    const dx = x - xx;
    const dy = y - yy;
    return Math.sqrt(dx * dx + dy * dy);
}

function parseIsochroneBreaks(breaksValue) {
    if (typeof breaksValue !== 'string' || breaksValue.trim().length === 0) {
        return ISOCHRONE_DEFAULT_BREAKS;
    }

    const parsed = breaksValue
        .split(',')
        .map(value => Number(value.trim()))
        .filter(value => Number.isFinite(value) && value > 0);

    const uniqueSorted = [...new Set(parsed)].sort((a, b) => a - b);
    return uniqueSorted.length > 0 ? uniqueSorted : ISOCHRONE_DEFAULT_BREAKS;
}

function parsePositiveMinutes(minutesValue, fallbackMinutes = 15) {
    const parsedMinutes = Number(minutesValue);
    if (!Number.isFinite(parsedMinutes) || parsedMinutes <= 0) {
        return fallbackMinutes;
    }
    return Math.min(120, parsedMinutes);
}

function parseCoverageTarget(targetValue) {
    if (typeof targetValue !== 'string' || targetValue.trim().length === 0) {
        return 'all';
    }

    const normalizedTarget = targetValue.trim().toLowerCase();
    if (normalizedTarget === 'hospital' || normalizedTarget === 'park' || normalizedTarget === 'all') {
        return normalizedTarget;
    }

    return null;
}

function parseCenterRows(rows) {
    return rows.reduce((result, row) => {
        if (!row.center_geojson) {
            return result;
        }

        let geometry;
        try {
            geometry = JSON.parse(row.center_geojson);
        } catch (_error) {
            return result;
        }

        if (!geometry || geometry.type !== 'Point' || !Array.isArray(geometry.coordinates)) {
            return result;
        }

        const [lng, lat] = geometry.coordinates;
        if (!Number.isFinite(Number(lng)) || !Number.isFinite(Number(lat))) {
            return result;
        }

        result.push({
            id: row.id,
            name: row.name,
            coordinates: [Number(lng), Number(lat)]
        });
        return result;
    }, []);
}

function buildIsochroneColorMap(minuteBreaks) {
    const colorMap = {};
    minuteBreaks.forEach((minutes, index) => {
        colorMap[minutes] = ISOCHRONE_COLOR_SCALE[index] || ISOCHRONE_COLOR_SCALE[ISOCHRONE_COLOR_SCALE.length - 1];
    });
    return colorMap;
}

function buildRoadGraph(roadRows, mode) {
    const nodeIndexByKey = new Map();
    const nodes = [];
    const edges = [];
    const adjacency = [];
    const coordinatePrecision = 1e5;

    const getNodeId = coordinate => {
        const key = `${Math.round(coordinate[0] * coordinatePrecision)}:${Math.round(coordinate[1] * coordinatePrecision)}`;
        const existingId = nodeIndexByKey.get(key);
        if (existingId !== undefined) {
            return existingId;
        }

        const nodeId = nodes.length;
        nodes.push([Number(coordinate[0]), Number(coordinate[1])]);
        adjacency.push([]);
        nodeIndexByKey.set(key, nodeId);
        return nodeId;
    };

    for (const row of roadRows) {
        if (!row.geojson) {
            continue;
        }

        let geometry;
        try {
            geometry = JSON.parse(row.geojson);
        } catch (_error) {
            continue;
        }

        const lines = normalizeRoadLines(geometry);
        if (lines.length === 0) {
            continue;
        }

        for (const line of lines) {
            if (!Array.isArray(line) || line.length < 2) {
                continue;
            }

            for (let i = 1; i < line.length; i++) {
                const fromCoordinate = line[i - 1];
                const toCoordinate = line[i];

                if (!isValidCoordinate(fromCoordinate) || !isValidCoordinate(toCoordinate)) {
                    continue;
                }

                const distanceMeters = calculateDistanceMeters(fromCoordinate, toCoordinate);
                if (!Number.isFinite(distanceMeters) || distanceMeters <= 0.5) {
                    continue;
                }

                const segmentSpeedKmh = getRoadSpeedKmh(mode, row);
                const slopeFactor = getSlopeSpeedFactor(mode, row.avg_slope);
                const metersPerMinute = Math.max(0.1, (segmentSpeedKmh * slopeFactor * 1000) / 60);
                const travelMinutes = distanceMeters / metersPerMinute;

                const fromId = getNodeId(fromCoordinate);
                const toId = getNodeId(toCoordinate);
                const edgeId = edges.length;

                edges.push({
                    from: fromId,
                    to: toId,
                    distanceMeters,
                    travelMinutes
                });

                adjacency[fromId].push({
                    edgeId,
                    to: toId,
                    travelMinutes
                });

                adjacency[toId].push({
                    edgeId,
                    to: fromId,
                    travelMinutes
                });
            }
        }
    }

    return { nodes, edges, adjacency };
}

function normalizeRoadLines(geometry) {
    if (!geometry || !geometry.type) {
        return [];
    }

    if (geometry.type === 'LineString' && Array.isArray(geometry.coordinates)) {
        return [geometry.coordinates];
    }

    if (geometry.type === 'MultiLineString' && Array.isArray(geometry.coordinates)) {
        return geometry.coordinates;
    }

    return [];
}

function isValidCoordinate(coordinate) {
    return Array.isArray(coordinate) &&
        coordinate.length >= 2 &&
        Number.isFinite(Number(coordinate[0])) &&
        Number.isFinite(Number(coordinate[1]));
}

function calculateDistanceMeters(point1, point2) {
    const [lng1, lat1] = point1;
    const [lng2, lat2] = point2;
    const earthRadiusMeters = 6371000;
    const lat1Rad = lat1 * Math.PI / 180;
    const lat2Rad = lat2 * Math.PI / 180;
    const deltaLatRad = (lat2 - lat1) * Math.PI / 180;
    const deltaLngRad = (lng2 - lng1) * Math.PI / 180;

    const a = Math.sin(deltaLatRad / 2) * Math.sin(deltaLatRad / 2) +
        Math.cos(lat1Rad) * Math.cos(lat2Rad) *
        Math.sin(deltaLngRad / 2) * Math.sin(deltaLngRad / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return earthRadiusMeters * c;
}

function getModeSpeedKmh(mode) {
    if (mode === 'driving') {
        return 35;
    }

    if (mode === 'cycling') {
        return 15;
    }

    if (mode === 'elderly-walking') {
        return 3.2;
    }

    return 4;
}

function getRoadSpeedKmh(mode, roadRow) {
    if (mode === 'driving') {
        const speedLimit = Number(roadRow.speed_limit);
        if (Number.isFinite(speedLimit) && speedLimit > 5) {
            return Math.min(80, speedLimit);
        }
        return 35;
    }

    if (mode === 'walking' || mode === 'elderly-walking') {
        const minSpeed = mode === 'elderly-walking' ? 1.8 : 2;
        const maxSpeed = mode === 'elderly-walking' ? 5 : 6;
        const fallbackSpeed = mode === 'elderly-walking' ? 3.2 : 4;
        const walkingSpeed = Number(roadRow.elderly_walking_speed);
        if (Number.isFinite(walkingSpeed) && walkingSpeed > 0) {
            return Math.min(maxSpeed, Math.max(minSpeed, walkingSpeed));
        }
        return fallbackSpeed;
    }

    return getModeSpeedKmh(mode);
}

function getSlopeSpeedFactor(mode, avgSlope) {
    const slopeValue = Number(avgSlope);
    if (!Number.isFinite(slopeValue)) {
        return 1;
    }

    const slopePercent = Math.abs(slopeValue);
    const penaltyPerPercent = mode === 'walking'
        ? 0.03
        : mode === 'elderly-walking'
            ? 0.035
            : mode === 'cycling'
                ? 0.02
                : 0.005;
    return Math.max(0.45, 1 - slopePercent * penaltyPerPercent);
}

function findNearestGraphNode(startPoint, nodes) {
    let nearestNodeId = -1;
    let minDistanceMeters = Number.POSITIVE_INFINITY;

    for (let i = 0; i < nodes.length; i++) {
        const distanceMeters = calculateDistanceMeters(startPoint, nodes[i]);
        if (distanceMeters < minDistanceMeters) {
            minDistanceMeters = distanceMeters;
            nearestNodeId = i;
        }
    }

    return {
        nodeId: nearestNodeId,
        distanceMeters: minDistanceMeters
    };
}

function runIsoDijkstra(graph, startNodeId, maxMinutes, initialCost) {
    const distances = new Array(graph.nodes.length).fill(Number.POSITIVE_INFINITY);
    const queue = new IsoMinHeap();

    distances[startNodeId] = initialCost;
    queue.push({ nodeId: startNodeId, cost: initialCost });

    while (queue.size() > 0) {
        const current = queue.pop();
        if (!current || current.cost > distances[current.nodeId]) {
            continue;
        }

        if (current.cost > maxMinutes) {
            continue;
        }

        for (const edge of graph.adjacency[current.nodeId]) {
            const nextCost = current.cost + edge.travelMinutes;
            if (nextCost < distances[edge.to]) {
                distances[edge.to] = nextCost;
                queue.push({
                    nodeId: edge.to,
                    cost: nextCost
                });
            }
        }
    }

    return distances;
}

function collectReachableRoadSegments(graph, distances, maxMinutes) {
    const segments = [];

    for (const edge of graph.edges) {
        const fromCost = distances[edge.from];
        const toCost = distances[edge.to];
        const fromReachable = fromCost <= maxMinutes;
        const toReachable = toCost <= maxMinutes;

        if (!fromReachable && !toReachable) {
            continue;
        }

        const fromCoordinate = graph.nodes[edge.from];
        const toCoordinate = graph.nodes[edge.to];

        if (fromReachable && toReachable) {
            segments.push([fromCoordinate, toCoordinate]);
            continue;
        }

        const reachableCost = fromReachable ? fromCost : toCost;
        const remainingMinutes = maxMinutes - reachableCost;
        if (remainingMinutes <= 0) {
            continue;
        }

        const ratio = Math.max(0, Math.min(1, remainingMinutes / edge.travelMinutes));
        if (ratio <= 0) {
            continue;
        }

        const startCoordinate = fromReachable ? fromCoordinate : toCoordinate;
        const endCoordinate = fromReachable ? toCoordinate : fromCoordinate;
        const interpolatedCoordinate = interpolateSegmentPoint(startCoordinate, endCoordinate, ratio);
        segments.push([startCoordinate, interpolatedCoordinate]);
    }

    return segments;
}

function interpolateSegmentPoint(startCoordinate, endCoordinate, ratio) {
    return [
        startCoordinate[0] + (endCoordinate[0] - startCoordinate[0]) * ratio,
        startCoordinate[1] + (endCoordinate[1] - startCoordinate[1]) * ratio
    ];
}

function getIsoBufferConfig(mode, minutes) {
    const timeFactor = Math.max(0, Number(minutes) || 0);

    if (mode === 'driving') {
        return {
            corridorWidthMeters: 16 + timeFactor * 0.9,
            simplifyMeters: 1.2
        };
    }

    if (mode === 'cycling') {
        return {
            corridorWidthMeters: 12 + timeFactor * 0.75,
            simplifyMeters: 1.0
        };
    }

    if (mode === 'elderly-walking') {
        return {
            corridorWidthMeters: 8 + timeFactor * 0.55,
            simplifyMeters: 0.7
        };
    }

    return {
        corridorWidthMeters: 9 + timeFactor * 0.6,
        simplifyMeters: 0.8
    };
}

function getCoverageAreaBufferConfig(mode, minutes) {
    const timeFactor = Math.max(0, Number(minutes) || 0);

    if (mode === 'elderly-walking') {
        return {
            corridorWidthMeters: 42 + timeFactor * 4.2,
            closeGapMeters: 24 + timeFactor * 1.2,
            simplifyMeters: 4
        };
    }

    return {
        corridorWidthMeters: 48 + timeFactor * 4.5,
        closeGapMeters: 28 + timeFactor * 1.4,
        simplifyMeters: 4
    };
}

async function buildIsochroneGeometry(startPoint, segments, mode, minutes) {
    if (!segments || segments.length === 0) {
        return generateFallbackCircle(
            startPoint,
            Math.max(80, getModeSpeedKmh(mode) * 1000 * (minutes / 60) * 0.35)
        );
    }

    const { corridorWidthMeters, simplifyMeters } = getIsoBufferConfig(mode, minutes);
    const multiLineString = {
        type: 'MultiLineString',
        coordinates: segments
    };

    const result = await query(`
        WITH linework AS (
            SELECT ST_Transform(
                ST_SetSRID(ST_GeomFromGeoJSON($1), 4326),
                3857
            ) AS geom
        ),
        merged AS (
            SELECT ST_UnaryUnion(ST_Buffer(geom, $2, 'endcap=round join=round')) AS geom
            FROM linework
        ),
        cleaned AS (
            SELECT ST_SimplifyPreserveTopology(
                ST_CollectionExtract(ST_MakeValid(geom), 3),
                $3
            ) AS geom
            FROM merged
        )
        SELECT ST_AsGeoJSON(ST_Transform(geom, 4326)) AS geojson
        FROM cleaned
        WHERE NOT ST_IsEmpty(geom)
    `, [JSON.stringify(multiLineString), corridorWidthMeters, simplifyMeters]);

    if (result.rows.length === 0 || !result.rows[0].geojson) {
        return generateFallbackCircle(
            startPoint,
            Math.max(80, getModeSpeedKmh(mode) * 1000 * (minutes / 60) * 0.35)
        );
    }

    return JSON.parse(result.rows[0].geojson);
}

async function buildCoverageIsochronesForCenters({ centers, graph, mode, minutes }) {
    const isochrones = [];
    for (const center of centers) {
        const geometry = await buildCenterIsochroneGeometry(center.coordinates, graph, mode, minutes, 'coverage-area');
        if (!geometry) {
            continue;
        }

        isochrones.push({
            centerId: center.id,
            centerName: center.name,
            geometry
        });
    }

    return isochrones;
}

async function buildCenterIsochroneGeometry(startPoint, graph, mode, minutes, profile = 'default') {
    if (!isValidCoordinate(startPoint)) {
        return null;
    }

    if (!graph || graph.nodes.length === 0 || graph.edges.length === 0) {
        return generateFallbackCircle(
            startPoint,
            Math.max(80, getModeSpeedKmh(mode) * 1000 * (minutes / 60) * 0.35)
        );
    }

    const nearestNode = findNearestGraphNode(startPoint, graph.nodes);
    if (!Number.isFinite(nearestNode.nodeId) || nearestNode.nodeId < 0) {
        return generateFallbackCircle(
            startPoint,
            Math.max(80, getModeSpeedKmh(mode) * 1000 * (minutes / 60) * 0.35)
        );
    }

    const accessSpeedMetersPerMinute = (getModeSpeedKmh(mode) * 1000) / 60;
    const accessMinutes = nearestNode.distanceMeters / Math.max(0.1, accessSpeedMetersPerMinute);
    const distances = runIsoDijkstra(graph, nearestNode.nodeId, minutes, accessMinutes);
    const segments = collectReachableRoadSegments(graph, distances, minutes);

    if (profile === 'coverage-area') {
        return buildCoverageAreaGeometry(startPoint, segments, mode, minutes);
    }

    return buildIsochroneGeometry(startPoint, segments, mode, minutes);
}

async function buildCoverageAreaGeometry(startPoint, segments, mode, minutes) {
    if (!segments || segments.length === 0) {
        return generateFallbackCircle(
            startPoint,
            Math.max(120, getModeSpeedKmh(mode) * 1000 * (minutes / 60) * 0.6)
        );
    }

    const { corridorWidthMeters, closeGapMeters, simplifyMeters } = getCoverageAreaBufferConfig(mode, minutes);
    const multiLineString = {
        type: 'MultiLineString',
        coordinates: segments
    };

    const result = await query(`
        WITH linework AS (
            SELECT ST_Transform(
                ST_SetSRID(ST_GeomFromGeoJSON($1), 4326),
                3857
            ) AS geom
        ),
        corridor AS (
            SELECT ST_UnaryUnion(ST_Buffer(geom, $2, 'endcap=round join=round')) AS geom
            FROM linework
        ),
        closed AS (
            SELECT CASE
                WHEN ST_IsEmpty(ST_Buffer(ST_Buffer(geom, $3, 'join=round'), -$3, 'join=round'))
                    THEN geom
                ELSE ST_Buffer(ST_Buffer(geom, $3, 'join=round'), -$3, 'join=round')
            END AS geom
            FROM corridor
        ),
        cleaned AS (
            SELECT ST_SimplifyPreserveTopology(
                ST_CollectionExtract(ST_MakeValid(geom), 3),
                $4
            ) AS geom
            FROM closed
        )
        SELECT ST_AsGeoJSON(ST_Transform(geom, 4326)) AS geojson
        FROM cleaned
        WHERE NOT ST_IsEmpty(geom)
    `, [JSON.stringify(multiLineString), corridorWidthMeters, closeGapMeters, simplifyMeters]);

    if (result.rows.length === 0 || !result.rows[0].geojson) {
        return generateFallbackCircle(
            startPoint,
            Math.max(120, getModeSpeedKmh(mode) * 1000 * (minutes / 60) * 0.6)
        );
    }

    return JSON.parse(result.rows[0].geojson);
}

async function mergeIsochroneGeometries(geometries) {
    const validGeometries = (Array.isArray(geometries) ? geometries : [])
        .filter(geometry => geometry && geometry.type);

    if (validGeometries.length === 0) {
        return null;
    }

    const result = await query(`
        WITH geoms AS (
            SELECT ST_SetSRID(ST_GeomFromGeoJSON(value::text), 4326) AS geom
            FROM jsonb_array_elements($1::jsonb)
        ),
        merged AS (
            SELECT ST_CollectionExtract(
                ST_MakeValid(ST_UnaryUnion(ST_Collect(geom))),
                3
            ) AS geom
            FROM geoms
        )
        SELECT ST_AsGeoJSON(geom) AS geojson
        FROM merged
        WHERE geom IS NOT NULL AND NOT ST_IsEmpty(geom)
    `, [JSON.stringify(validGeometries)]);

    if (result.rows.length === 0 || !result.rows[0].geojson) {
        return null;
    }

    try {
        return JSON.parse(result.rows[0].geojson);
    } catch (_error) {
        return null;
    }
}

function generateFallbackCircle(center, radiusMeters, sides = 64) {
    const [lng, lat] = center;
    const earthRadius = 6378137;
    const latRad = lat * Math.PI / 180;
    const lngLatCoordinates = [];

    for (let i = 0; i <= sides; i++) {
        const angle = (2 * Math.PI * i) / sides;
        const dLat = (radiusMeters / earthRadius) * Math.sin(angle);
        const dLng = (radiusMeters / (earthRadius * Math.cos(latRad))) * Math.cos(angle);
        lngLatCoordinates.push([
            lng + (dLng * 180 / Math.PI),
            lat + (dLat * 180 / Math.PI)
        ]);
    }

    return {
        type: 'Polygon',
        coordinates: [lngLatCoordinates]
    };
}

class IsoMinHeap {
    constructor() {
        this.items = [];
    }

    size() {
        return this.items.length;
    }

    push(value) {
        this.items.push(value);
        this.bubbleUp(this.items.length - 1);
    }

    pop() {
        if (this.items.length === 0) {
            return null;
        }

        const top = this.items[0];
        const end = this.items.pop();
        if (this.items.length > 0 && end) {
            this.items[0] = end;
            this.bubbleDown(0);
        }
        return top;
    }

    bubbleUp(index) {
        while (index > 0) {
            const parentIndex = Math.floor((index - 1) / 2);
            if (this.items[parentIndex].cost <= this.items[index].cost) {
                break;
            }

            [this.items[parentIndex], this.items[index]] = [this.items[index], this.items[parentIndex]];
            index = parentIndex;
        }
    }

    bubbleDown(index) {
        const length = this.items.length;
        while (true) {
            const leftIndex = index * 2 + 1;
            const rightIndex = index * 2 + 2;
            let smallest = index;

            if (leftIndex < length && this.items[leftIndex].cost < this.items[smallest].cost) {
                smallest = leftIndex;
            }

            if (rightIndex < length && this.items[rightIndex].cost < this.items[smallest].cost) {
                smallest = rightIndex;
            }

            if (smallest === index) {
                break;
            }

            [this.items[index], this.items[smallest]] = [this.items[smallest], this.items[index]];
            index = smallest;
        }
    }
}

router.get('/search', async (req, res, next) => {
    try {
        const { q, limit = 10 } = req.query;

        const searchPattern = `%${q}%`;

        const [elderly, facilities, staff] = await Promise.all([
            query(
                `SELECT id, name, 'elderly' as type, lng, lat, address,
                        ST_AsGeoJSON(geom) as geojson
                 FROM elderly WHERE name LIKE $1 OR address LIKE $1 LIMIT $2`,
                [searchPattern, limit]
            ),
            query(
                `SELECT id, name, type, lng, lat, address,
                        ST_AsGeoJSON(geom) as geojson
                 FROM facilities WHERE name LIKE $1 OR address LIKE $1 LIMIT $2`,
                [searchPattern, limit]
            ),
            query(
                `SELECT id, name, 'staff' as type, lng, lat, address,
                        ST_AsGeoJSON(geom) as geojson
                 FROM staff WHERE name LIKE $1 OR address LIKE $1 LIMIT $2`,
                [searchPattern, limit]
            )
        ]);

        const features = [
            ...elderly.rows.map(row => ({
                type: 'Feature',
                properties: { ...row, geojson: undefined, geom: undefined },
                geometry: row.geojson ? JSON.parse(row.geojson) : null
            })),
            ...facilities.rows.map(row => ({
                type: 'Feature',
                properties: { ...row, geojson: undefined, geom: undefined },
                geometry: row.geojson ? JSON.parse(row.geojson) : null
            })),
            ...staff.rows.map(row => ({
                type: 'Feature',
                properties: { ...row, geojson: undefined, geom: undefined },
                geometry: row.geojson ? JSON.parse(row.geojson) : null
            }))
        ];

        res.json({
            type: 'FeatureCollection',
            features
        });
    } catch (err) {
        next(err);
    }
});

router.get('/hotspot', async (req, res, next) => {
    try {
        const { startDate, endDate, radius = 1000, method = 'kernel' } = req.query;

        let queryString = `
            WITH alarm_points AS (
                SELECT
                    lng, lat,
                    count(*) as intensity
                FROM alarm_records
        `;

        const queryParams = [];

        if (startDate || endDate) {
            queryString += ' WHERE ';
            if (startDate) {
                queryString += 'trigger_time >= $1';
                queryParams.push(startDate);
            }
            if (startDate && endDate) {
                queryString += ' AND ';
            }
            if (endDate) {
                queryString += `trigger_time <= $${queryParams.length + 1}`;
                queryParams.push(endDate);
            }
        }

        queryString += `
                GROUP BY lng, lat
                HAVING count(*) > 0
            ),
            grid_cells AS (
                SELECT
                    floor((lng - (SELECT MIN(lng) FROM alarm_points)) / ($2 / 111000.0)) as x,
                    floor((lat - (SELECT MIN(lat) FROM alarm_points)) / ($2 / 111000.0)) as y,
                    SUM(intensity) as cell_intensity,
                    AVG(lng) as center_lng,
                    AVG(lat) as center_lat
                FROM alarm_points
                GROUP BY x, y
            )
            SELECT
                center_lng as lng,
                center_lat as lat,
                cell_intensity as intensity,
                cell_intensity as value
            FROM grid_cells
            WHERE cell_intensity > 0
            ORDER BY cell_intensity DESC
        `;

        queryParams.push(radius);

        const result = await query(queryString, queryParams);

        const features = result.rows.map(row => ({
            type: 'Feature',
            properties: {
                intensity: row.intensity,
                value: row.value
            },
            geometry: {
                type: 'Point',
                coordinates: [parseFloat(row.lng), parseFloat(row.lat)]
            }
        }));

        res.json({
            type: 'FeatureCollection',
            features
        });
    } catch (err) {
        next(err);
    }
});

// 紧急就医路径分析 - 计算最近医院和最短路径
router.get('/emergency-route', async (req, res, next) => {
    try {
        const { lng, lat } = req.query;
        const startPoint = [parseFloat(lng), parseFloat(lat)];

        if (!Number.isFinite(startPoint[0]) || !Number.isFinite(startPoint[1])) {
            return res.status(400).json({ error: 'Invalid lng/lat parameters' });
        }

        // 1. 获取所有医院数据
        const hospitalsResult = await query(
            'SELECT id, name, address, phone, ST_AsGeoJSON(geom) as geojson FROM hospitals'
        );

        const hospitals = hospitalsResult.rows.map(row => ({
            id: row.id,
            name: row.name,
            address: row.address,
            phone: row.phone,
            geometry: row.geojson ? JSON.parse(row.geojson) : null
        }));

        if (hospitals.length === 0) {
            return res.status(404).json({ error: 'No hospitals found' });
        }

        // 2. 计算到每个医院的距离
        const hospitalsWithDistance = hospitals
            .filter(hospital => hospital.geometry && hospital.geometry.coordinates)
            .map(hospital => {
                const hospitalPoint = hospital.geometry.coordinates;
                const distance = calculateDistance(startPoint, hospitalPoint);
                return {
                    ...hospital,
                    distance,
                    coordinates: hospitalPoint
                };
            });

        // 3. 找到最近的医院
        hospitalsWithDistance.sort((a, b) => a.distance - b.distance);
        const nearestHospital = hospitalsWithDistance[0];

        // 4. 构建道路网络并计算最短路径
        const roadsResult = await query(
            'SELECT id, name, road_type, elderly_walking_speed, length, avg_slope, ST_AsGeoJSON(geom) as geojson FROM roads'
        );

        const roads = roadsResult.rows.map(row => ({
            id: row.id,
            name: row.name,
            roadType: row.road_type,
            elderlyWalkingSpeed: row.elderly_walking_speed,
            length: row.length,
            avgSlope: row.avg_slope,
            geometry: row.geojson ? JSON.parse(row.geojson) : null
        }));

        // 5. 生成从起点到最近医院的路径
        const route = generateRoute(startPoint, nearestHospital.coordinates, roads);

        // 6. 计算急救响应时间（基于实际路径长度）
        const pathLength = calculatePathLength(route);
        const emergencyResponseTime = calculateEmergencyResponseTime(startPoint, nearestHospital.coordinates, roads, pathLength);

        res.json({
            nearestHospital: {
                id: nearestHospital.id,
                name: nearestHospital.name,
                address: nearestHospital.address,
                phone: nearestHospital.phone,
                distance: nearestHospital.distance,
                coordinates: nearestHospital.coordinates
            },
            emergencyResponseTime: Math.round(emergencyResponseTime * 10) / 10,
            pathLength: Math.round(pathLength),
            route: {
                type: 'FeatureCollection',
                features: [{
                    type: 'Feature',
                    geometry: {
                        type: 'LineString',
                        coordinates: route
                    },
                    properties: {
                        name: '最短路径',
                        distance: Math.round(pathLength),
                        duration: Math.round(emergencyResponseTime * 10) / 10,
                        detail: generateRouteInstructions(startPoint, nearestHospital.coordinates, route, roads)
                    }
                }]
            }
        });
    } catch (err) {
        next(err);
    }
});

// 辅助函数：计算路径总长度（米）
function calculatePathLength(path) {
    if (!Array.isArray(path) || path.length < 2) return 0;
    let totalLength = 0;
    for (let i = 1; i < path.length; i++) {
        totalLength += calculateDistance(path[i - 1], path[i]);
    }
    return totalLength;
}

// 辅助函数：生成路线详细指示
function generateRouteInstructions(startPoint, endPoint, route, roads) {
    const instructions = [];
    if (!Array.isArray(route) || route.length < 2) {
        return [{
            step: 1,
            action: '直行',
            road: '直达',
            distance: Math.round(calculateDistance(startPoint, endPoint)),
            description: `从当前位置出发，向目的地直行 ${Math.round(calculateDistance(startPoint, endPoint))}米`
        }];
    }

    let currentRoad = findRoadForPoint(route[0], roads);
    let stepCount = 1;
    let accumulatedDistance = 0;

    instructions.push({
        step: stepCount++,
        action: '出发',
        road: currentRoad?.name || '当前位置',
        distance: 0,
        description: `从当前位置出发，${currentRoad ? '进入' + currentRoad.name : '开始导航'}`
    });

    for (let i = 1; i < route.length - 1; i++) {
        const prevPoint = route[i - 1];
        const currPoint = route[i];
        const nextPoint = route[i + 1];

        const segmentDistance = Math.round(calculateDistance(prevPoint, currPoint));
        accumulatedDistance += segmentDistance;
        const nextRoad = findRoadForPoint(nextPoint, roads);

        if (nextRoad && (!currentRoad || nextRoad.name !== currentRoad.name)) {
            const turnDirection = calculateTurnDirection(prevPoint, currPoint, nextPoint);
            instructions.push({
                step: stepCount++,
                action: turnDirection,
                road: nextRoad.name || '未知道路',
                distance: accumulatedDistance,
                description: `${turnDirection}进入${nextRoad.name || '未知道路'}，前行 ${accumulatedDistance}米`
            });
            accumulatedDistance = 0;
            currentRoad = nextRoad;
        } else if (accumulatedDistance > 300) {
            instructions.push({
                step: stepCount++,
                action: '直行',
                road: currentRoad?.name || '当前道路',
                distance: accumulatedDistance,
                description: `沿${currentRoad?.name || '当前道路'}直行 ${accumulatedDistance}米`
            });
            accumulatedDistance = 0;
        }
    }

    const lastDistance = Math.round(calculateDistance(route[route.length - 2], route[route.length - 1]));
    accumulatedDistance += lastDistance;
    
    if (accumulatedDistance > 0) {
        instructions.push({
            step: stepCount++,
            action: '直行',
            road: currentRoad?.name || '当前道路',
            distance: accumulatedDistance,
            description: `沿${currentRoad?.name || '当前道路'}直行 ${accumulatedDistance}米`
        });
    }

    instructions.push({
        step: stepCount,
        action: '到达',
        road: '目的地',
        distance: 0,
        description: `到达目的地附近`
    });

    return instructions;
}

function findRoadForPoint(point, roads) {
    let closestRoad = null;
    let minDistance = Infinity;

    roads.forEach(road => {
        if (road.geometry && road.geometry.type === 'LineString' && road.geometry.coordinates && road.name && road.name.trim()) {
            const closestPoint = findClosestPointOnLine(point, road.geometry.coordinates);
            const distance = calculateDistance(point, closestPoint);
            if (distance < minDistance) {
                minDistance = distance;
                closestRoad = road;
            }
        }
    });

    return minDistance < 100 ? closestRoad : null;
}

function calculateTurnDirection(prevPoint, currPoint, nextPoint) {
    const angle1 = Math.atan2(currPoint[1] - prevPoint[1], currPoint[0] - prevPoint[0]);
    const angle2 = Math.atan2(nextPoint[1] - currPoint[1], nextPoint[0] - currPoint[0]);
    let angleDiff = angle2 - angle1;

    while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
    while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;

    angleDiff = angleDiff * 180 / Math.PI;

    if (angleDiff > 135 || angleDiff < -135) return '掉头';
    if (angleDiff > 45) return '右转';
    if (angleDiff < -45) return '左转';
    return '直行';
}

// 辅助函数：计算急救响应时间（分钟）
function calculateEmergencyResponseTime(startPoint, hospitalPoint, roads, pathLength) {
    const actualDistance = pathLength || calculateDistance(startPoint, hospitalPoint) * 1.3;
    
    const ambulanceSpeed = 40;
    const speedMetersPerMinute = (ambulanceSpeed * 1000) / 60;
    
    let responseTime = actualDistance / speedMetersPerMinute;
    
    let maxSlopeFactor = 1.0;
    let roadTypeFactor = 1.0;
    
    let roadsCount = 0;
    let totalSlope = 0;
    
    roads.forEach(road => {
        if (road.geometry && road.geometry.coordinates) {
            const closestPoint = findClosestPointOnLine(startPoint, road.geometry.coordinates);
            const distanceToRoad = calculateDistance(startPoint, closestPoint);
            
            if (distanceToRoad < 500) {
                roadsCount++;
                if (road.avgSlope) {
                    const slope = Math.abs(road.avgSlope);
                    totalSlope += slope;
                    if (slope > 5) {
                        const factor = 1 + (slope - 5) * 0.02;
                        if (factor > maxSlopeFactor) {
                            maxSlopeFactor = factor;
                        }
                    }
                }
                
                if (road.roadType === '支路') {
                    roadTypeFactor = 1.2;
                } else if (road.roadType === '次干道' && roadTypeFactor === 1.0) {
                    roadTypeFactor = 1.1;
                }
            }
        }
    });
    
    responseTime *= maxSlopeFactor * roadTypeFactor;
    
    return Math.max(1, responseTime);
}

// 辅助函数：生成从起点到医院的路径
function generateRoute(startPoint, hospitalPoint, roads) {
    // 构建道路网络图
    const graph = buildRoadGraph(roads.map(road => ({
        ...road,
        geojson: road.geometry ? JSON.stringify(road.geometry) : null
    })), 'driving');

    // 确保道路网络不为空
    if (graph.nodes.length === 0 || graph.edges.length === 0) {
        console.warn('道路网络为空，无法生成基于道路的路径');
        // 即使道路网络为空，也尝试基于道路数据生成路径
        return generatePathFromRoads(startPoint, hospitalPoint, roads);
    }

    // 找到起点和终点在图中的最近节点
    const startNode = findNearestGraphNode(startPoint, graph.nodes);
    const endNode = findNearestGraphNode(hospitalPoint, graph.nodes);

    // 确保找到最近节点
    if (startNode.nodeId === -1 || endNode.nodeId === -1) {
        console.warn('找不到最近节点，尝试基于道路数据生成路径');
        return generatePathFromRoads(startPoint, hospitalPoint, roads);
    }

    // 使用Dijkstra算法计算最短路径
    const distances = dijkstra(graph, startNode.nodeId);
    const path = reconstructPath(graph, startNode.nodeId, endNode.nodeId, distances);

    // 确保找到路径
    if (path.length === 0) {
        console.warn('找不到路径，尝试基于道路数据生成路径');
        return generatePathFromRoads(startPoint, hospitalPoint, roads);
    }

    // 构建完整路径，包括起点到最近节点的连接
    const fullPath = [startPoint];
    path.forEach(nodeId => {
        fullPath.push(graph.nodes[nodeId]);
    });
    fullPath.push(hospitalPoint);

    return fullPath;
}

// 辅助函数：基于道路数据生成路径
function generatePathFromRoads(startPoint, hospitalPoint, roads) {
    // 过滤出有效的道路数据
    const validRoads = roads.filter(road => 
        road.geometry && 
        road.geometry.type === 'LineString' && 
        road.geometry.coordinates && 
        road.geometry.coordinates.length >= 2
    );

    if (validRoads.length === 0) {
        console.warn('没有有效的道路数据，返回直线路径');
        return [startPoint, hospitalPoint];
    }

    // 找到离起点最近的道路
    let closestStartRoad = null;
    let minStartDistance = Infinity;
    let closestStartPoint = startPoint;

    for (const road of validRoads) {
        const closestPoint = findClosestPointOnLine(startPoint, road.geometry.coordinates);
        const distance = calculateDistance(startPoint, closestPoint);
        if (distance < minStartDistance) {
            minStartDistance = distance;
            closestStartRoad = road;
            closestStartPoint = closestPoint;
        }
    }

    // 找到离终点最近的道路
    let closestEndRoad = null;
    let minEndDistance = Infinity;
    let closestEndPoint = hospitalPoint;

    for (const road of validRoads) {
        const closestPoint = findClosestPointOnLine(hospitalPoint, road.geometry.coordinates);
        const distance = calculateDistance(hospitalPoint, closestPoint);
        if (distance < minEndDistance) {
            minEndDistance = distance;
            closestEndRoad = road;
            closestEndPoint = closestPoint;
        }
    }

    // 构建路径：起点 -> 最近道路点 -> 终点道路点 -> 终点
    const path = [startPoint, closestStartPoint, closestEndPoint, hospitalPoint];
    return path;
}

// 辅助函数：Dijkstra算法计算最短路径
function dijkstra(graph, startNodeId) {
    const distances = new Array(graph.nodes.length).fill(Number.POSITIVE_INFINITY);
    distances[startNodeId] = 0;

    // 使用优先队列优化Dijkstra算法
    const priorityQueue = new PriorityQueue();
    priorityQueue.push({ nodeId: startNodeId, distance: 0 });

    while (priorityQueue.size() > 0) {
        // 取出最近的节点
        const current = priorityQueue.pop();
        const currentNodeId = current.nodeId;

        if (current.distance > distances[currentNodeId]) {
            continue;
        }

        // 遍历所有邻接边
        for (const edge of graph.adjacency[currentNodeId]) {
            const newDistance = current.distance + edge.travelMinutes;
            if (newDistance < distances[edge.to]) {
                distances[edge.to] = newDistance;
                priorityQueue.push({ nodeId: edge.to, distance: newDistance });
            }
        }
    }

    return distances;
}

// 优先队列实现
class PriorityQueue {
    constructor() {
        this.items = [];
    }

    size() {
        return this.items.length;
    }

    push(element) {
        this.items.push(element);
        this.bubbleUp(this.items.length - 1);
    }

    pop() {
        if (this.items.length === 0) {
            return null;
        }

        const top = this.items[0];
        const end = this.items.pop();
        if (this.items.length > 0) {
            this.items[0] = end;
            this.bubbleDown(0);
        }
        return top;
    }

    bubbleUp(index) {
        while (index > 0) {
            const parentIndex = Math.floor((index - 1) / 2);
            if (this.items[parentIndex].distance <= this.items[index].distance) {
                break;
            }

            [this.items[parentIndex], this.items[index]] = [this.items[index], this.items[parentIndex]];
            index = parentIndex;
        }
    }

    bubbleDown(index) {
        const length = this.items.length;
        while (true) {
            const leftIndex = index * 2 + 1;
            const rightIndex = index * 2 + 2;
            let smallest = index;

            if (leftIndex < length && this.items[leftIndex].distance < this.items[smallest].distance) {
                smallest = leftIndex;
            }

            if (rightIndex < length && this.items[rightIndex].distance < this.items[smallest].distance) {
                smallest = rightIndex;
            }

            if (smallest === index) {
                break;
            }

            [this.items[index], this.items[smallest]] = [this.items[smallest], this.items[index]];
            index = smallest;
        }
    }
}

// 辅助函数：从Dijkstra结果中重建路径
function reconstructPath(graph, startNodeId, endNodeId, distances) {
    const path = [];
    let currentNodeId = endNodeId;

    if (distances[currentNodeId] === Number.POSITIVE_INFINITY) {
        return path; // 没有路径
    }

    while (currentNodeId !== startNodeId) {
        path.unshift(currentNodeId);
        let nextNodeId = -1;
        let minDistance = Number.POSITIVE_INFINITY;

        // 找到前一个节点
        for (const edge of graph.adjacency[currentNodeId]) {
            if (distances[edge.to] + edge.travelMinutes === distances[currentNodeId] && distances[edge.to] < minDistance) {
                minDistance = distances[edge.to];
                nextNodeId = edge.to;
            }
        }

        if (nextNodeId === -1) {
            return []; // 无法重建路径
        }

        currentNodeId = nextNodeId;
    }

    return path;
}

router.get('/heatmap-grid', async (req, res, next) => {
    try {
        const result = await query(`
            WITH bounds AS (
                SELECT
                    MIN(lng) as min_lng,
                    MAX(lng) as max_lng,
                    MIN(lat) as min_lat,
                    MAX(lat) as max_lat,
                    (MAX(lng) - MIN(lng)) / 50.0 as lng_step,
                    (MAX(lat) - MIN(lat)) / 50.0 as lat_step
                FROM alarm_records
            ),
            alarm_agg AS (
                SELECT
                    FLOOR((lng - (SELECT min_lng FROM bounds)) / (SELECT lng_step FROM bounds)) as x,
                    FLOOR((lat - (SELECT min_lat FROM bounds)) / (SELECT lat_step FROM bounds)) as y,
                    COUNT(*) as cnt
                FROM alarm_records
                GROUP BY x, y
            )
            SELECT
                (SELECT min_lng FROM bounds) + (aa.x * (SELECT lng_step FROM bounds)) as lng,
                (SELECT min_lat FROM bounds) + (aa.y * (SELECT lat_step FROM bounds)) as lat,
                SUM(aa.cnt) as intensity,
                CASE
                    WHEN SUM(aa.cnt) >= 5 THEN 'high'
                    WHEN SUM(aa.cnt) >= 3 THEN 'medium'
                    ELSE 'low'
                END as level
            FROM alarm_agg aa
            GROUP BY aa.x, aa.y
            ORDER BY intensity DESC
        `);

        const features = result.rows.map(row => ({
            type: 'Feature',
            properties: {
                intensity: parseInt(row.intensity),
                value: parseInt(row.intensity),
                level: row.level
            },
            geometry: {
                type: 'Point',
                coordinates: [parseFloat(row.lng), parseFloat(row.lat)]
            }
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
