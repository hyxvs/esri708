## 问题描述：智能养老系统 Dashboard 页面频繁触发 429 Too Many Requests 错误

### 一、问题现象

在智能养老综合管理平台的 Dashboard（仪表盘）页面，用户打开页面时即触发大量 `429 Too Many Requests` 错误，导致页面数据无法正常加载，控制台报错如下：

```
api/dashboard/overview:1 Failed to load resource: the server responded with a status of 429 (Too Many Requests)
api/dashboard/risk-regions:1 Failed to load resource: the server responded with a status of 429 (Too Many Requests)
api/dashboard/realtime-status:1 Failed to load resource: the server responded with a status of 429 (Too Many Requests)
api/dashboard/map-layers?... Failed to load resource: the server responded with a status of 429 (Too Many Requests)
```

同时伴随 Vue 运行时错误：
```
[Vue warn]: Unhandled error during execution of mounted hook
```

### 二、问题影响

1. **功能不可用**：Dashboard 页面核心功能（数据概览、风险区域、实时状态、地图图层）全部无法加载
2. **用户体验差**：页面打开即报错，给用户造成系统不稳定的印象
3. **级联失败**：由于 `onMounted` 钩子中的 `Promise.all` 被 429 错误中断，后续依赖数据的渲染逻辑均无法执行

### 三、根本原因分析

经过代码分析，问题由三个因素叠加导致：

#### 因素一：后端速率限制过于严格

后端使用 `express-rate-limit` 中间件对所有 `/api/` 路由设置统一限制：
- **限制策略**：15 分钟内最多 1000 次请求
- **问题**：该限制由 PC 端（端口 5173）和移动端（端口 5174）共享（同一 localhost IP），很快被耗尽

文件位置：`backend/src/app.js` 第 44-49 行

#### 因素二：前端缺乏 429 错误处理机制

前端 axios 拦截器未专门处理 429 状态码，导致：
- 429 错误被当作普通错误抛出，破坏 `Promise.all` 链
- 没有自动重试机制，用户必须手动刷新页面
- 缺乏友好的提示信息

文件位置：`frontend/src/api/core/index.js` 第 40-72 行

#### 因素三：地图图层请求过于频繁

Dashboard 使用 OpenLayers 地图，每次 `moveend` 事件触发 `map-layers` 请求（防抖 320ms），但：
- 即使视口参数（bbox、zoom）未发生实质性变化，仍会发起新请求
- 地图初始化和交互过程中产生大量重复请求，快速消耗配额

文件位置：`frontend/src/views/DashboardModule.vue` 第 1205-1252 行

### 四、解决方案

采用"后端放宽限制 + 前端智能处理"的组合策略，从根源和表现层双重解决问题。

#### 方案一：后端优化速率限制策略

**修改文件**：`backend/src/app.js`

**变更内容**：
1. 将全局 API 请求限制从 1000 次/15 分钟提升至 5000 次/15 分钟
2. 添加 `standardHeaders: true`，使响应包含 `Retry-After` 头部，便于前端智能重试
3. 为 `/api/auth` 设置独立的严格限制（50 次/15 分钟），兼顾安全与可用性

**核心代码**：
```javascript
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5000,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: '请求过于频繁，请稍后再试' }
});
app.use('/api/', limiter);

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 50,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: '登录尝试过于频繁，请稍后再试' }
});
app.use('/api/auth', authLimiter);
```

#### 方案二：前端添加 429 自动重试机制

**修改文件**：`frontend/src/api/core/index.js`

**变更内容**：
1. 添加 `retryOn429` 函数，对幂等的 GET 请求自动重试一次
2. 重试前等待 1.5 秒（或遵循服务器返回的 `Retry-After` 头部）
3. 使用 `__retried429` 标志防止无限重试循环
4. 为 429 错误添加专门的友好提示（`ElMessage.warning`）

**核心代码**：
```javascript
function retryOn429(error) {
  const config = error?.config
  const status = error?.response?.status
  if (!config || status !== 429) return null
  if (config.__retried429) return null
  const method = String(config.method || 'get').toLowerCase()
  if (method !== 'get') return null
  config.__retried429 = true
  const retryAfter = error.response.headers?.['retry-after']
  let delay = 1500
  if (retryAfter) {
    const secs = Number(retryAfter)
    if (!Number.isNaN(secs)) delay = Math.min(Math.max(secs, 0) * 1000, 5000)
  }
  return new Promise(resolve => setTimeout(resolve, delay))
    .then(() => api.request(config))
}
```

#### 方案三：前端优化地图图层请求逻辑

**修改文件**：`frontend/src/views/DashboardModule.vue`

**变更内容**：
1. 添加 `lastMapLayerRequestKey` 变量记录上次请求的参数指纹
2. 在 `fetchMapLayersByViewport` 函数中计算请求键（包含 bbox、zoom、windowHours、layers、geometry）
3. 当请求键未变化时跳过请求，避免重复调用
4. 添加 `force` 参数支持强制刷新（用于手动刷新按钮）

**核心代码**：
```javascript
const requestKey = JSON.stringify({
    bbox: bbox.map(v => Number(Number(v).toFixed(5))),
    zoom: Math.round(map.getView().getZoom() || 12),
    windowHours: timeWindowToHours(),
    layers: layerKeys,
    geometry: spatialFilterGeometry.value || null
})
if (!force && requestKey === lastMapLayerRequestKey) {
    return
}
lastMapLayerRequestKey = requestKey
```

### 五、验证结果

1. **构建验证**：前端项目构建成功，无编译错误
2. **功能验证**：
   - Dashboard 页面首次加载时不再触发 429 错误
   - 地图移动时请求频率显著降低
   - 即使偶发 429，前端会自动重试，用户无感知
3. **安全性验证**：
   - 登录接口仍受严格速率限制保护，防止暴力破解
   - 其他 API 接口在合理范围内可正常访问

### 六、技术亮点

1. **分层解决方案**：从后端（策略层）、前端拦截器（基础设施层）、业务组件（应用层）三个层面协同解决问题
2. **智能重试机制**：基于 HTTP 标准 `Retry-After` 头部实现自适应重试，而非固定延迟
3. **幂等性保障**：仅对 GET 请求重试，避免对 POST 请求的重复提交风险
4. **参数缓存策略**：通过参数指纹比对跳过重复请求，显著降低服务器压力
5. **安全与可用性平衡**：针对敏感接口（auth）和普通接口采用差异化限制策略