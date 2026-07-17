const { Client } = require('pg');
const bcrypt = require('bcryptjs');
const client = new Client({
  host: 'localhost',
  port: 5432,
  user: 'postgres',
  password: '123456',
  database: 'elderly_care'
});

async function createAdminUser() {
  try {
    await client.connect();
    
    const hashedPassword = await bcrypt.hash('admin', 10);
    
    const result = await client.query(
      'INSERT INTO staff (id, name, username, password_hash, role, department, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT (username) DO NOTHING RETURNING *',
      [11, '管理员', 'admin', hashedPassword, 'admin', '系统']
    );
    
    console.log('Admin user created:', result.rows.length > 0);
    if (result.rows.length > 0) {
      console.log('Created user:', result.rows[0]);
    }
    
    await client.end();
  } catch (error) {
    console.error('Error:', error);
    await client.end();
  }
}

createAdminUser();