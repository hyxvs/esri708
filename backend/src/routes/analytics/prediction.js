const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../../middleware/auth.middleware');
const {
    ensurePredictionDataLoaded,
    buildAlarmVolumePrediction,
    buildDispatchOvertimeWarnings,
    buildElderlyRiskScores24h,
    buildSpatiotemporalHotspotsPrediction,
    buildPredictionOverview
} = require('../../services/prediction.service');
const {
    readLstmAmStatus,
    trainLstmAmModel,
    inferLstmAm
} = require('../../services/lstm_am.service');

router.use(authMiddleware);

function parseBoolean(value, defaultValue = true) {
    if (value === undefined || value === null || value === '') {
        return defaultValue;
    }

    const normalized = String(value).trim().toLowerCase();
    if (['1', 'true', 'yes', 'on'].includes(normalized)) {
        return true;
    }
    if (['0', 'false', 'no', 'off'].includes(normalized)) {
        return false;
    }
    return defaultValue;
}

function parseInteger(value, defaultValue) {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : defaultValue;
}

function parseFloatNumber(value, defaultValue) {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : defaultValue;
}

function getHotspotOptions(query) {
    const gridSizeDeg = parseFloatNumber(query.gridSizeDeg, NaN);
    return {
        lookbackDays: parseInteger(query.lookbackDays, 30),
        forecastHours: parseInteger(query.forecastHours, 24),
        topNPerHour: parseInteger(query.topNPerHour, 3),
        gridSizeDeg: Number.isFinite(gridSizeDeg) ? gridSizeDeg : undefined
    };
}

async function tryInferWithLstm(task, options = {}) {
    const status = readLstmAmStatus();
    if (!status || !status.ready) {
        return null;
    }

    const result = await inferLstmAm({
        task,
        forecastHours: options.forecastHours
    });

    if (!result || result.ok === false) {
        return null;
    }

    return {
        status: result.status || status,
        alarmVolume: result.alarmVolume || null,
        dispatchOvertime: result.dispatchOvertime || null,
        elderlyRisk24h: result.elderlyRisk24h || null
    };
}

router.post('/bootstrap', async (req, res, next) => {
    try {
        const force = parseBoolean(req.body?.force, false);
        const result = await ensurePredictionDataLoaded({ force });
        res.json({
            message: force ? '预测数据已强制重建导入' : '预测数据已检查并补齐',
            ...result
        });
    } catch (err) {
        next(err);
    }
});

router.get('/lstm-am/status', async (req, res, next) => {
    try {
        const status = readLstmAmStatus();
        res.json({
            ok: true,
            modelSource: 'lstm-am',
            ...status
        });
    } catch (err) {
        next(err);
    }
});

router.post('/lstm-am/train', async (req, res, next) => {
    try {
        const autoImport = parseBoolean(req.body?.autoImport, true);
        if (autoImport) {
            await ensurePredictionDataLoaded({ force: false });
        }

        const trainResult = await trainLstmAmModel({
            epochs: req.body?.epochs,
            alarmSeqLen: req.body?.alarmSeqLen,
            dispatchSeqLen: req.body?.dispatchSeqLen,
            elderlySeqLen: req.body?.elderlySeqLen
        });

        res.json({
            ok: true,
            message: 'LSTM-AM 模型训练完成',
            ...trainResult
        });
    } catch (err) {
        next(err);
    }
});

router.get('/lstm-am/infer', async (req, res, next) => {
    try {
        const autoImport = parseBoolean(req.query.autoImport, true);
        if (autoImport) {
            await ensurePredictionDataLoaded({ force: false });
        }

        const task = typeof req.query.task === 'string' ? req.query.task : 'all';
        const forecastHours = parseInteger(req.query.forecastHours, 24);
        const inferResult = await inferLstmAm({ task, forecastHours });

        res.json({
            ...inferResult,
            modelSource: 'lstm-am'
        });
    } catch (err) {
        next(err);
    }
});

router.get('/alarm-volume', async (req, res, next) => {
    try {
        const autoImport = parseBoolean(req.query.autoImport, true);
        const useLstmAm = parseBoolean(req.query.useLstmAm, true);
        if (autoImport) {
            await ensurePredictionDataLoaded({ force: false });
        }

        if (useLstmAm) {
            try {
                const inferResult = await tryInferWithLstm('alarm-volume', {
                    forecastHours: parseInteger(req.query.forecastHours, 24)
                });
                if (inferResult && inferResult.alarmVolume) {
                    return res.json({
                        ...inferResult.alarmVolume,
                        modelSource: 'lstm-am',
                        modelStatus: inferResult.status
                    });
                }
            } catch (error) {
                console.warn('[prediction] LSTM-AM alarm infer failed, fallback to lite:', error.message);
            }
        }

        const result = await buildAlarmVolumePrediction();
        res.json({
            ...result,
            modelSource: 'lstm-am-lite',
            modelStatus: readLstmAmStatus()
        });
    } catch (err) {
        next(err);
    }
});

