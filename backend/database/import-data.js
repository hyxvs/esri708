const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME || 'elderly_care',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres'
});

async function importGeoJSON(filePath, tableName, geometryType = 'Point') {
    console.log(`Importing ${filePath} to ${tableName}...`);
    
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const features = data.features;
    
    for (const feature of features) {
        const props = feature.properties;
        const geom = feature.geometry;
        
        let geomWKT = null;
        if (geom) {
            if (geometryType === 'Point' && geom.type === 'Point') {
                geomWKT = `SRID=4326;POINT(${geom.coordinates[0]} ${geom.coordinates[1]})`;
            } else if (geometryType === 'LineString' && geom.type === 'LineString') {
                const coords = geom.coordinates.map(c => `${c[0]} ${c[1]}`).join(', ');
                geomWKT = `SRID=4326;LINESTRING(${coords})`;
            } else if (geometryType === 'Polygon' && geom.type === 'Polygon') {
                const rings = geom.coordinates.map(ring => 
                    `(${ring.map(c => `${c[0]} ${c[1]}`).join(', ')})`
                ).join(', ');
                geomWKT = `SRID=4326;POLYGON${rings}`;
            } else if (geometryType === 'MultiPolygon' && geom.type === 'MultiPolygon') {
                const polygons = geom.coordinates.map(poly =>
                    `(${poly.map(ring => 
                        `(${ring.map(c => `${c[0]} ${c[1]}`).join(', ')})`
                    ).join(', ')})`
                ).join(', ');
                geomWKT = `SRID=4326;MULTIPOLYGON(${polygons})`;
            }
        }
        
        const columns = Object.keys(props).filter(k => {
            // Filter out vector_embedding for knowledge_base table
            if (tableName === 'knowledge_base' && k === 'vector_embedding') {
                return false;
            }
            // Skip fields that might not exist in the table
            const skipFields = {
                roads: ['speed_limit', 'road_type', 'road_grade', 'elderly_walking_speed'],
                boundaries: ['type', 'address', 'phone'],
                communities: ['address', 'phone'],
                hospitals: ['address', 'phone'],
                parks: ['address', 'phone'],
                homes: ['address', 'phone'],
                elderly: ['elderly_id', 'alarm_level', 'status', 'device_id', 'media_evidence', 'assign_to', 'estimated_arrival_time', 'dispatch_route', 'description'],
                staff: ['username', 'password_hash', 'role', 'department'],
                family_members: ['elderly_id', 'relationship'],
                alarm_records: ['elderly_id', 'emergency_id', 'level', 'trigger_time', 'status'],
                emergencies: ['elderly_id', 'alarm_level', 'status', 'device_id', 'media_evidence', 'assign_to', 'estimated_arrival_time', 'dispatch_route', 'description'],
                facilities: ['elderly_id', 'relationship'],
                dispatch_records: ['emergency_id', 'staff_id', 'dispatch_time', 'estimated_arrival_time', 'actual_arrival_time', 'status', 'success_rate'],
                fences: ['elderly_id', 'radius', 'status'],
                routes: ['elderly_id', 'start_time', 'end_time', 'distance', 'duration', 'road_name'],
                knowledge_base: ['title', 'content', 'vector_embedding']
            };
            
            if (skipFields[tableName] && skipFields[tableName].includes(k)) {
                return false;
            }
            
            return props[k] !== null && props[k] !== undefined;
        });
        const values = columns.map(k => props[k]);
        const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');
        const columnNames = columns.join(', ');
        
        try {
            const query = `
                INSERT INTO ${tableName} (${columnNames}, geom)
                VALUES (${placeholders}, ST_GeomFromEWKT($${columns.length + 1}))
                ON CONFLICT (id) DO UPDATE SET
                    ${columns.map((c, i) => `${c} = $${i + 1}`).join(', ')},
                    geom = ST_GeomFromEWKT($${columns.length + 1})
            `;
            await pool.query(query, [...values, geomWKT]);
        } catch (err) {
            console.error(`Error inserting record in ${tableName}:`, err.message);
        }
    }
    
    console.log(`Imported ${features.length} records to ${tableName}`);
}

async function importAllData() {
    const dataDir = path.join(__dirname, '../../data');
    
    try {
        console.log('Starting data import...');
        
        await importGeoJSON(
            path.join(dataDir, 'true_data/boundary.geojson'),
            'boundaries',
            'MultiPolygon'
        );
        
        await importGeoJSON(
            path.join(dataDir, 'true_data/community.geojson'),
            'communities',
            'Point'
        );
        
        await importGeoJSON(
            path.join(dataDir, 'true_data/road.geojson'),
            'roads',
            'LineString'
        );
        
        await importGeoJSON(
            path.join(dataDir, 'true_data/hospital.geojson'),
            'hospitals',
            'Point'
        );
        
        await importGeoJSON(
            path.join(dataDir, 'true_data/park.geojson'),
            'parks',
            'Point'
        );
        
        await importGeoJSON(
            path.join(dataDir, 'imitate_data/elderly.geojson'),
            'elderly',
            'Point'
        );
        
        await importGeoJSON(
            path.join(dataDir, 'imitate_data/staff.geojson'),
            'staff',
            'Point'
        );
        
        await importGeoJSON(
            path.join(dataDir, 'imitate_data/family_member.geojson'),
            'family_members',
            'Point'
        );
        
        await importGeoJSON(
            path.join(dataDir, 'imitate_data/facility.geojson'),
            'facilities',
            'Point'
        );
        
        await importGeoJSON(
            path.join(dataDir, 'imitate_data/alarm_record.geojson'),
            'alarm_records',
            'Point'
        );
        
        await importGeoJSON(
            path.join(dataDir, 'imitate_data/emergency.geojson'),
            'emergencies',
            'Point'
        );
        
        await importGeoJSON(
            path.join(dataDir, 'imitate_data/dispatch_record.geojson'),
            'dispatch_records',
            'Point'
        );
        
        await importGeoJSON(
            path.join(dataDir, 'imitate_data/fence.geojson'),
            'fences',
            'Polygon'
        );
        
        await importGeoJSON(
            path.join(dataDir, 'imitate_data/route.geojson'),
            'routes',
            'LineString'
        );
        
        await importGeoJSON(
            path.join(dataDir, 'imitate_data/visit_record.geojson'),
            'visit_records',
            'Point'
        );
        
        await importGeoJSON(
            path.join(dataDir, 'imitate_data/knowledge_base.geojson'),
            'knowledge_base',
            'Point'
        );
        
        console.log('Data import completed successfully!');
    } catch (err) {
        console.error('Error during data import:', err);
    } finally {
        await pool.end();
    }
}

importAllData();
