const express = require('express');
const router = express.Router();
const db = require('../../config/database');

const queryCache = new Map();
async function withCache(key, ttlSeconds, fn) {
    const cached = queryCache.get(key);
    if (cached && cached.expires > Date.now()) {
        return cached.data;
    }
    const data = await fn();
    queryCache.set(key, { data, expires: Date.now() + ttlSeconds * 1000 });
    return data;
}

const DEFAULT_FACTOR_WEIGHTS = {
    elderlyDensity: 0.25,
    hospitalCoverage: 0.2,
    communityService: 0.2,
    alarmDensity: 0.15,
    trafficConvenience: 0.1,
    familySupport: 0.1
};

const DEFAULT_RISK_WEIGHTS = {
    elderlyDensity: 0.25,
    highRiskEvents: 0.2,
    alarmFrequency: 0.15,
    hospitalAccessibility: 0.15,
    communityService: 0.1,
    trafficConvenience: 0.08,
    familySupport: 0.07
};

router.get('/regions', async (req, res) => {
    try {
        const result = await db.query(`
            SELECT
                b.id,
                b.name,
                ST_AsGeoJSON(b.geom) AS geom,
                b.lng,
                b.lat
            FROM boundaries b
            ORDER BY b.id
        `);

        const regions = result.rows.map(row => ({
            id: row.id,
            name: row.name,
            geometry: parseGeoJSON(row.geom),
            lng: toFiniteNumber(row.lng, null),
            lat: toFiniteNumber(row.lat, null)
        }));

        res.json({ success: true, data: regions });
    } catch (err) {
        console.error('Error fetching regions:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/factors', async (req, res) => {
    try {
        const weightConfig = parseWeightConfig(req.query.weights, DEFAULT_FACTOR_WEIGHTS);
        const baseRows = await fetchBoundarySpatialMetrics();
        const analyzed = buildBoundaryAnalysisRows(baseRows);

        const factorsData = analyzed.rows.map(region => {
            const factors = {
                elderlyDensity: toFixedNumber(region.normalized.elderlyDensity, 4),
                hospitalCoverage: toFixedNumber(region.normalized.hospitalCoverage, 4),
                communityService: toFixedNumber(region.normalized.communityService, 4),
                alarmDensity: toFixedNumber(region.normalized.alarmDensity, 4),
                trafficConvenience: toFixedNumber(region.normalized.trafficConvenience, 4),
                familySupport: toFixedNumber(region.normalized.familySupport, 4)
            };

            const weightedFactorScore = calculateWeightedAverage(factors, weightConfig);

            return {
                id: region.id,
                name: region.name,
                geometry: region.geometry,
                factors,
                score: toFixedNumber(weightedFactorScore, 4),
                rawCounts: {
                    elderly: region.rawCounts.elderly,
                    alarms: region.rawCounts.alarms,
                    highRiskAlarms: region.rawCounts.highRiskAlarms,
                    hospitals: region.rawCounts.hospitals,
                    communities: region.rawCounts.communities,
                    familySupport: region.rawCounts.familySupport
                },
                rawMetrics: {
                    areaKm2: toFixedNumber(region.rawMetrics.areaKm2, 4),
                    elderlyDensity: toFixedNumber(region.rawMetrics.elderlyDensity, 4),
                    alarmDensity: toFixedNumber(region.rawMetrics.alarmDensity, 4),
                    hospitalCoverage: toFixedNumber(region.rawMetrics.hospitalCoverage, 4),
                    communityService: toFixedNumber(region.rawMetrics.communityService, 4),
                    roadDensity: toFixedNumber(region.rawMetrics.roadDensity, 4)
                }
            };
        });

        const factorScoreThresholds = buildFiveLevelThresholds(
            factorsData.map(item => Number(item.score))
        );

        const sortedForRank = [...factorsData]
            .sort((a, b) => Number(b.score) - Number(a.score));
        const rankLookup = new Map(
            sortedForRank.map((item, index) => [String(item.id ?? item.name), index + 1])
        );

        const factorsWithLevel = factorsData.map(item => {
            const weightedScore = clamp01(toFiniteNumber(item.score, 0));
            const weightedLevel = classifyScoreToLevel(weightedScore, factorScoreThresholds);
            const rank = rankLookup.get(String(item.id ?? item.name)) || null;

            return {
                ...item,
                weightedScore: toFixedNumber(weightedScore, 4),
                weightedLevel,
                weightedLevelLabel: `${weightedLevel}级`,
                rank
            };
        });

        const boundaryMask = await fetchBoundaryMaskSummary();

        res.json({
            success: true,
            data: factorsWithLevel,
            meta: {
                weightConfig: normalizeWeights(weightConfig, DEFAULT_FACTOR_WEIGHTS),
                scoreThresholds: {
                    l1: toFixedNumber(factorScoreThresholds.l1, 4),
                    l2: toFixedNumber(factorScoreThresholds.l2, 4),
                    l3: toFixedNumber(factorScoreThresholds.l3, 4),
                    l4: toFixedNumber(factorScoreThresholds.l4, 4)
                },
                topRegions: sortedForRank.slice(0, 10).map(item => ({
                    id: item.id,
                    name: item.name,
                    score: toFixedNumber(item.score, 4)
                })),
                boundaryMask
            }
        });
    } catch (err) {
        console.error('Error calculating factors:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/risk-assessment', async (req, res) => {
    try {
        const weightConfig = parseWeightConfig(req.query.weights, DEFAULT_RISK_WEIGHTS);
        const baseRows = await fetchBoundarySpatialMetrics();
        const analyzed = buildBoundaryAnalysisRows(baseRows);

        const riskRows = analyzed.rows.map(region => {
            const factors = {
                elderlyDensity: region.normalized.elderlyDensity,
                highRiskEvents: region.normalized.highRiskEvents,
                alarmFrequency: region.normalized.alarmFrequency,
                hospitalAccessibility: region.normalized.hospitalCoverage,
                communityService: region.normalized.communityService,
                trafficConvenience: region.normalized.trafficConvenience,
                familySupport: region.normalized.familySupport
            };

            const score = calculateRiskScore(factors, weightConfig);

            return {
                ...region,
                factors,
                score
            };
        });

        const scoreThresholds = buildRiskScoreThresholds(riskRows.map(item => item.score));
        const shortageThresholds = {
            hospitalP25: Math.min(adaptivePercentile(
                riskRows.map(item => item.factors.hospitalAccessibility),
                0.25,
                0.4
            ), 0.55),
            communityP25: Math.min(adaptivePercentile(
                riskRows.map(item => item.factors.communityService),
                0.25,
                0.35
            ), 0.5),
            elderlyDensityP75: adaptivePercentile(
                riskRows.map(item => item.factors.elderlyDensity),
                0.75,
                0.6
            ),
            alarmFrequencyP75: adaptivePercentile(
                riskRows.map(item => item.factors.alarmFrequency),
                0.75,
                0.6
            ),
            highRiskP75: adaptivePercentile(
                riskRows.map(item => item.factors.highRiskEvents),
                0.75,
                0.5
            ),
            trafficP25: adaptivePercentile(
                riskRows.map(item => item.factors.trafficConvenience),
                0.25,
                0.35
            ),
            familyP25: Math.min(adaptivePercentile(
                riskRows.map(item => item.factors.familySupport),
                0.25,
                0.35
            ), 0.45)
        };

        const riskAssessment = riskRows.map(region => {
            const score = clamp01(region.score);

            let riskLevel = '低风险';
            let riskColor = '#4CAF50';
            if (score >= scoreThresholds.extreme) {
                riskLevel = '极高风险';
                riskColor = '#D32F2F';
            } else if (score >= scoreThresholds.high) {
                riskLevel = '高风险';
                riskColor = '#FF5722';
            } else if (score >= scoreThresholds.medium) {
                riskLevel = '中风险';
                riskColor = '#FFC107';
            }

            const shortage = [];
            if (region.factors.hospitalAccessibility <= shortageThresholds.hospitalP25) {
                shortage.push('医疗资源不足');
            }
            if (region.factors.communityService <= shortageThresholds.communityP25) {
                shortage.push('社区服务薄弱');
            }
            if (region.factors.elderlyDensity >= shortageThresholds.elderlyDensityP75) {
                shortage.push('老人密度高');
            }
            if (region.factors.alarmFrequency >= shortageThresholds.alarmFrequencyP75) {
                shortage.push('告警频发');
            }
            if (region.factors.highRiskEvents >= shortageThresholds.highRiskP75) {
                shortage.push('高风险事件占比高');
            }
            if (region.factors.trafficConvenience <= shortageThresholds.trafficP25) {
                shortage.push('交通不便');
            }
            if (region.factors.familySupport <= shortageThresholds.familyP25) {
                shortage.push('家庭支持薄弱');
            }

            return {
                id: region.id,
                name: region.name,
                geometry: region.geometry,
                score: toFixedNumber(score, 4),
                riskLevel,
                riskColor,
                factors: {
                    elderlyDensity: toFixedNumber(region.factors.elderlyDensity, 4),
                    highRiskEvents: toFixedNumber(region.factors.highRiskEvents, 4),
                    alarmFrequency: toFixedNumber(region.factors.alarmFrequency, 4),
                    hospitalAccessibility: toFixedNumber(region.factors.hospitalAccessibility, 4),
                    communityService: toFixedNumber(region.factors.communityService, 4),
                    trafficConvenience: toFixedNumber(region.factors.trafficConvenience, 4),
                    familySupport: toFixedNumber(region.factors.familySupport, 4)
                },
                shortage,
                rawCounts: {
                    elderly: region.rawCounts.elderly,
                    highRiskEvents: region.rawCounts.highRiskAlarms,
                    alarms: region.rawCounts.alarms,
                    hospitals: region.rawCounts.hospitals,
                    communities: region.rawCounts.communities,
                    familyMembers: region.rawCounts.familySupport,
                    roadLengthKm: toFixedNumber(region.rawMetrics.roadLengthKm, 4),
                    roadDensity: toFixedNumber(region.rawMetrics.roadDensity, 4)
                }
            };
        });

        const boundaryMask = await fetchBoundaryMaskSummary();
        res.json({
            success: true,
            data: riskAssessment,
            meta: {
                weightConfig: normalizeWeights(weightConfig, DEFAULT_RISK_WEIGHTS),
                scoreThresholds: {
                    extreme: toFixedNumber(scoreThresholds.extreme, 4),
                    high: toFixedNumber(scoreThresholds.high, 4),
                    medium: toFixedNumber(scoreThresholds.medium, 4)
                },
                boundaryMask
            }
        });
    } catch (err) {
        console.error('Error performing risk assessment:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/shortage-analysis', async (req, res) => {
    try {
        const baseRows = await fetchBoundarySpatialMetrics();
        const analyzed = buildBoundaryAnalysisRows(baseRows);
        
        let customThresholds = {};
        if (req.query.thresholds) {
            try {
                customThresholds = JSON.parse(req.query.thresholds);
            } catch (e) {
                console.warn('Invalid thresholds format, using defaults');
                customThresholds = {};
            }
        }

        const elderlyPerHospitalValues = analyzed.rows
            .map(item => item.rawMetrics.elderlyPerHospital)
            .filter(Number.isFinite);
        const elderlyPerCommunityValues = analyzed.rows
            .map(item => item.rawMetrics.elderlyPerCommunity)
            .filter(Number.isFinite);

        const defaultThresholds = {
            elderlyPerHospitalP75: adaptivePercentile(elderlyPerHospitalValues, 0.75, 100),
            elderlyPerHospitalP90: adaptivePercentile(elderlyPerHospitalValues, 0.9, 180),
            elderlyPerCommunityP75: adaptivePercentile(elderlyPerCommunityValues, 0.75, 350),
            elderlyPerCommunityP90: adaptivePercentile(elderlyPerCommunityValues, 0.9, 600),
            alarmRateP75: adaptivePercentile(
                analyzed.rows.map(item => item.rawMetrics.alarmRate),
                0.75,
                0.18
            ),
            alarmRateP90: adaptivePercentile(
                analyzed.rows.map(item => item.rawMetrics.alarmRate),
                0.9,
                0.28
            ),
            highRiskRatioP75: adaptivePercentile(
                analyzed.rows.map(item => item.rawMetrics.highRiskRatio),
                0.75,
                0.4
            ),
            highRiskRatioP90: adaptivePercentile(
                analyzed.rows.map(item => item.rawMetrics.highRiskRatio),
                0.9,
                0.6
            ),
            roadDensityP25: adaptivePercentile(
                analyzed.rows.map(item => item.rawMetrics.roadDensity),
                0.25,
                1.2
            ),
            roadDensityP10: adaptivePercentile(
                analyzed.rows.map(item => item.rawMetrics.roadDensity),
                0.1,
                0.6
            ),
            familySupportP25: Math.min(adaptivePercentile(
                analyzed.rows.map(item => item.rawMetrics.familySupportRatio),
                0.25,
                0.35
            ), 0.45),
            familySupportP10: Math.min(adaptivePercentile(
                analyzed.rows.map(item => item.rawMetrics.familySupportRatio),
                0.1,
                0.2
            ), 0.25),
            elderlyDensityP75: adaptivePercentile(
                analyzed.rows.map(item => item.rawMetrics.elderlyDensity),
                0.75,
                120
            ),
            elderlyDensityP90: adaptivePercentile(
                analyzed.rows.map(item => item.rawMetrics.elderlyDensity),
                0.9,
                180
            )
        };

        const thresholds = { ...defaultThresholds, ...customThresholds };

        const shortageRegions = analyzed.rows
            .map(region => {
                const shortage = [];
                const detailedShortage = [];
                const elderlyCount = region.rawCounts.elderly;

                const addShortage = (label, detail) => {
                    shortage.push(label);
                    detailedShortage.push(detail);
                };

                if (elderlyCount > 0) {
                    if (region.rawCounts.hospitals === 0) {
                        addShortage('医疗资源不足', {
                            type: '医疗资源',
                            severity: '严重',
                            description: '区域内缺少医院点位',
                            recommendation: '优先引入医疗服务站或建立巡诊点位'
                        });
                    } else if (
                        Number.isFinite(region.rawMetrics.elderlyPerHospital) &&
                        region.rawMetrics.elderlyPerHospital >= thresholds.elderlyPerHospitalP75
                    ) {
                        addShortage('医疗资源不足', {
                            type: '医疗资源',
                            severity: region.rawMetrics.elderlyPerHospital >= thresholds.elderlyPerHospitalP90 ? '严重' : '中度',
                            description: `每${region.rawMetrics.elderlyPerHospital.toFixed(0)}位老人对应1家医院`,
                            recommendation: '优化医疗点位布局并提升基层诊疗覆盖'
                        });
                    }

                    if (region.rawCounts.communities === 0) {
                        addShortage('社区服务薄弱', {
                            type: '社区服务',
                            severity: '严重',
                            description: '区域内缺少社区服务点位',
                            recommendation: '补齐社区服务中心并增加养老服务供给'
                        });
                    } else if (
                        Number.isFinite(region.rawMetrics.elderlyPerCommunity) &&
                        region.rawMetrics.elderlyPerCommunity >= thresholds.elderlyPerCommunityP75
                    ) {
                        addShortage('社区服务薄弱', {
                            type: '社区服务',
                            severity: region.rawMetrics.elderlyPerCommunity >= thresholds.elderlyPerCommunityP90 ? '严重' : '中度',
                            description: `每${region.rawMetrics.elderlyPerCommunity.toFixed(0)}位老人对应1个社区服务点`,
                            recommendation: '扩容日间照料与居家上门服务能力'
                        });
                    }

                    if (region.rawMetrics.alarmRate >= thresholds.alarmRateP75 && region.rawCounts.alarms > 0) {
                        addShortage('告警频发', {
                            type: '安全告警',
                            severity: region.rawMetrics.alarmRate >= thresholds.alarmRateP90 ? '严重' : '中度',
                            description: `近30天人均告警率 ${(region.rawMetrics.alarmRate * 100).toFixed(1)}%`,
                            recommendation: '加强重点人群巡访与设备巡检频次'
                        });
                    }

                    if (region.rawMetrics.highRiskRatio >= thresholds.highRiskRatioP75 && region.rawCounts.highRiskAlarms > 0) {
                        addShortage('高风险事件占比高', {
                            type: '高风险事件',
                            severity: region.rawMetrics.highRiskRatio >= thresholds.highRiskRatioP90 ? '严重' : '中度',
                            description: `高风险告警占比 ${(region.rawMetrics.highRiskRatio * 100).toFixed(1)}%`,
                            recommendation: '建立高风险老人一对一干预与预案联动'
                        });
                    }

                    if (region.rawMetrics.familySupportRatio <= thresholds.familySupportP25) {
                        addShortage('家庭支持薄弱', {
                            type: '家庭支持',
                            severity: region.rawMetrics.familySupportRatio <= thresholds.familySupportP10 ? '严重' : '中度',
                            description: `家庭支持覆盖率 ${(region.rawMetrics.familySupportRatio * 100).toFixed(1)}%`,
                            recommendation: '引入邻里互助与志愿者服务补充家庭照护'
                        });
                    }

                    if (region.rawMetrics.elderlyDensity >= thresholds.elderlyDensityP75) {
                        addShortage('老人密度高', {
                            type: '人口结构',
                            severity: region.rawMetrics.elderlyDensity >= thresholds.elderlyDensityP90 ? '严重' : '中度',
                            description: `老人密度 ${region.rawMetrics.elderlyDensity.toFixed(1)} 人/平方公里`,
                            recommendation: '按高龄密集区优先增配养老资源与应急力量'
                        });
                    }
                }

                if (region.rawMetrics.roadDensity <= thresholds.roadDensityP25) {
                    addShortage('交通不便', {
                        type: '交通便利度',
                        severity: region.rawMetrics.roadDensity <= thresholds.roadDensityP10 ? '严重' : '中度',
                        description: `路网密度 ${region.rawMetrics.roadDensity.toFixed(2)} km/平方公里`,
                        recommendation: '优化道路可达性并配置助老接驳能力'
                    });
                }

                if (!shortage.length) {
                    return null;
                }

                const severeCount = detailedShortage.filter(item => item.severity === '严重').length;
                let priority = '低';
                if (shortage.length >= 4 || severeCount >= 2) {
                    priority = '高';
                } else if (shortage.length >= 2 || severeCount >= 1) {
                    priority = '中';
                }

                return {
                    id: region.id,
                    name: region.name,
                    geometry: region.geometry,
                    shortage,
                    priority,
                    detailedShortage,
                    metrics: {
                        elderlyCount: region.rawCounts.elderly,
                        highRiskCount: region.rawCounts.highRiskAlarms,
                        alarmCount: region.rawCounts.alarms,
                        hospitalCount: region.rawCounts.hospitals,
                        communityCount: region.rawCounts.communities,
                        familyCount: region.rawCounts.familySupport,
                        roadDensity: toFixedNumber(region.rawMetrics.roadDensity, 4),
                        elderlyDensity: toFixedNumber(region.rawMetrics.elderlyDensity, 4),
                        highRiskRatio: toFixedNumber(region.rawMetrics.highRiskRatio, 4),
                        alarmRate: toFixedNumber(region.rawMetrics.alarmRate, 4),
                        elderlyPerHospital: toOptionalFixed(region.rawMetrics.elderlyPerHospital, 1),
                        elderlyPerCommunity: toOptionalFixed(region.rawMetrics.elderlyPerCommunity, 1),
                        trafficConvenience: toFixedNumber(region.normalized.trafficConvenience, 4),
                        familySupportRatio: toFixedNumber(region.rawMetrics.familySupportRatio, 4)
                    }
                };
            })
            .filter(Boolean);

        const shortageStats = {
            医疗资源不足: 0,
            社区服务薄弱: 0,
            告警频发: 0,
            高风险事件占比高: 0,
            交通不便: 0,
            家庭支持薄弱: 0,
            老人密度高: 0
        };

        shortageRegions.forEach(region => {
            region.shortage.forEach(item => {
                if (Object.prototype.hasOwnProperty.call(shortageStats, item)) {
                    shortageStats[item] += 1;
                }
            });
        });

        shortageRegions.sort((a, b) => {
            const priorityOrder = { 高: 0, 中: 1, 低: 2 };
            if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
                return priorityOrder[a.priority] - priorityOrder[b.priority];
            }
            if (b.shortage.length !== a.shortage.length) {
                return b.shortage.length - a.shortage.length;
            }
            return (b.metrics?.elderlyCount || 0) - (a.metrics?.elderlyCount || 0);
        });

        res.json({
            success: true,
            data: {
                shortageRegions,
                shortageStats,
                totalRegions: shortageRegions.length,
                highPriorityRegions: shortageRegions.filter(region => region.priority === '高').length,
                mediumPriorityRegions: shortageRegions.filter(region => region.priority === '中').length,
                lowPriorityRegions: shortageRegions.filter(region => region.priority === '低').length
            },
            meta: {
                boundaryMask: await fetchBoundaryMaskSummary()
            }
        });
    } catch (err) {
        console.error('Error performing shortage analysis:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/spatial-data', async (req, res) => {
    try {
        const boundaryScopeCte = buildBoundaryScopeCteSql();
        const boundaryMask = await fetchBoundaryMaskSummary();

        const dataKey = 'spatial_data_full';
        let rawData = queryCache.get(dataKey);
        if (rawData && rawData.expires > Date.now()) {
            return res.json({ success: true, data: rawData.data, meta: { boundaryMask } });
        }

        const [boundariesResult, elderlyResult, facilitiesResult, hospitalsResult, communitiesResult, alarmsResult] = await Promise.all([
            db.query(`
                WITH valid_boundaries AS (
                    SELECT
                        b.id,
                        b.name,
                        b.lng,
                        b.lat,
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
                )
                SELECT
                    id,
                    name,
                    ST_AsGeoJSON(geom) AS geom,
                    COALESCE(lng, ST_X(ST_PointOnSurface(geom)))::double precision AS lng,
                    COALESCE(lat, ST_Y(ST_PointOnSurface(geom)))::double precision AS lat
                FROM valid_boundaries
                WHERE geom IS NOT NULL
                ORDER BY id
            `),
                        db.query(`
                ${boundaryScopeCte},
                valid_elderly AS (
                    SELECT
                        e.id,
                        e.name,
                        e.phone,
                        e.alarm_level,
                        COALESCE(e.geom, ST_SetSRID(ST_MakePoint(e.lng, e.lat), 4326)) AS point_geom
                    FROM elderly e
                    WHERE e.geom IS NOT NULL OR (e.lng IS NOT NULL AND e.lat IS NOT NULL)
                )
                SELECT
                    ve.id,
                    ve.name,
                    ve.phone,
                    ve.alarm_level,
                    CASE
                        WHEN LOWER(COALESCE(ve.alarm_level, '')) LIKE '%high%'
                          OR LOWER(COALESCE(ve.alarm_level, '')) LIKE '%critical%'
                          OR LOWER(COALESCE(ve.alarm_level, '')) LIKE '%major%'
                          OR LOWER(COALESCE(ve.alarm_level, '')) LIKE '%red%'
                          OR LOWER(COALESCE(ve.alarm_level, '')) LIKE '%orange%'
                        THEN '高'
                        WHEN LOWER(COALESCE(ve.alarm_level, '')) LIKE '%medium%'
                          OR LOWER(COALESCE(ve.alarm_level, '')) LIKE '%moderate%'
                          OR LOWER(COALESCE(ve.alarm_level, '')) LIKE '%yellow%'
                        THEN '中'
                        ELSE '低'
                    END AS risk_level,
                    ST_X(ve.point_geom)::double precision AS lng,
                    ST_Y(ve.point_geom)::double precision AS lat,
                    ST_AsGeoJSON(ve.point_geom) AS geom
                FROM valid_elderly ve
                LEFT JOIN boundary_mask bm ON TRUE
                WHERE bm.geom IS NULL OR ST_Covers(bm.geom, ve.point_geom)
                ORDER BY ve.id
            `),
            db.query(`
                ${boundaryScopeCte},
                valid_facilities AS (
                    SELECT
                        f.id,
                        f.name,
                        f.type,
                        NULL::text AS status,
                        f.address,
                        COALESCE(f.geom, ST_SetSRID(ST_MakePoint(f.lng, f.lat), 4326)) AS point_geom
                    FROM facilities f
                    WHERE f.geom IS NOT NULL OR (f.lng IS NOT NULL AND f.lat IS NOT NULL)
                )
                SELECT
                    vf.id,
                    vf.name,
                    vf.type,
                    vf.status,
                    vf.address,
                    ST_X(vf.point_geom)::double precision AS lng,
                    ST_Y(vf.point_geom)::double precision AS lat,
                    ST_AsGeoJSON(vf.point_geom) AS geom
                FROM valid_facilities vf
                LEFT JOIN boundary_mask bm ON TRUE
                WHERE bm.geom IS NULL OR ST_Covers(bm.geom, vf.point_geom)
                ORDER BY vf.id
            `),
            db.query(`
                ${boundaryScopeCte},
                valid_hospitals AS (
                    SELECT
                        h.id,
                        h.name,
                        h.address,
                        COALESCE(h.geom, ST_SetSRID(ST_MakePoint(h.lng, h.lat), 4326)) AS point_geom
                    FROM hospitals h
                    WHERE h.geom IS NOT NULL OR (h.lng IS NOT NULL AND h.lat IS NOT NULL)
                )
                SELECT
                    vh.id,
                    vh.name,
                    vh.address,
                    ST_X(vh.point_geom)::double precision AS lng,
                    ST_Y(vh.point_geom)::double precision AS lat,
                    ST_AsGeoJSON(vh.point_geom) AS geom
                FROM valid_hospitals vh
                LEFT JOIN boundary_mask bm ON TRUE
                WHERE bm.geom IS NULL OR ST_Covers(bm.geom, vh.point_geom)
                ORDER BY vh.id
            `),
            db.query(`
                ${boundaryScopeCte},
                valid_communities AS (
                    SELECT
                        c.id,
                        c.name,
                        c.address,
                        COALESCE(c.geom, ST_SetSRID(ST_MakePoint(c.lng, c.lat), 4326)) AS point_geom
                    FROM communities c
                    WHERE c.geom IS NOT NULL OR (c.lng IS NOT NULL AND c.lat IS NOT NULL)
                )
                SELECT
                    vc.id,
                    vc.name,
                    vc.address,
                    ST_X(vc.point_geom)::double precision AS lng,
                    ST_Y(vc.point_geom)::double precision AS lat,
                    ST_AsGeoJSON(vc.point_geom) AS geom
                FROM valid_communities vc
                LEFT JOIN boundary_mask bm ON TRUE
                WHERE bm.geom IS NULL OR ST_Covers(bm.geom, vc.point_geom)
                ORDER BY vc.id
            `),
            db.query(`
                ${boundaryScopeCte},
                valid_alarms AS (
                    SELECT
                        a.id,
                        a.name,
                        a.type,
                        a.level,
                        a.trigger_time,
                        COALESCE(a.geom, ST_SetSRID(ST_MakePoint(a.lng, a.lat), 4326)) AS point_geom
                    FROM alarm_records a
                    WHERE (a.geom IS NOT NULL OR (a.lng IS NOT NULL AND a.lat IS NOT NULL))
                      AND a.trigger_time >= NOW() - INTERVAL '30 days'
                )
                SELECT
                    va.id,
                    va.name,
                    va.type,
                    va.level,
                    va.trigger_time,
                    ST_X(va.point_geom)::double precision AS lng,
                    ST_Y(va.point_geom)::double precision AS lat,
                    ST_AsGeoJSON(va.point_geom) AS geom
                FROM valid_alarms va
                LEFT JOIN boundary_mask bm ON TRUE
                WHERE bm.geom IS NULL OR ST_Covers(bm.geom, va.point_geom)
                ORDER BY va.trigger_time DESC
            `)
        ]);

        const payload = {
            data: {
                boundaries: boundariesResult.rows.map(row => ({
                    id: row.id,
                    name: row.name,
                    geometry: parseGeoJSON(row.geom),
                    lng: toFiniteNumber(row.lng, null),
                    lat: toFiniteNumber(row.lat, null)
                })),
                elderly: elderlyResult.rows.map(row => ({
                    id: row.id,
                    name: row.name,
                    phone: row.phone,
                    alarm_level: row.alarm_level,
                    risk_level: row.risk_level,
                    geometry: parseGeoJSON(row.geom),
                    lng: toFiniteNumber(row.lng, null),
                    lat: toFiniteNumber(row.lat, null)
                })),
                facilities: facilitiesResult.rows.map(row => ({
                    id: row.id,
                    name: row.name,
                    type: row.type,
                    status: row.status,
                    address: row.address,
                    geometry: parseGeoJSON(row.geom),
                    lng: toFiniteNumber(row.lng, null),
                    lat: toFiniteNumber(row.lat, null)
                })),
                hospitals: hospitalsResult.rows.map(row => ({
                    id: row.id,
                    name: row.name,
                    geometry: parseGeoJSON(row.geom),
                    lng: toFiniteNumber(row.lng, null),
                    lat: toFiniteNumber(row.lat, null),
                    address: row.address
                })),
                communities: communitiesResult.rows.map(row => ({
                    id: row.id,
                    name: row.name,
                    geometry: parseGeoJSON(row.geom),
                    lng: toFiniteNumber(row.lng, null),
                    lat: toFiniteNumber(row.lat, null),
                    address: row.address
                })),
                alarms: alarmsResult.rows.map(row => ({
                    id: row.id,
                    name: row.name,
                    type: row.type,
                    geometry: parseGeoJSON(row.geom),
                    lng: toFiniteNumber(row.lng, null),
                    lat: toFiniteNumber(row.lat, null),
                    alarmLevel: row.level,
                    triggerTime: row.trigger_time
                }))
            },
            meta: {
                boundaryMask
            }
        };

        queryCache.set(dataKey, { data: payload, expires: Date.now() + 60000 }); // cache for 60s

        res.json({
            success: true,
            data: payload.data,
            meta: payload.meta
        });
    } catch (err) {
        console.error('Error fetching spatial data:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

function buildBoundaryScopeCteSql() {
    return `
        WITH valid_boundaries AS (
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
        boundary_mask AS (
            SELECT ST_UnaryUnion(ST_Collect(vb.geom)) AS geom
            FROM valid_boundaries vb
            WHERE vb.geom IS NOT NULL
        )
    `;
}

async function fetchBoundaryMaskSummary() {
    return withCache('boundary_mask_summary', 300, async () => {
        const result = await db.query(`
            ${buildBoundaryScopeCteSql()}
            SELECT
                ST_AsGeoJSON(bm.geom) AS mask_geojson,
                ST_XMin(ST_Envelope(bm.geom))::double precision AS min_lng,
                ST_YMin(ST_Envelope(bm.geom))::double precision AS min_lat,
                ST_XMax(ST_Envelope(bm.geom))::double precision AS max_lng,
                ST_YMax(ST_Envelope(bm.geom))::double precision AS max_lat
            FROM boundary_mask bm
            WHERE bm.geom IS NOT NULL
            LIMIT 1
        `);

        if (!result.rows.length) {
            return null;
        }

        const row = result.rows[0];
        return {
            geometry: parseGeoJSON(row.mask_geojson),
            bbox: [
                toFiniteNumber(row.min_lng, null),
                toFiniteNumber(row.min_lat, null),
                toFiniteNumber(row.max_lng, null),
                toFiniteNumber(row.max_lat, null)
            ],
            source: 'database.boundaries'
        };
    });
}





async function fetchBoundarySpatialMetrics() {
    return withCache('boundary_spatial_metrics', 120, async () => {
        const result = await db.query(`
        WITH valid_boundaries AS (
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
        valid_communities AS (
            SELECT
                c.id,
                COALESCE(c.geom, ST_SetSRID(ST_MakePoint(c.lng, c.lat), 4326)) AS geom
            FROM communities c
            WHERE c.geom IS NOT NULL OR (c.lng IS NOT NULL AND c.lat IS NOT NULL)
        ),
        alarm_points AS (
            SELECT
                COALESCE(a.geom, ST_SetSRID(ST_MakePoint(a.lng, a.lat), 4326)) AS geom,
                a.level,
                a.trigger_time
            FROM alarm_records a
            WHERE (a.geom IS NOT NULL OR (a.lng IS NOT NULL AND a.lat IS NOT NULL))
              AND a.trigger_time >= NOW() - INTERVAL '30 days'
        ),
        elderly_in_boundary AS (
            SELECT
                vb.id AS boundary_id,
                ve.id AS elderly_id,
                ve.geom AS elderly_geom
            FROM valid_boundaries vb
            LEFT JOIN valid_elderly ve
                ON vb.geom IS NOT NULL
               AND ST_Covers(vb.geom, ve.geom)
        ),
        elderly_nearest AS (
            SELECT
                eib.boundary_id,
                eib.elderly_id,
                nearest_h.distance_m AS nearest_hospital_distance,
                nearest_c.distance_m AS nearest_community_distance,
                COALESCE(fm.has_family, 0) AS has_family
            FROM elderly_in_boundary eib
            LEFT JOIN LATERAL (
                SELECT ST_Distance(eib.elderly_geom::geography, h.geom::geography) AS distance_m
                FROM valid_hospitals h
                WHERE eib.elderly_geom IS NOT NULL
                ORDER BY eib.elderly_geom <-> h.geom
                LIMIT 1
            ) nearest_h ON eib.elderly_id IS NOT NULL
            LEFT JOIN LATERAL (
                SELECT ST_Distance(eib.elderly_geom::geography, c.geom::geography) AS distance_m
                FROM valid_communities c
                WHERE eib.elderly_geom IS NOT NULL
                ORDER BY eib.elderly_geom <-> c.geom
                LIMIT 1
            ) nearest_c ON eib.elderly_id IS NOT NULL
            LEFT JOIN LATERAL (
                SELECT 1 AS has_family
                FROM family_members fm
                WHERE fm.elderly_id = eib.elderly_id
                LIMIT 1
            ) fm ON eib.elderly_id IS NOT NULL
        ),
        elderly_stats AS (
            SELECT
                eib.boundary_id,
                COUNT(eib.elderly_id)::int AS elderly_count,
                COUNT(*) FILTER (
                    WHERE eib.elderly_id IS NOT NULL
                      AND en.nearest_hospital_distance <= 3000
                )::int AS elderly_with_hospital_access,
                COUNT(*) FILTER (
                    WHERE eib.elderly_id IS NOT NULL
                      AND en.nearest_community_distance <= 1500
                )::int AS elderly_with_community_access,
                COUNT(*) FILTER (
                    WHERE eib.elderly_id IS NOT NULL
                      AND en.has_family = 1
                )::int AS elderly_with_family_support,
                AVG(en.nearest_hospital_distance) FILTER (
                    WHERE eib.elderly_id IS NOT NULL
                      AND en.nearest_hospital_distance IS NOT NULL
                )::double precision AS avg_hospital_distance,
                AVG(en.nearest_community_distance) FILTER (
                    WHERE eib.elderly_id IS NOT NULL
                      AND en.nearest_community_distance IS NOT NULL
                )::double precision AS avg_community_distance
            FROM elderly_in_boundary eib
            LEFT JOIN elderly_nearest en
                ON en.boundary_id = eib.boundary_id
               AND en.elderly_id = eib.elderly_id
            GROUP BY eib.boundary_id
        ),
        hospital_counts AS (
            SELECT
                vb.id AS boundary_id,
                COUNT(h.id)::int AS hospital_count
            FROM valid_boundaries vb
            LEFT JOIN valid_hospitals h
                ON vb.geom IS NOT NULL
               AND ST_Covers(vb.geom, h.geom)
            GROUP BY vb.id
        ),
        community_counts AS (
            SELECT
                vb.id AS boundary_id,
                COUNT(c.id)::int AS community_count
            FROM valid_boundaries vb
            LEFT JOIN valid_communities c
                ON vb.geom IS NOT NULL
               AND ST_Covers(vb.geom, c.geom)
            GROUP BY vb.id
        ),
        alarm_stats AS (
            SELECT
                vb.id AS boundary_id,
                COUNT(ap.geom)::int AS alarm_count,
                COUNT(*) FILTER (
                    WHERE ap.level IS NOT NULL
                      AND (
                          LOWER(ap.level) LIKE '%high%'
                          OR LOWER(ap.level) LIKE '%critical%'
                          OR LOWER(ap.level) LIKE '%major%'
                          OR LOWER(ap.level) LIKE '%red%'
                          OR LOWER(ap.level) LIKE '%orange%'
                          OR LOWER(ap.level) LIKE '%urgent%'
                          OR LOWER(ap.level) LIKE '%severe%'
                      )
                )::int AS high_risk_alarm_count
            FROM valid_boundaries vb
            LEFT JOIN alarm_points ap
                ON vb.geom IS NOT NULL
               AND ST_Covers(vb.geom, ap.geom)
            GROUP BY vb.id
        ),
        road_stats AS (
            SELECT
                vb.id AS boundary_id,
                COALESCE(
                    SUM(
                        ST_Length(
                            ST_CollectionExtract(
                                ST_MakeValid(ST_Intersection(r.geom, vb.geom)),
                                2
                            )::geography
                        )
                    ),
                    0
                ) / 1000.0 AS road_length_km
            FROM valid_boundaries vb
            LEFT JOIN roads r
                ON vb.geom IS NOT NULL
               AND r.geom IS NOT NULL
               AND r.geom && vb.geom
               AND ST_Intersects(r.geom, vb.geom)
            GROUP BY vb.id
        )
        SELECT
            vb.id,
            vb.name,
            ST_AsGeoJSON(vb.geom) AS geom,
            COALESCE(ST_Area(vb.geom::geography), 0)::double precision AS area_m2,
            COALESCE(es.elderly_count, 0)::int AS elderly_count,
            COALESCE(al.alarm_count, 0)::int AS alarm_count,
            COALESCE(al.high_risk_alarm_count, 0)::int AS high_risk_alarm_count,
            COALESCE(hc.hospital_count, 0)::int AS hospital_count,
            COALESCE(cc.community_count, 0)::int AS community_count,
            COALESCE(es.elderly_with_family_support, 0)::int AS family_count,
            COALESCE(es.elderly_with_hospital_access, 0)::int AS elderly_with_hospital_access,
            COALESCE(es.elderly_with_community_access, 0)::int AS elderly_with_community_access,
            COALESCE(es.avg_hospital_distance, 0)::double precision AS avg_hospital_distance,
            COALESCE(es.avg_community_distance, 0)::double precision AS avg_community_distance,
            COALESCE(rs.road_length_km, 0)::double precision AS road_length_km,
            CASE
                WHEN COALESCE(ST_Area(vb.geom::geography), 0) > 0
                    THEN (COALESCE(rs.road_length_km, 0) / (ST_Area(vb.geom::geography) / 1000000.0))
                ELSE 0
            END::double precision AS road_density
        FROM valid_boundaries vb
        LEFT JOIN elderly_stats es ON es.boundary_id = vb.id
        LEFT JOIN hospital_counts hc ON hc.boundary_id = vb.id
        LEFT JOIN community_counts cc ON cc.boundary_id = vb.id
        LEFT JOIN alarm_stats al ON al.boundary_id = vb.id
        LEFT JOIN road_stats rs ON rs.boundary_id = vb.id
        ORDER BY vb.id
    `);

        return result.rows;
    });
}

function buildBoundaryAnalysisRows(rows) {
    const mapped = rows.map(row => {
        const areaM2 = Math.max(toFiniteNumber(row.area_m2, 0), 0);
        const areaKm2 = areaM2 > 0 ? areaM2 / 1000000 : 0;

        const elderlyCount = toFiniteNumber(row.elderly_count, 0);
        const alarmCount = toFiniteNumber(row.alarm_count, 0);
        const highRiskAlarmCount = toFiniteNumber(row.high_risk_alarm_count, 0);
        const hospitalCount = toFiniteNumber(row.hospital_count, 0);
        const communityCount = toFiniteNumber(row.community_count, 0);
        const familySupportCount = toFiniteNumber(row.family_count, 0);
        const elderlyWithHospitalAccess = toFiniteNumber(row.elderly_with_hospital_access, 0);
        const elderlyWithCommunityAccess = toFiniteNumber(row.elderly_with_community_access, 0);
        const roadLengthKm = Math.max(toFiniteNumber(row.road_length_km, 0), 0);
        const roadDensity = Math.max(toFiniteNumber(row.road_density, 0), 0);

        const elderlyDensity = areaKm2 > 0 ? elderlyCount / areaKm2 : 0;
        const alarmDensity = areaKm2 > 0 ? alarmCount / areaKm2 : 0;
        const hospitalCoverage = safeRatio(elderlyWithHospitalAccess, elderlyCount);
        const communityService = safeRatio(elderlyWithCommunityAccess, elderlyCount);
        const alarmRate = safeRatio(alarmCount, elderlyCount);
        const highRiskRatio = safeRatio(highRiskAlarmCount, alarmCount);
        const familySupportRatio = safeRatio(familySupportCount, elderlyCount);

        return {
            id: row.id,
            name: row.name,
            geometry: parseGeoJSON(row.geom),
            rawCounts: {
                elderly: elderlyCount,
                alarms: alarmCount,
                highRiskAlarms: highRiskAlarmCount,
                hospitals: hospitalCount,
                communities: communityCount,
                familySupport: familySupportCount
            },
            rawMetrics: {
                areaKm2,
                elderlyDensity,
                alarmDensity,
                hospitalCoverage,
                communityService,
                alarmRate,
                highRiskRatio,
                familySupportRatio,
                roadLengthKm,
                roadDensity,
                avgHospitalDistance: Math.max(toFiniteNumber(row.avg_hospital_distance, 0), 0),
                avgCommunityDistance: Math.max(toFiniteNumber(row.avg_community_distance, 0), 0),
                elderlyPerHospital: hospitalCount > 0 ? elderlyCount / hospitalCount : null,
                elderlyPerCommunity: communityCount > 0 ? elderlyCount / communityCount : null
            }
        };
    });

    const elderlyDensityRange = buildRange(mapped.map(item => item.rawMetrics.elderlyDensity));
    const alarmDensityRange = buildRange(mapped.map(item => item.rawMetrics.alarmDensity));
    const alarmRateRange = buildRange(mapped.map(item => item.rawMetrics.alarmRate));
    const roadDensityRange = buildRange(mapped.map(item => item.rawMetrics.roadDensity));

    const normalizedRows = mapped.map(item => ({
        ...item,
        normalized: {
            elderlyDensity: normalizeByRange(item.rawMetrics.elderlyDensity, elderlyDensityRange),
            alarmDensity: normalizeByRange(item.rawMetrics.alarmDensity, alarmDensityRange),
            alarmFrequency: normalizeByRange(item.rawMetrics.alarmRate, alarmRateRange),
            highRiskEvents: clamp01(item.rawMetrics.highRiskRatio),
            hospitalCoverage: clamp01(item.rawMetrics.hospitalCoverage),
            communityService: clamp01(item.rawMetrics.communityService),
            trafficConvenience: normalizeByRange(item.rawMetrics.roadDensity, roadDensityRange),
            familySupport: clamp01(item.rawMetrics.familySupportRatio)
        }
    }));

    return {
        rows: normalizedRows,
        ranges: {
            elderlyDensityRange,
            alarmDensityRange,
            alarmRateRange,
            roadDensityRange
        }
    };
}

function parseWeightConfig(weightsValue, defaults) {
    let parsed = {};
    if (weightsValue && typeof weightsValue === 'string') {
        try {
            parsed = JSON.parse(weightsValue);
        } catch (error) {
            console.warn('Invalid weights format, using defaults');
        }
    } else if (weightsValue && typeof weightsValue === 'object') {
        parsed = weightsValue;
    }

    const merged = { ...defaults };
    Object.keys(defaults).forEach(key => {
        const value = toFiniteNumber(parsed[key], NaN);
        if (Number.isFinite(value) && value >= 0) {
            merged[key] = value;
        }
    });

    return merged;
}

function calculateWeightedAverage(values, weights) {
    const keys = Object.keys(values);
    let weightedSum = 0;
    let totalWeight = 0;

    keys.forEach(key => {
        const metricValue = clamp01(toFiniteNumber(values[key], 0));
        const weight = Math.max(toFiniteNumber(weights[key], 0), 0);
        weightedSum += metricValue * weight;
        totalWeight += weight;
    });

    if (totalWeight <= 0) {
        return keys.length > 0 ? weightedSum / keys.length : 0;
    }

    return weightedSum / totalWeight;
}

function calculateRiskScore(factors, weights) {
    const normalizedWeights = normalizeWeights(weights, DEFAULT_RISK_WEIGHTS);
    return clamp01(
        normalizedWeights.elderlyDensity * factors.elderlyDensity +
        normalizedWeights.highRiskEvents * factors.highRiskEvents +
        normalizedWeights.alarmFrequency * factors.alarmFrequency +
        normalizedWeights.hospitalAccessibility * (1 - factors.hospitalAccessibility) +
        normalizedWeights.communityService * (1 - factors.communityService) +
        normalizedWeights.trafficConvenience * (1 - factors.trafficConvenience) +
        normalizedWeights.familySupport * (1 - factors.familySupport)
    );
}

function normalizeWeights(weights, fallback) {
    const merged = parseWeightConfig(weights, fallback);
    const keys = Object.keys(merged);
    const totalWeight = keys.reduce((sum, key) => sum + Math.max(toFiniteNumber(merged[key], 0), 0), 0);

    if (totalWeight <= 0) {
        const even = 1 / keys.length;
        return keys.reduce((acc, key) => {
            acc[key] = even;
            return acc;
        }, {});
    }

    return keys.reduce((acc, key) => {
        acc[key] = Math.max(toFiniteNumber(merged[key], 0), 0) / totalWeight;
        return acc;
    }, {});
}

function buildFiveLevelThresholds(scores) {
    const cleanScores = scores.filter(Number.isFinite);
    if (cleanScores.length === 0) {
        return { l1: 0.2, l2: 0.4, l3: 0.6, l4: 0.8 };
    }

    const scoreRange = buildRange(cleanScores);
    if ((scoreRange.max - scoreRange.min) < 0.05) {
        return { l1: 0.2, l2: 0.4, l3: 0.6, l4: 0.8 };
    }

    const l1 = clamp01(percentile(cleanScores, 0.2, 0.2));
    const l2 = clamp01(Math.max(percentile(cleanScores, 0.4, 0.4), l1 + 0.02));
    const l3 = clamp01(Math.max(percentile(cleanScores, 0.6, 0.6), l2 + 0.02));
    const l4 = clamp01(Math.max(percentile(cleanScores, 0.8, 0.8), l3 + 0.02));

    return { l1, l2, l3, l4 };
}

function classifyScoreToLevel(score, thresholds) {
    const value = clamp01(score);
    if (value <= toFiniteNumber(thresholds?.l1, 0.2)) return 1;
    if (value <= toFiniteNumber(thresholds?.l2, 0.4)) return 2;
    if (value <= toFiniteNumber(thresholds?.l3, 0.6)) return 3;
    if (value <= toFiniteNumber(thresholds?.l4, 0.8)) return 4;
    return 5;
}

function buildRiskScoreThresholds(scores) {
    const cleanScores = scores.filter(Number.isFinite);
    if (cleanScores.length === 0) {
        return { extreme: 0.8, high: 0.6, medium: 0.4 };
    }

    const scoreRange = buildRange(cleanScores);
    if ((scoreRange.max - scoreRange.min) < 0.12) {
        return { extreme: 0.8, high: 0.6, medium: 0.4 };
    }

    const p50 = percentile(cleanScores, 0.5, 0.5);
    const p75 = percentile(cleanScores, 0.75, 0.7);
    const p90 = percentile(cleanScores, 0.9, 0.85);

    const medium = clamp01(p50);
    const high = clamp01(Math.max(p75, medium + 0.05));
    const extreme = clamp01(Math.max(p90, high + 0.05));

    return { extreme, high, medium };
}

function parseGeoJSON(value) {
    if (!value) return null;
    if (typeof value === 'string') {
        try {
            return JSON.parse(value);
        } catch (error) {
            return null;
        }
    }
    if (typeof value === 'object') {
        return JSON.parse(JSON.stringify(value));
    }
    return null;
}

function safeRatio(numerator, denominator) {
    const numeratorValue = toFiniteNumber(numerator, 0);
    const denominatorValue = toFiniteNumber(denominator, 0);
    if (denominatorValue <= 0) return 0;
    return numeratorValue / denominatorValue;
}

function percentile(values, percent, fallback = 0) {
    const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
    if (sorted.length === 0) return fallback;
    if (sorted.length === 1) return sorted[0];

    const index = (sorted.length - 1) * clamp01(percent);
    const lower = Math.floor(index);
    const upper = Math.ceil(index);
    if (lower === upper) return sorted[lower];

    const ratio = index - lower;
    return sorted[lower] + (sorted[upper] - sorted[lower]) * ratio;
}

function adaptivePercentile(values, percent, fallback = 0, minSpread = 0.0001) {
    const finiteValues = values.filter(Number.isFinite);
    if (finiteValues.length === 0) {
        return fallback;
    }
    const range = buildRange(finiteValues);
    if ((range.max - range.min) < minSpread) {
        return fallback;
    }
    return percentile(finiteValues, percent, fallback);
}

function buildRange(values) {
    const finiteValues = values.filter(Number.isFinite);
    if (finiteValues.length === 0) {
        return { min: 0, max: 0 };
    }
    return {
        min: Math.min(...finiteValues),
        max: Math.max(...finiteValues)
    };
}

function normalizeByRange(value, range) {
    const metricValue = toFiniteNumber(value, 0);
    const min = toFiniteNumber(range?.min, 0);
    const max = toFiniteNumber(range?.max, 0);

    if (max <= min) {
        return metricValue > 0 ? 1 : 0;
    }

    return clamp01((metricValue - min) / (max - min));
}

function clamp01(value) {
    const numeric = toFiniteNumber(value, 0);
    if (numeric <= 0) return 0;
    if (numeric >= 1) return 1;
    return numeric;
}

function toFiniteNumber(value, fallback = 0) {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : fallback;
}

function toFixedNumber(value, digits = 4) {
    return Number(toFiniteNumber(value, 0).toFixed(digits));
}

function toOptionalFixed(value, digits = 1) {
    if (!Number.isFinite(value)) return null;
    return Number(value.toFixed(digits));
}

module.exports = router;



