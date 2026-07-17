-- ============================================
-- 8. 服务范围与盲区分析表
-- ============================================

-- 服务范围表（存储计算出的服务范围多边形）
CREATE TABLE service_areas (
    id SERIAL PRIMARY KEY,
    facility_id INTEGER,
    facility_type VARCHAR(50),
    facility_name VARCHAR(200),
    geom GEOMETRY(POLYGON, 4326),
    coverage_radius INTEGER,
    coverage_area DOUBLE PRECISION,
    elderly_count INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_service_areas_geom ON service_areas USING GIST(geom);
CREATE INDEX idx_service_areas_facility ON service_areas(facility_id);

-- 服务盲区表（存储识别的服务盲区）
CREATE TABLE service_blind_areas (
    id SERIAL PRIMARY KEY,
    name VARCHAR(200),
    geom GEOMETRY(POLYGON, 4326),
    center_lng DOUBLE PRECISION,
    center_lat DOUBLE PRECISION,
    area_size DOUBLE PRECISION,
    elderly_count INTEGER,
    nearest_facility_id INTEGER,
    nearest_facility_distance DOUBLE PRECISION,
    priority_level VARCHAR(20),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_service_blind_areas_geom ON service_blind_areas USING GIST(geom);

-- 设施覆盖分析表（存储设施覆盖分析结果）
CREATE TABLE facility_coverage_analysis (
    id SERIAL PRIMARY KEY,
    facility_id INTEGER,
    facility_type VARCHAR(50),
    facility_name VARCHAR(200),
    lng DOUBLE PRECISION,
    lat DOUBLE PRECISION,
    service_radius INTEGER,
    elderly_within_service INTEGER,
    elderly_outside_service INTEGER,
    coverage_rate DOUBLE PRECISION,
    avg_distance_to_elderly DOUBLE PRECISION,
    analysis_date DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_facility_coverage_facility ON facility_coverage_analysis(facility_id);

-- 资源投入优先级表（存储资源投入优先级排序）
CREATE TABLE resource_priority (
    id SERIAL PRIMARY KEY,
    blind_area_id INTEGER,
    blind_area_name VARCHAR(200),
    priority_score DOUBLE PRECISION,
    elderly_count INTEGER,
    estimated_investment VARCHAR(100),
    expected_benefit VARCHAR(200),
    recommended_facility_type VARCHAR(50),
    recommended_location_lng DOUBLE PRECISION,
    recommended_location_lat DOUBLE PRECISION,
    status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 服务均等化分析表（存储服务均等化分析结果）
CREATE TABLE service_equality_analysis (
    id SERIAL PRIMARY KEY,
    boundary_id INTEGER,
    boundary_name VARCHAR(200),
    total_elderly INTEGER,
    elderly_with_facility_access INTEGER,
    elderly_without_facility_access INTEGER,
    facility_count INTEGER,
    staff_count INTEGER,
    avg_service_distance DOUBLE PRECISION,
    service_equality_index DOUBLE PRECISION,
    ranking INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_service_equality_boundary ON service_equality_analysis(boundary_id);

-- 分析任务记录表
CREATE TABLE analysis_tasks (
    id SERIAL PRIMARY KEY,
    task_name VARCHAR(200),
    task_type VARCHAR(50),
    status VARCHAR(50) DEFAULT 'pending',
    parameters JSONB,
    result_data JSONB,
    error_message TEXT,
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 服务范围分析视图
CREATE VIEW service_coverage_summary AS
SELECT
    fca.facility_type,
    COUNT(*) as facility_count,
    SUM(fca.elderly_within_service) as total_served,
    SUM(fca.elderly_outside_service) as total_unserved,
    ROUND(AVG(fca.coverage_rate)::numeric, 2) as avg_coverage_rate,
    ROUND(AVG(fca.avg_distance_to_elderly)::numeric, 2) as avg_service_distance
FROM facility_coverage_analysis fca
GROUP BY fca.facility_type;

-- 盲区优先级视图
CREATE VIEW blind_area_priority_view AS
SELECT
    sba.*,
    rp.priority_score,
    rp.recommended_facility_type,
    rp.estimated_investment
FROM service_blind_areas sba
LEFT JOIN resource_priority rp ON sba.id = rp.blind_area_id
ORDER BY sba.elderly_count DESC, sba.area_size DESC;