router.get('/dispatch-overtime', async (req, res, next) => {
    try {
        const autoImport = parseBoolean(req.query.autoImport, true);
        const useLstmAm = parseBoolean(req.query.useLstmAm, true);
        if (autoImport) {
            await ensurePredictionDataLoaded({ force: false });
        }

        if (useLstmAm) {
            try {
                const inferResult = await tryInferWithLstm('dispatch-overtime');
                if (inferResult && inferResult.dispatchOvertime) {
                    return res.json({
                        ...inferResult.dispatchOvertime,
                        modelSource: 'lstm-am',
                        modelStatus: inferResult.status
                    });
                }
            } catch (error) {
                console.warn('[prediction] LSTM-AM dispatch infer failed, fallback to lite:', error.message);
            }
        }

        const result = await buildDispatchOvertimeWarnings();
        res.json({
            ...result,
            modelSource: 'lstm-am-lite',
            modelStatus: readLstmAmStatus()
        });
    } catch (err) {
        next(err);
    }
});

router.get('/elderly-risk24h', async (req, res, next) => {
    try {
        const autoImport = parseBoolean(req.query.autoImport, true);
        const useLstmAm = parseBoolean(req.query.useLstmAm, true);
        if (autoImport) {
            await ensurePredictionDataLoaded({ force: false });
        }

        if (useLstmAm) {
            try {
                const inferResult = await tryInferWithLstm('elderly-risk24h');
                if (inferResult && inferResult.elderlyRisk24h) {
                    return res.json({
                        ...inferResult.elderlyRisk24h,
                        modelSource: 'lstm-am',
                        modelStatus: inferResult.status
                    });
                }
            } catch (error) {
                console.warn('[prediction] LSTM-AM elderly infer failed, fallback to lite:', error.message);
            }
        }

        const result = await buildElderlyRiskScores24h();
        res.json({
            ...result,
            modelSource: 'lstm-am-lite',
            modelStatus: readLstmAmStatus()
        });
    } catch (err) {
        next(err);
    }
});

router.get('/spatiotemporal-hotspots', async (req, res, next) => {
    try {
        const autoImport = parseBoolean(req.query.autoImport, true);
        if (autoImport) {
            await ensurePredictionDataLoaded({ force: false });
        }

        const result = await buildSpatiotemporalHotspotsPrediction(getHotspotOptions(req.query));
        res.json({
            ...result,
            modelSource: 'lstm-am-lite',
            modelStatus: readLstmAmStatus()
        });
    } catch (err) {
        next(err);
    }
});

router.get('/overview', async (req, res, next) => {
    try {
        const forceImport = parseBoolean(req.query.forceImport, false);
        const useLstmAm = parseBoolean(req.query.useLstmAm, true);
        const hotspotOptions = getHotspotOptions(req.query);
        const bootstrap = await ensurePredictionDataLoaded({ force: forceImport });

        if (useLstmAm) {
            try {
                const inferResult = await tryInferWithLstm('all', {
                    forecastHours: parseInteger(req.query.forecastHours, 24)
                });
                if (inferResult) {
                    const fallbackAlarm = !inferResult.alarmVolume ? await buildAlarmVolumePrediction() : null;
                    const fallbackDispatch = !inferResult.dispatchOvertime ? await buildDispatchOvertimeWarnings() : null;
                    const fallbackElderly = !inferResult.elderlyRisk24h ? await buildElderlyRiskScores24h() : null;
                    const spatiotemporalHotspots = await buildSpatiotemporalHotspotsPrediction(hotspotOptions);

                    const fullReady = Boolean(
                        inferResult.alarmVolume &&
                        inferResult.dispatchOvertime &&
                        inferResult.elderlyRisk24h
                    );

                    return res.json({
                        bootstrap,
                        alarmVolume: inferResult.alarmVolume || fallbackAlarm,
                        dispatchOvertime: inferResult.dispatchOvertime || fallbackDispatch,
                        elderlyRisk24h: inferResult.elderlyRisk24h || fallbackElderly,
                        spatiotemporalHotspots,
                        modelSource: fullReady ? 'lstm-am' : 'hybrid',
                        modelStatus: inferResult.status
                    });
                }
            } catch (error) {
                console.warn('[prediction] LSTM-AM overview infer failed, fallback to lite:', error.message);
            }
        }

        const result = await buildPredictionOverview({
            force: false,
            hotspotOptions
        });
        res.json({
            ...result,
            modelSource: 'lstm-am-lite',
            modelStatus: readLstmAmStatus()
        });
    } catch (err) {
        next(err);
    }
});

module.exports = router;
