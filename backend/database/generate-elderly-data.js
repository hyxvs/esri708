const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME || 'elderly_care',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres'
});

async function generateElderlyData() {
    console.log('Generating sample elderly data...');
    
    const elderlyData = [
        {
            name: '张三',
            age: 75,
            gender: '男',
            id_card: '360123194901011234',
            health_status: '良好',
            emergency_contact: '张小明',
            emergency_phone: '13800138001',
            risk_level: '低',
            medical_history: '高血压',
            allergy_history: '青霉素',
            mobility_assessment: '独立行走',
            subsidy_type: '高龄补贴',
            lng: 114.946817,
            lat: 25.853988,
            address: '章贡区厚德路65号',
            phone: '13900139001'
        },
        {
            name: '李四',
            age: 82,
            gender: '女',
            id_card: '360123194202022345',
            health_status: '一般',
            emergency_contact: '李小红',
            emergency_phone: '13800138002',
            risk_level: '中',
            medical_history: '糖尿病',
            allergy_history: '无',
            mobility_assessment: '需要辅助',
            subsidy_type: '低保',
            lng: 114.955012,
            lat: 25.854445,
            address: '章贡区东郊路8号',
            phone: '13900139002'
        },
        {
            name: '王五',
            age: 78,
            gender: '男',
            id_card: '360123194603033456',
            health_status: '良好',
            emergency_contact: '王小华',
            emergency_phone: '13800138003',
            risk_level: '低',
            medical_history: '冠心病',
            allergy_history: '磺胺',
            mobility_assessment: '独立行走',
            subsidy_type: '高龄补贴',
            lng: 114.942615,
            lat: 25.86232,
            address: '章贡区阳明路与坛子巷交叉口东南20米',
            phone: '13900139003'
        },
        {
            name: '赵六',
            age: 85,
            gender: '女',
            id_card: '360123193904044567',
            health_status: '较差',
            emergency_contact: '赵小刚',
            emergency_phone: '13800138004',
            risk_level: '高',
            medical_history: '脑卒中',
            allergy_history: '无',
            mobility_assessment: '需要轮椅',
            subsidy_type: '低保+高龄补贴',
            lng: 114.9384,
            lat: 25.857785,
            address: '章贡区洪成巷与孟衙巷支巷交叉口东南80米',
            phone: '13900139004'
        },
        {
            name: '钱七',
            age: 72,
            gender: '男',
            id_card: '360123195205055678',
            health_status: '良好',
            emergency_contact: '钱小明',
            emergency_phone: '13800138005',
            risk_level: '低',
            medical_history: '无',
            allergy_history: '无',
            mobility_assessment: '独立行走',
            subsidy_type: '无',
            lng: 114.895188,
            lat: 25.831303,
            address: '章贡区华坚南大道与桐子山路交叉口西南120米',
            phone: '13900139005'
        }
    ];

    for (const elder of elderlyData) {
        try {
            const query = `
                INSERT INTO elderly (
                    name, age, gender, id_card, health_status, 
                    emergency_contact, emergency_phone, risk_level, 
                    medical_history, allergy_history, mobility_assessment, 
                    subsidy_type, lng, lat, address, phone, geom
                ) VALUES (
                    $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, 
                    ST_GeomFromEWKT('SRID=4326;POINT(${elder.lng} ${elder.lat})')
                )
            `;
            await pool.query(query, [
                elder.name, elder.age, elder.gender, elder.id_card, elder.health_status,
                elder.emergency_contact, elder.emergency_phone, elder.risk_level,
                elder.medical_history, elder.allergy_history, elder.mobility_assessment,
                elder.subsidy_type, elder.lng, elder.lat, elder.address, elder.phone
            ]);
            console.log(`Inserted elderly: ${elder.name}`);
        } catch (err) {
            console.error(`Error inserting elderly ${elder.name}:`, err.message);
        }
    }

    console.log('Sample elderly data generated successfully!');
    await pool.end();
}

generateElderlyData();