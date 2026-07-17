const { validationResult } = require('express-validator');

const validate = (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            error: '数据验证失败',
            details: errors.array().map(err => ({
                field: err.path,
                message: err.msg
            }))
        });
    }
    next();
};

const validatePagination = (req, res, next) => {
    req.query.page = parseInt(req.query.page) || 1;
    req.query.limit = Math.min(parseInt(req.query.limit) || 20, 100);
    req.query.offset = (req.query.page - 1) * req.query.limit;
    next();
};

const validateGeoJSON = (req, res, next) => {
    const { type, coordinates } = req.body.geom || {};
    
    const validTypes = ['Point', 'LineString', 'Polygon', 'MultiPoint', 'MultiLineString', 'MultiPolygon'];
    
    if (!type || !validTypes.includes(type)) {
        return res.status(400).json({ error: '无效的几何类型' });
    }
    
    if (!coordinates) {
        return res.status(400).json({ error: '缺少坐标数据' });
    }
    
    next();
};

module.exports = {
    validate,
    validatePagination,
    validateGeoJSON
};
