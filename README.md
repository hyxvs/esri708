# 章贡区养老服务治理平台

一个基于 WebGIS 技术的社区养老服务管理平台，提供老人精细化管理、事件应急处置、设施资源管理等功能。

## 技术栈

### 后端
- Node.js 18+
- Express.js
- PostgreSQL 15 + PostGIS 3.3
- Redis
- WebSocket

### 前端
- Vue 3
- Vite 5
- Element Plus
- ECharts
- Pinia

### GIS
- SuperMap iClient JavaScript
- PostGIS 空间数据库

## 项目结构

```
├── backend/                 # 后端服务
│   ├── src/
│   │   ├── api/            # API 接口
│   │   ├── config/         # 配置文件
│   │   ├── middleware/     # 中间件
│   │   ├── routes/         # 路由
│   │   └── app.js          # 入口文件
│   ├── database/
│   │   ├── init.sql        # 数据库初始化脚本
│   │   └── import-data.js  # 数据导入脚本
│   └── package.json
├── frontend/               # 前端应用
│   ├── src/
│   │   ├── api/           # API 服务
│   │   ├── components/    # 组件
│   │   ├── router/        # 路由
│   │   ├── stores/        # 状态管理
│   │   ├── styles/        # 样式
│   │   └── views/         # 页面
│   └── package.json
├── data/                   # 数据文件
├── docker-compose.yml      # Docker 编排
└── README.md
```

## 快速开始

### 使用 Docker 部署（推荐）

1. 确保已安装 Docker 和 Docker Compose

2. 启动所有服务：
```bash
docker-compose up -d
```

3. 访问应用：
   - 前端：http://localhost
   - 后端 API：http://localhost:3000/api

### 手动部署

#### 1. 数据库配置

```bash
# 创建数据库
createdb elderly_care

# 执行初始化脚本
psql -d elderly_care -f backend/database/init.sql

# 导入数据
cd backend
npm install
npm run init-db
```

#### 2. 后端服务

```bash
cd backend
npm install
cp .env.example .env
# 编辑 .env 配置数据库连接
npm run dev
```

#### 3. 前端应用

```bash
cd frontend
npm install
npm run dev
```

## 默认账号

- 用户名：admin
- 密码：admin

## 功能模块

### 1. 驾驶舱
- 核心指标展示
- 告警趋势分析
- GIS 地图可视化
- 实时状态监控

### 2. 老人管理
- 老人信息 CRUD
- 风险等级评估
- 空间位置查询

### 3. 应急处置
- 紧急事件管理
- 智能派单
- 事件状态跟踪

### 4. 设施管理
- 养老设施信息管理
- 服务覆盖分析

### 5. 人员管理
- 工作人员信息
- 工作量统计

### 6. 数据分析
- 多维度统计分析
- 热力图分析
- 绩效评估

## API 文档

### 认证
- POST /api/auth/login - 登录
- POST /api/auth/logout - 登出

### 老人管理
- GET /api/elderly - 获取老人列表
- GET /api/elderly/:id - 获取老人详情
- POST /api/elderly - 创建老人
- PUT /api/elderly/:id - 更新老人
- DELETE /api/elderly/:id - 删除老人

### 应急事件
- GET /api/emergency - 获取事件列表
- POST /api/emergency - 创建事件
- PUT /api/emergency/:id/status - 更新状态
- POST /api/emergency/:id/assign - 派单

### 设施管理
- GET /api/facility - 获取设施列表
- POST /api/facility - 创建设施
- PUT /api/facility/:id - 更新设施
- DELETE /api/facility/:id - 删除设施

### 地图服务
- GET /api/map/boundaries - 获取行政区划
- GET /api/map/all-layers - 获取所有图层
- GET /api/map/buffer - 缓冲区分析
- GET /api/map/search - 地点搜索

## 开发说明

### 环境变量

后端 `.env` 文件：
```
NODE_ENV=development
PORT=3000
DB_HOST=localhost
DB_PORT=5432
DB_NAME=elderly_care
DB_USER=postgres
DB_PASSWORD=postgres
REDIS_HOST=localhost
REDIS_PORT=6379
JWT_SECRET=your-secret-key
```

### 数据库迁移

如需修改数据库结构，请编辑 `backend/database/init.sql` 并重新执行。

## 许可证

MIT License
