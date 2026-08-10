-- ============================================================
-- 章贡区养老服务治理平台 —— 数据库建表脚本
-- Database: PostgreSQL 15.3 + PostGIS 3.3
-- ============================================================

-- 启用扩展
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- 1. 基础地理数据
-- ============================================================

-- 行政区划边界
CREATE TABLE IF NOT EXISTS boundaries (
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
CREATE INDEX IF NOT EXISTS idx_boundaries_geom ON boundaries USING GIST(geom);

-- 社区服务设施
CREATE TABLE IF NOT EXISTS communities (
    id INTEGER PRIMARY KEY,
    name VARCHAR(200),
    type VARCHAR(50),
    geom GEOMETRY(POINT, 4326),
    lng DOUBLE PRECISION,
    lat DOUBLE PRECISION,
    address VARCHAR(255),
    phone VARCHAR(50)
);
CREATE INDEX IF NOT EXISTS idx_communities_geom ON communities USING GIST(geom);

-- 道路网络
CREATE TABLE IF NOT EXISTS roads (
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
    speed_limit DOUBLE PRECISION,
    road_type VARCHAR(50),
    road_grade INTEGER,
    elderly_walking_speed INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_roads_geom ON roads USING GIST(geom);

-- 医院
CREATE TABLE IF NOT EXISTS hospitals (
    id INTEGER PRIMARY KEY,
    name VARCHAR(200),
    type VARCHAR(50),
    geom GEOMETRY(POINT, 4326),
    lng DOUBLE PRECISION,
    lat DOUBLE PRECISION,
    address VARCHAR(255),
    phone VARCHAR(50)
);
CREATE INDEX IF NOT EXISTS idx_hospitals_geom ON hospitals USING GIST(geom);

-- 公园
CREATE TABLE IF NOT EXISTS parks (
    id INTEGER PRIMARY KEY,
    name VARCHAR(200),
    type VARCHAR(50),
    geom GEOMETRY(POINT, 4326),
    lng DOUBLE PRECISION,
    lat DOUBLE PRECISION,
    address VARCHAR(255),
    phone VARCHAR(50)
);
CREATE INDEX IF NOT EXISTS idx_parks_geom ON parks USING GIST(geom);

-- 住宅
CREATE TABLE IF NOT EXISTS homes (
    id INTEGER PRIMARY KEY,
    name VARCHAR(200),
    type VARCHAR(50),
    geom GEOMETRY(POINT, 4326),
    lng DOUBLE PRECISION,
    lat DOUBLE PRECISION,
    address VARCHAR(255),
    phone VARCHAR(50)
);
CREATE INDEX IF NOT EXISTS idx_homes_geom ON homes USING GIST(geom);

-- ============================================================
-- 2. 业务数据
-- ============================================================

-- 老年人信息
CREATE TABLE IF NOT EXISTS elderly (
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
CREATE INDEX IF NOT EXISTS idx_elderly_geom ON elderly USING GIST(geom);

-- 工作人员
CREATE TABLE IF NOT EXISTS staff (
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
CREATE INDEX IF NOT EXISTS idx_staff_geom ON staff USING GIST(geom);

-- 家庭成员
CREATE TABLE IF NOT EXISTS family_members (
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
    relation VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_family_members_geom ON family_members USING GIST(geom);

-- 设施（含床位信息）
CREATE TABLE IF NOT EXISTS facilities (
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
    beds INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_facilities_geom ON facilities USING GIST(geom);

-- ============================================================
-- 3. 事件与派单
-- ============================================================

-- 告警记录
CREATE TABLE IF NOT EXISTS alarm_records (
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
CREATE INDEX IF NOT EXISTS idx_alarm_records_geom ON alarm_records USING GIST(geom);
CREATE INDEX IF NOT EXISTS idx_alarm_records_elderly ON alarm_records(elderly_id);
CREATE INDEX IF NOT EXISTS idx_alarm_records_time ON alarm_records(trigger_time);

-- 紧急事件
CREATE TABLE IF NOT EXISTS emergencies (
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
CREATE INDEX IF NOT EXISTS idx_emergencies_geom ON emergencies USING GIST(geom);
CREATE INDEX IF NOT EXISTS idx_emergencies_elderly ON emergencies(elderly_id);

-- 派单记录
CREATE TABLE IF NOT EXISTS dispatch_records (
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
CREATE INDEX IF NOT EXISTS idx_dispatch_records_geom ON dispatch_records USING GIST(geom);
CREATE INDEX IF NOT EXISTS idx_dispatch_records_staff ON dispatch_records(staff_id);

-- 电子围栏（含中心点坐标）
CREATE TABLE IF NOT EXISTS fences (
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
    center_lng DOUBLE PRECISION,
    center_lat DOUBLE PRECISION,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_fences_geom ON fences USING GIST(geom);
CREATE INDEX IF NOT EXISTS idx_fences_elderly ON fences(elderly_id);
CREATE INDEX IF NOT EXISTS idx_fences_center ON fences(center_lng, center_lat);

-- 出行路线
CREATE TABLE IF NOT EXISTS routes (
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
CREATE INDEX IF NOT EXISTS idx_routes_geom ON routes USING GIST(geom);
CREATE INDEX IF NOT EXISTS idx_routes_elderly ON routes(elderly_id);

-- ============================================================
-- 4. 知识库
-- ============================================================

CREATE TABLE IF NOT EXISTS knowledge_base (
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
CREATE INDEX IF NOT EXISTS idx_knowledge_base_geom ON knowledge_base USING GIST(geom);

-- ============================================================
-- 5. 触发器：自动更新 updated_at
-- ============================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

DROP TRIGGER IF EXISTS update_elderly_updated_at ON elderly;
CREATE TRIGGER update_elderly_updated_at
    BEFORE UPDATE ON elderly FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_staff_updated_at ON staff;
CREATE TRIGGER update_staff_updated_at
    BEFORE UPDATE ON staff FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_emergencies_updated_at ON emergencies;
CREATE TRIGGER update_emergencies_updated_at
    BEFORE UPDATE ON emergencies FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_facilities_updated_at ON facilities;
CREATE TRIGGER update_facilities_updated_at
    BEFORE UPDATE ON facilities FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_dispatch_records_updated_at ON dispatch_records;
CREATE TRIGGER update_dispatch_records_updated_at
    BEFORE UPDATE ON dispatch_records FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_fences_updated_at ON fences;
CREATE TRIGGER update_fences_updated_at
    BEFORE UPDATE ON fences FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_boundaries_updated_at ON boundaries;
CREATE TRIGGER update_boundaries_updated_at
    BEFORE UPDATE ON boundaries FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_roads_updated_at ON roads;
CREATE TRIGGER update_roads_updated_at
    BEFORE UPDATE ON roads FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_knowledge_base_updated_at ON knowledge_base;
CREATE TRIGGER update_knowledge_base_updated_at
    BEFORE UPDATE ON knowledge_base FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_family_members_updated_at ON family_members;
CREATE TRIGGER update_family_members_updated_at
    BEFORE UPDATE ON family_members FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================
-- 6. 视图
-- ============================================================

-- 驾驶舱概览
CREATE OR REPLACE VIEW dashboard_overview AS
SELECT
    (SELECT COUNT(*) FROM elderly) AS total_elderly,
    (SELECT COUNT(*) FROM facilities) AS total_facilities,
    (SELECT COUNT(*) FROM staff) AS total_staff,
    (SELECT COUNT(*) FROM emergencies WHERE status IN ('待处理', '处理中')) AS pending_emergencies,
    (SELECT COUNT(*) FROM alarm_records WHERE DATE(trigger_time) = CURRENT_DATE) AS today_alarms,
    (SELECT COUNT(*) FROM staff WHERE status = '在岗') AS on_duty_staff,
    (SELECT COUNT(*) FROM dispatch_records WHERE status IN ('待接单', '已接单', '处理中')) AS active_dispatches;