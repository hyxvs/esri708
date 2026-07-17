"""
数据库连接模块
用于训练脚本连接 PostgreSQL 数据库
"""

import psycopg2
import os
from dotenv import load_dotenv

# 加载环境变量
load_dotenv()

def get_db_connection():
    """获取数据库连接"""
    try:
        conn = psycopg2.connect(
            host=os.environ.get('DB_HOST', 'localhost'),
            port=int(os.environ.get('DB_PORT', '5432')),
            database=os.environ.get('DB_NAME', 'elderly_care'),
            user=os.environ.get('DB_USER', 'postgres'),
            password=os.environ.get('DB_PASSWORD', '123456')
        )
        print(f"成功连接到数据库: {os.environ.get('DB_NAME', 'elderly_care')}")
        return conn
    except Exception as e:
        print(f"数据库连接失败: {e}")
        raise

def test_connection():
    """测试数据库连接"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT 1")
        result = cursor.fetchone()
        print(f"数据库连接测试成功: {result}")
        cursor.close()
        conn.close()
        return True
    except Exception as e:
        print(f"数据库连接测试失败: {e}")
        return False

if __name__ == '__main__':
    test_connection()