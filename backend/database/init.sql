-- 章贡区养老服务治理平台数据库初始化脚本
-- PostgreSQL 15.3 + PostGIS 3.3

-- 创建扩展
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- 1. 基础地理数据表
-- ============================================

-- 行政区划边界表
CREATE TABLE boundaries (
    id INTEGER PRIMARY KEY,
    name VARCHAR(200),
    type VARCHAR(50),
    geom GEOMETRY(MULTIPOLYGON, 4326),
    lng DOUBLE PRECISION,
    lat DOUBLE PRECISION,
    address VARCHAR(255),
    phone VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_boundaries_geom ON boundaries USING GIST(geom);

-- 社区服务设施表
CREATE TABLE communities (
    id INTEGER PRIMARY KEY,
    name VARCHAR(200),
    type VARCHAR(50),
    geom GEOMETRY(POINT, 4326),
    lng DOUBLE PRECISION,
    lat DOUBLE PRECISION,
    address VARCHAR(255),
    phone VARCHAR(50)
);
CREATE INDEX idx_communities_geom ON communities USING GIST(geom);

-- 道路网络表
CREATE TABLE roads (
    id INTEGER PRIMARY KEY,
    name VARCHAR(200),
    type VARCHAR(50),
    geom GEOMETRY(LINESTRING, 4326),
    lng DOUBLE PRECISION,
    lat DOUBLE PRECISION,
    address VARCHAR(255),
    phone VARCHAR(50),
    length DOUBLE PRECISION,
    avg_slope DOUBLE PRECISION,
    max_slope DOUBLE PRECISION,
    slope_category VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_roads_geom ON roads USING GIST(geom);

-- 医院表
CREATE TABLE hospitals (
    id INTEGER PRIMARY KEY,
    name VARCHAR(200),
    type VARCHAR(50),
    geom GEOMETRY(POINT, 4326),
    lng DOUBLE PRECISION,
    lat DOUBLE PRECISION,
    address VARCHAR(255),
    phone VARCHAR(50)
);
CREATE INDEX idx_hospitals_geom ON hospitals USING GIST(geom);

-- 公园表
CREATE TABLE parks (
    id INTEGER PRIMARY KEY,
    name VARCHAR(200),
    type VARCHAR(50),
    geom GEOMETRY(POINT, 4326),
    lng DOUBLE PRECISION,
    lat DOUBLE PRECISION,
    address VARCHAR(255),
    phone VARCHAR(50)
);
CREATE INDEX idx_parks_geom ON parks USING GIST(geom);

-- 住宅表
CREATE TABLE homes (
    id INTEGER PRIMARY KEY,
    name VARCHAR(200),
    type VARCHAR(50),
    geom GEOMETRY(POINT, 4326),
    lng DOUBLE PRECISION,
    lat DOUBLE PRECISION,
    address VARCHAR(255),
    phone VARCHAR(50)
);
CREATE INDEX idx_homes_geom ON homes USING GIST(geom);

-- ============================================
-- 2. 业务数据表
-- ============================================

-- 老年人信息表
CREATE TABLE elderly (
    id INTEGER PRIMARY KEY,
    name VARCHAR(100),
    type VARCHAR(50) DEFAULT 'elderly',
    geom GEOMETRY(POINT, 4326),
    lng DOUBLE PRECISION,
    lat DOUBLE PRECISION,
    address VARCHAR(255),
    phone VARCHAR(50),
    elderly_id INTEGER,
    alarm_level VARCHAR(50),
    status VARCHAR(50),
    device_id VARCHAR(100),
    media_evidence TEXT,
    assign_to INTEGER,
    estimated_arrival_time TIMESTAMP,
    dispatch_route TEXT,
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_elderly_geom ON elderly USING GIST(geom);

-- 工作人员表
CREATE TABLE staff (
    id INTEGER PRIMARY KEY,
    name VARCHAR(100),
    type VARCHAR(50) DEFAULT 'staff',
    geom GEOMETRY(POINT, 4326),
    lng DOUBLE PRECISION,
    lat DOUBLE PRECISION,
    address VARCHAR(255),
    phone VARCHAR(50),
    username VARCHAR(50) UNIQUE,
    password_hash VARCHAR(255),
    role VARCHAR(20),
    department VARCHAR(100),
    status VARCHAR(20) DEFAULT '在岗',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_staff_geom ON staff USING GIST(geom);

-- 家庭成员表
CREATE TABLE family_members (
    id INTEGER PRIMARY KEY,
    name VARCHAR(100),
    type VARCHAR(50) DEFAULT 'family',
    geom GEOMETRY(POINT, 4326),
    lng DOUBLE PRECISION,
    lat DOUBLE PRECISION,
    address VARCHAR(255),
    phone VARCHAR(50),
    elderly_id INTEGER,
    relationship VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_family_members_geom ON family_members USING GIST(geom);

-- ============================================
-- 3. 事件相关表
-- ============================================

-- 告警记录表
CREATE TABLE alarm_records (
    id INTEGER PRIMARY KEY,
    name VARCHAR(200),
    type VARCHAR(50),
    geom GEOMETRY(POINT, 4326),
    lng DOUBLE PRECISION,
    lat DOUBLE PRECISION,
    address VARCHAR(255),
    phone VARCHAR(50),
    elderly_id INTEGER,
    emergency_id INTEGER,
    level VARCHAR(20),
    trigger_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_alarm_records_geom ON alarm_records USING GIST(geom);
CREATE INDEX idx_alarm_records_elderly ON alarm_records(elderly_id);
CREATE INDEX idx_alarm_records_time ON alarm_records(trigger_time);

-- 紧急事件表
CREATE TABLE emergencies (
    id INTEGER PRIMARY KEY,
    name VARCHAR(200),
    type VARCHAR(50),
    geom GEOMETRY(POINT, 4326),
    lng DOUBLE PRECISION,
    lat DOUBLE PRECISION,
    address VARCHAR(255),
    phone VARCHAR(50),
    elderly_id INTEGER,
    alarm_level VARCHAR(50),
    status VARCHAR(50),
    device_id VARCHAR(100),
    media_evidence TEXT,
    assign_to INTEGER,
    estimated_arrival_time TIMESTAMP,
    dispatch_route TEXT,
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_emergencies_geom ON emergencies USING GIST(geom);
CREATE INDEX idx_emergencies_elderly ON emergencies(elderly_id);

-- 设施表 (家庭养老设施)
CREATE TABLE facilities (
    id INTEGER PRIMARY KEY,
    name VARCHAR(200),
    type VARCHAR(50),
    geom GEOMETRY(POINT, 4326),
    lng DOUBLE PRECISION,
    lat DOUBLE PRECISION,
    address VARCHAR(255),
    phone VARCHAR(50),
    elderly_id INTEGER,
    relationship VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_facilities_geom ON facilities USING GIST(geom);

-- ============================================
-- 4. 派单与走访表
-- ============================================

-- 派单记录表
CREATE TABLE dispatch_records (
    id INTEGER PRIMARY KEY,
    name VARCHAR(200),
    type VARCHAR(50),
    geom GEOMETRY(POINT, 4326),
    lng DOUBLE PRECISION,
    lat DOUBLE PRECISION,
    address VARCHAR(255),
    phone VARCHAR(50),
    emergency_id INTEGER,
    staff_id INTEGER,
    dispatch_time TIMESTAMP,
    estimated_arrival_time TIMESTAMP,
    actual_arrival_time TIMESTAMP,
    status VARCHAR(50),
    success_rate DOUBLE PRECISION,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_dispatch_records_geom ON dispatch_records USING GIST(geom);
CREATE INDEX idx_dispatch_records_staff ON dispatch_records(staff_id);

-- 电子围栏表
CREATE TABLE fences (
    id INTEGER PRIMARY KEY,
    name VARCHAR(200),
    type VARCHAR(50),
    geom GEOMETRY(POLYGON, 4326),
    lng DOUBLE PRECISION,
    lat DOUBLE PRECISION,
    address VARCHAR(255),
    phone VARCHAR(50),
    elderly_id INTEGER,
    radius INTEGER,
    status VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_fences_geom ON fences USING GIST(geom);
CREATE INDEX idx_fences_elderly ON fences(elderly_id);

-- 出行路线表
CREATE TABLE routes (
    id INTEGER PRIMARY KEY,
    name VARCHAR(200),
    type VARCHAR(50),
    geom GEOMETRY(LINESTRING, 4326),
    lng DOUBLE PRECISION,
    lat DOUBLE PRECISION,
    address VARCHAR(255),
    phone VARCHAR(50),
    elderly_id INTEGER,
    start_time TIMESTAMP,
    end_time TIMESTAMP,
    distance DOUBLE PRECISION,
    duration INTEGER,
    road_name VARCHAR(200),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_routes_geom ON routes USING GIST(geom);
CREATE INDEX idx_routes_elderly ON routes(elderly_id);

-- ============================================
-- 5. 知识库表
-- ============================================

CREATE TABLE knowledge_base (
    id INTEGER PRIMARY KEY,
    name VARCHAR(200),
    type VARCHAR(50),
    geom GEOMETRY(POINT, 4326),
    lng DOUBLE PRECISION,
    lat DOUBLE PRECISION,
    address VARCHAR(255),
    phone VARCHAR(50),
    title VARCHAR(255),
    content TEXT,
    vector_embedding TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_knowledge_base_geom ON knowledge_base USING GIST(geom);

-- ============================================
-- 6. 视图
-- ============================================

-- 驾驶舱概览视图
CREATE VIEW dashboard_overview AS
SELECT
    (SELECT COUNT(*) FROM elderly) as total_elderly,
    (SELECT COUNT(*) FROM facilities) as total_facilities,
    (SELECT COUNT(*) FROM staff) as total_staff,
    (SELECT COUNT(*) FROM emergencies WHERE status IN ('待处理', '处理中')) as pending_emergencies,
    (SELECT COUNT(*) FROM alarm_records WHERE DATE(trigger_time) = CURRENT_DATE) as today_alarms,
    (SELECT COUNT(*) FROM staff WHERE status = '在岗') as on_duty_staff,
    (SELECT COUNT(*) FROM dispatch_records WHERE status IN ('待接单', '已接单', '处理中')) as active_dispatches;

-- ============================================
-- 7. 触发器
-- ============================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- 为需要的表创建触发器
CREATE TRIGGER update_elderly_updated_at BEFORE UPDATE ON elderly
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_staff_updated_at BEFORE UPDATE ON staff
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_emergencies_updated_at BEFORE UPDATE ON emergencies
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_facilities_updated_at BEFORE UPDATE ON facilities
    FOR EACH ROW EXECUTE FUNCTION update_facilities_updated_at();

CREATE TRIGGER update_dispatch_records_updated_at BEFORE UPDATE ON dispatch_records
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_fences_updated_at BEFORE UPDATE ON fences
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_boundaries_updated_at BEFORE UPDATE ON boundaries
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_roads_updated_at BEFORE UPDATE ON roads
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_knowledge_base_updated_at BEFORE UPDATE ON knowledge_base
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
