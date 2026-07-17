-- Create tables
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
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_staff_geom ON staff USING GIST(geom);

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
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_family_members_geom ON family_members USING GIST(geom);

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
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_facilities_geom ON facilities USING GIST(geom);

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
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_fences_geom ON fences USING GIST(geom);
CREATE INDEX IF NOT EXISTS idx_fences_elderly ON fences(elderly_id);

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

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_elderly_updated_at BEFORE UPDATE ON elderly
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_staff_updated_at BEFORE UPDATE ON staff
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_emergencies_updated_at BEFORE UPDATE ON emergencies
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_facilities_updated_at BEFORE UPDATE ON facilities
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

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
