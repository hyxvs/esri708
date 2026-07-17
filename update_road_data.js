const fs = require('fs');
const path = require('path');
const { query, transaction } = require('./backend/src/config/database');

// 读取处理后的GeoJSON文件
const filePath = path.join(__dirname, 'data', 'true_data', 'road_processed.geojson');
const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));

async function updateRoadData() {
    try {
        console.log('开始更新道路数据...');

        // 1. 修改roads表结构，添加新字段
        console.log('修改表结构，添加新字段...');
        await query(`
            ALTER TABLE roads 
            ADD COLUMN IF NOT EXISTS road_type VARCHAR(50),
            ADD COLUMN IF NOT EXISTS speed_limit INTEGER,
            ADD COLUMN IF NOT EXISTS road_grade INTEGER,
            ADD COLUMN IF NOT EXISTS elderly_walking_speed INTEGER
        `);
        console.log('表结构修改完成');

        // 2. 删除旧数据
        console.log('删除旧道路数据...');
        await query('DELETE FROM roads');
        console.log('旧数据删除完成');

        // 3. 导入新数据
        console.log('导入新道路数据...');
        let count = 0;

        await transaction(async (client) => {
            for (const feature of data.features) {
                const properties = feature.properties;
                const geometry = feature.geometry;

                // 构建SQL语句
                const sql = `
                    INSERT INTO roads (
                        id, name, type, geom, lng, lat, address, phone, 
                        length, avg_slope, max_slope, slope_category, 
                        road_type, speed_limit, road_grade, elderly_walking_speed,
                        created_at, updated_at
                    ) VALUES (
                        $1, $2, $3, ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), $5, $6, $7, $8, 
                        $9, $10, $11, $12, 
                        $13, $14, $15, $16, 
                        $17, $18
                    )
                `;

                const values = [
                    properties.id,
                    properties.name || null,
                    properties.type || null,
                    JSON.stringify(geometry),
                    properties.lng || null,
                    properties.lat || null,
                    properties.address || null,
                    properties.phone || null,
                    properties.length || null,
                    properties.avg_slope || null,
                    properties.max_slope || null,
                    properties.slope_category || null,
                    properties.road_type || null,
                    properties.speed_limit || null,
                    properties.road_grade || null,
                    properties.elderly_walking_speed || null,
                    properties.created_at || new Date(),
                    properties.updated_at || new Date()
                ];

                await client.query(sql, values);
                count++;

                if (count % 100 === 0) {
                    console.log(`已导入 ${count} 条道路数据`);
                }
            }
        });

        console.log(`道路数据更新完成，共导入 ${count} 条记录`);

    } catch (error) {
        console.error('更新道路数据失败:', error);
        process.exit(1);
    }
}

// 运行更新函数
updateRoadData();