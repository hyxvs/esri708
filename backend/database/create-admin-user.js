const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME || 'elderly_care',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres'
});

async function createAdminUser() {
    console.log('Creating admin user...');
    
    const username = 'admin';
    const password = 'admin';
    const name = '管理员';
    
    // Hash the password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);
    
    try {
        const query = `
            INSERT INTO staff (
                id, name, username, password_hash, role, status
            ) VALUES (
                1, $1, $2, $3, 'admin', '在岗'
            )
            ON CONFLICT (id) DO UPDATE SET
                name = $1,
                username = $2,
                password_hash = $3,
                role = 'admin',
                status = '在岗'
        `;
        
        await pool.query(query, [name, username, passwordHash]);
        console.log('Admin user created successfully!');
        console.log('Username: admin');
        console.log('Password: admin');
    } catch (err) {
        console.error('Error creating admin user:', err.message);
    } finally {
        await pool.end();
    }
}

createAdminUser();