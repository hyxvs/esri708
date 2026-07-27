const { query, transaction } = require('../config/database');
const { RecursiveCharacterTextSplitter } = require('@langchain/textsplitters');
const { MemoryVectorStore } = require('@langchain/classic/vectorstores/memory');
const { ChatOllama, OllamaEmbeddings } = require('@langchain/ollama');
const { Document } = require('@langchain/core/documents');
const { AIMessage, HumanMessage, SystemMessage } = require('@langchain/core/messages');
const { tool } = require('@langchain/core/tools');
const { z } = require('zod');

const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434';
const DEFAULT_CHAT_MODEL = process.env.OLLAMA_MODEL || 'deepseek-r1:8b';
const DEFAULT_EMBEDDING_MODEL = process.env.OLLAMA_EMBED_MODEL || 'nomic-embed-text';

const RAG_TOP_K = clampNumber(process.env.RAG_TOP_K, 6, 1, 20);
const RAG_CHUNK_SIZE = clampNumber(process.env.RAG_CHUNK_SIZE, 520, 120, 1200);
const RAG_CHUNK_OVERLAP = clampNumber(process.env.RAG_CHUNK_OVERLAP, 80, 20, 240);
const RAG_ROW_LIMIT = clampNumber(process.env.RAG_ROW_LIMIT, 240, 20, 2000);
const RAG_SNIPPET_LIMIT = clampNumber(process.env.RAG_SNIPPET_LIMIT, 220, 80, 600);
const FALLBACK_EMBEDDING_DIM = 384;

const ragState = {
  status: 'idle',
  lastBuildAt: null,
  lastError: null,
  totalDocuments: 0,
  totalChunks: 0,
  vectorStore: null,
  chunkDocs: [],
  buildPromise: null,
  retrievalCount: 0,
  embeddingMode: 'unknown',
  buildSource: 'none'
};

class ResilientEmbeddings {
  constructor() {
    this.base = new OllamaEmbeddings({
      baseUrl: OLLAMA_BASE_URL,
      model: DEFAULT_EMBEDDING_MODEL
    });
    this.dimension = FALLBACK_EMBEDDING_DIM;
    this.fallbackUsed = false;
    this.lastError = null;
  }

  async embedDocuments(texts) {
    try {
      const vectors = await this.base.embedDocuments(texts);
      const normalized = vectors.map((vector) => this.normalizeVector(vector));
      if (normalized.length > 0 && normalized[0].length > 0) {
        this.dimension = normalized[0].length;
      }
      this.fallbackUsed = false;
      this.lastError = null;
      return normalized;
    } catch (error) {
      this.fallbackUsed = true;
      this.lastError = error instanceof Error ? error.message : String(error);
      return texts.map((text) => this.hashEmbedding(text));
    }
  }

  async embedQuery(text) {
    try {
      const vector = await this.base.embedQuery(text);
      const normalized = this.normalizeVector(vector);
      if (normalized.length > 0) {
        this.dimension = normalized.length;
      }
      this.fallbackUsed = false;
      this.lastError = null;
      return normalized;
    } catch (error) {
      this.fallbackUsed = true;
      this.lastError = error instanceof Error ? error.message : String(error);
      return this.hashEmbedding(text);
    }
  }

  normalizeVector(vector) {
    const raw = Array.isArray(vector) ? vector.map((value) => Number(value) || 0) : [];
    if (!raw.length) {
      return this.hashEmbedding('');
    }
    const norm = Math.sqrt(raw.reduce((sum, value) => sum + value * value, 0));
    if (!Number.isFinite(norm) || norm === 0) {
      return raw;
    }
    return raw.map((value) => value / norm);
  }

  hashEmbedding(text) {
    const dim = this.dimension || FALLBACK_EMBEDDING_DIM;
    const vector = Array.from({ length: dim }, () => 0);
    const normalizedText = String(text || '');
    for (let index = 0; index < normalizedText.length; index += 1) {
      const code = normalizedText.charCodeAt(index);
      const bucket = Math.abs((code * 31 + index * 17) % dim);
      vector[bucket] += ((code % 97) + 1) / 97;
    }
    const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
    if (!Number.isFinite(norm) || norm === 0) {
      return vector;
    }
    return vector.map((value) => value / norm);
  }
}

function clampNumber(value, fallback, min, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function safeText(value, maxLength = 220) {
  if (value == null) return '-';
  const normalized = String(value).replace(/\s+/g, ' ').trim();
  if (!normalized) return '-';
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1)}…`;
}

function safeNumber(value, digits = 2) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return '-';
  return parsed.toFixed(digits);
}

function parseJsonArray(value) {
  if (Array.isArray(value)) return value.map((item) => Number(item) || 0);
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map((item) => Number(item) || 0) : [];
    } catch (_error) {
      return [];
    }
  }
  return [];
}

function vectorNorm(vector) {
  if (!Array.isArray(vector) || !vector.length) return 0;
  return Math.sqrt(vector.reduce((sum, value) => sum + (Number(value) || 0) ** 2, 0));
}

function contentFromMessageOutput(content) {
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part.text === 'string') return part.text;
        return '';
      })
      .join('\n')
      .trim();
  }
  return String(content || '').trim();
}

function sanitizeAssistantAnswer(rawContent) {
  let text = String(rawContent || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<analysis>[\s\S]*?<\/analysis>/gi, '')
    .replace(/<思考过程>[\s\S]*?<\/思考过程>/gi, '')
    .replace(/<思考>[\s\S]*?<\/思考>/gi, '')
    .replace(/<\/?最终答案>/gi, '')
    .replace(/<\/?answer>/gi, '')
    .replace(/```(?:text|markdown)?\s*([\s\S]*?)```/gi, '$1')
    .trim();

  if (!text) return '';

  const pivotPatterns = [
    /(?:Final\s*Answer|Answer|Conclusion)\s*[:：]/i,
    /(?:最终回答|最终结论|结论|回答|答复)\s*[:：]/
  ];

  for (const pattern of pivotPatterns) {
    const match = text.match(pattern);
    if (match && match.index != null && match.index > 0 && match.index < 800) {
      text = text.slice(match.index + match[0].length).trim();
      break;
    }
  }

  const reflectivePattern = /(用户|问题|上下文|需要|先|然后|最后|分析|思考|推理|检索|工具|RAG|let me|i need|first|then|analy)/i;
  const selfPattern = /(我|我们|\bI\b|\bwe\b|I\'ll|let me)/i;
  const metaPattern = /(用户问的是|从检索结果来看|考虑到这是|回答时保持|回答时要|这个回复完全基于|指令说|格式要求|最终输出|直接给出答案是最合适的)/i;

  const paragraphs = text
    .split(/\n{2,}/)
    .map((item) => item.trim())
    .filter(Boolean);

  let trimCount = 0;
  for (let index = 0; index < Math.min(3, paragraphs.length); index += 1) {
    const paragraph = paragraphs[index];
    if (paragraph.length <= 480 && ((reflectivePattern.test(paragraph) && selfPattern.test(paragraph)) || metaPattern.test(paragraph))) {
      trimCount += 1;
      continue;
    }
    break;
  }

  if (trimCount > 0 && trimCount < paragraphs.length) {
    text = paragraphs.slice(trimCount).join('\n\n').trim();
  }

  for (let round = 0; round < 3; round += 1) {
    const sentenceMatch = text.match(/^(.{1,180}(?:[。！？!?]|\n))/);
    if (!sentenceMatch) break;
    const sentence = sentenceMatch[1].trim();
    if ((reflectivePattern.test(sentence) && selfPattern.test(sentence)) || metaPattern.test(sentence)) {
      text = text.slice(sentenceMatch[0].length).trim();
      continue;
    }
    break;
  }

  return text || String(rawContent || '').trim();
}

async function ensureRagTables() {
  await query(`
    CREATE TABLE IF NOT EXISTS rag_documents (
      id SERIAL PRIMARY KEY,
      doc_key TEXT UNIQUE NOT NULL,
      source_type TEXT NOT NULL,
      source_table TEXT,
      source_id TEXT,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      metadata JSONB DEFAULT '{}'::jsonb,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS rag_chunks (
      id SERIAL PRIMARY KEY,
      document_id INTEGER NOT NULL REFERENCES rag_documents(id) ON DELETE CASCADE,
      chunk_index INTEGER NOT NULL,
      content TEXT NOT NULL,
      metadata JSONB DEFAULT '{}'::jsonb,
      embedding JSONB NOT NULL,
      vector_norm DOUBLE PRECISION DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);
  await query('CREATE UNIQUE INDEX IF NOT EXISTS idx_rag_doc_key ON rag_documents(doc_key);');
  await query('CREATE INDEX IF NOT EXISTS idx_rag_docs_source ON rag_documents(source_table, source_id);');
  await query('CREATE UNIQUE INDEX IF NOT EXISTS idx_rag_chunks_doc_idx ON rag_chunks(document_id, chunk_index);');
  await query('CREATE INDEX IF NOT EXISTS idx_rag_chunks_document ON rag_chunks(document_id);');
}

async function fetchRows(sql, params = []) {
  try {
    const result = await query(sql, params);
    return result.rows || [];
  } catch (error) {
    console.warn('rag source query failed:', error.message || error);
    return [];
  }
}

function makeDocumentPayload({
  docKey,
  sourceType,
  sourceTable,
  sourceId,
  title,
  content,
  metadata
}) {
  return {
    docKey,
    sourceType,
    sourceTable,
    sourceId: sourceId == null ? null : String(sourceId),
    title: safeText(title, 160),
    content: safeText(content, 1600),
    metadata: metadata || {}
  };
}

async function loadEntityDocuments() {
  const rowsLimit = RAG_ROW_LIMIT;
  const sourceDocs = [];

  const elderlyRows = await fetchRows(
    `SELECT id, name, alarm_level, status, address, lng, lat, description, updated_at
     FROM elderly
     ORDER BY updated_at DESC NULLS LAST, id DESC
     LIMIT $1`,
    [rowsLimit]
  );
  elderlyRows.forEach((row) => {
    sourceDocs.push(makeDocumentPayload({
      docKey: `elderly-${row.id}`,
      sourceType: 'entity',
      sourceTable: 'elderly',
      sourceId: row.id,
      title: `老人档案 ${row.name || row.id}`,
      content: [
        '数据类型: 老人档案',
        `ID: ${row.id}`,
        `姓名: ${safeText(row.name, 60)}`,
        `告警等级: ${safeText(row.alarm_level, 30)}`,
        `状态: ${safeText(row.status, 30)}`,
        `地址: ${safeText(row.address, 120)}`,
        `坐标: ${safeNumber(row.lng, 6)}, ${safeNumber(row.lat, 6)}`,
        `备注: ${safeText(row.description, 220)}`
      ].join('\n'),
      metadata: {
        module: 'population',
        keywords: ['老人', '风险', '告警', '空间治理']
      }
    }));
  });

  const facilityRows = await fetchRows(
    `SELECT id, name, type, address, phone, lng, lat, updated_at
     FROM facilities
     ORDER BY updated_at DESC NULLS LAST, id DESC
     LIMIT $1`,
    [rowsLimit]
  );
  facilityRows.forEach((row) => {
    sourceDocs.push(makeDocumentPayload({
      docKey: `facility-${row.id}`,
      sourceType: 'entity',
      sourceTable: 'facilities',
      sourceId: row.id,
      title: `养老设施 ${row.name || row.id}`,
      content: [
        '数据类型: 养老服务设施',
        `ID: ${row.id}`,
        `名称: ${safeText(row.name, 80)}`,
        `类型: ${safeText(row.type, 50)}`,
        `地址: ${safeText(row.address, 120)}`,
        `电话: ${safeText(row.phone, 60)}`,
        `坐标: ${safeNumber(row.lng, 6)}, ${safeNumber(row.lat, 6)}`
      ].join('\n'),
      metadata: {
        module: 'service_coverage',
        keywords: ['设施', '覆盖', '盲区', '均等化']
      }
    }));
  });

  const communityRows = await fetchRows(
    `SELECT id, name, type, address, phone, lng, lat
     FROM communities
     ORDER BY id DESC
     LIMIT $1`,
    [rowsLimit]
  );
  communityRows.forEach((row) => {
    sourceDocs.push(makeDocumentPayload({
      docKey: `community-${row.id}`,
      sourceType: 'entity',
      sourceTable: 'communities',
      sourceId: row.id,
      title: `社区服务点 ${row.name || row.id}`,
      content: [
        '数据类型: 社区服务节点',
        `ID: ${row.id}`,
        `名称: ${safeText(row.name, 80)}`,
        `类型: ${safeText(row.type, 50)}`,
        `地址: ${safeText(row.address, 120)}`,
        `电话: ${safeText(row.phone, 60)}`,
        `坐标: ${safeNumber(row.lng, 6)}, ${safeNumber(row.lat, 6)}`
      ].join('\n'),
      metadata: {
        module: 'spatial_governance',
        keywords: ['社区', '空间治理', '服务节点']
      }
    }));
  });

  const hospitalRows = await fetchRows(
    `SELECT id, name, type, address, phone, lng, lat
     FROM hospitals
     ORDER BY id DESC
     LIMIT $1`,
    [rowsLimit]
  );
  hospitalRows.forEach((row) => {
    sourceDocs.push(makeDocumentPayload({
      docKey: `hospital-${row.id}`,
      sourceType: 'entity',
      sourceTable: 'hospitals',
      sourceId: row.id,
      title: `医疗机构 ${row.name || row.id}`,
      content: [
        '数据类型: 医疗机构',
        `ID: ${row.id}`,
        `名称: ${safeText(row.name, 80)}`,
        `类型: ${safeText(row.type, 50)}`,
        `地址: ${safeText(row.address, 120)}`,
        `电话: ${safeText(row.phone, 60)}`,
        `坐标: ${safeNumber(row.lng, 6)}, ${safeNumber(row.lat, 6)}`
      ].join('\n'),
      metadata: {
        module: 'emergency_response',
        keywords: ['医院', '应急', '就医路径', '服务半径']
      }
    }));
  });

  const emergencyRows = await fetchRows(
    `SELECT id, name, type, alarm_level, status, elderly_id, address, lng, lat, created_at
     FROM emergencies
     ORDER BY created_at DESC NULLS LAST, id DESC
     LIMIT $1`,
    [rowsLimit]
  );
  emergencyRows.forEach((row) => {
    sourceDocs.push(makeDocumentPayload({
      docKey: `emergency-${row.id}`,
      sourceType: 'event',
      sourceTable: 'emergencies',
      sourceId: row.id,
      title: `应急事件 ${row.name || row.id}`,
      content: [
        '数据类型: 应急事件',
        `ID: ${row.id}`,
        `事件名称: ${safeText(row.name, 80)}`,
        `事件类型: ${safeText(row.type, 60)}`,
        `告警等级: ${safeText(row.alarm_level, 30)}`,
        `状态: ${safeText(row.status, 30)}`,
        `关联老人ID: ${safeText(row.elderly_id, 30)}`,
        `地址: ${safeText(row.address, 120)}`,
        `坐标: ${safeNumber(row.lng, 6)}, ${safeNumber(row.lat, 6)}`,
        `创建时间: ${safeText(row.created_at, 60)}`
      ].join('\n'),
      metadata: {
        module: 'emergency_response',
        keywords: ['应急', '告警', '派单', '路径']
      }
    }));
  });

  const alarmRows = await fetchRows(
    `SELECT id, type, level, status, elderly_id, trigger_time, address, lng, lat
     FROM alarm_records
     WHERE trigger_time >= NOW() - INTERVAL '120 days'
     ORDER BY trigger_time DESC NULLS LAST, id DESC
     LIMIT $1`,
    [rowsLimit]
  );
  alarmRows.forEach((row) => {
    sourceDocs.push(makeDocumentPayload({
      docKey: `alarm-${row.id}`,
      sourceType: 'event',
      sourceTable: 'alarm_records',
      sourceId: row.id,
      title: `告警记录 ${row.id}`,
      content: [
        '数据类型: 告警记录',
        `ID: ${row.id}`,
        `类型: ${safeText(row.type, 60)}`,
        `级别: ${safeText(row.level, 30)}`,
        `状态: ${safeText(row.status, 30)}`,
        `关联老人ID: ${safeText(row.elderly_id, 30)}`,
        `触发时间: ${safeText(row.trigger_time, 60)}`,
        `地址: ${safeText(row.address, 120)}`,
        `坐标: ${safeNumber(row.lng, 6)}, ${safeNumber(row.lat, 6)}`
      ].join('\n'),
      metadata: {
        module: 'prediction_warning',
        keywords: ['告警', '风险', '预警', '时间窗口']
      }
    }));
  });

  const dispatchRows = await fetchRows(
    `SELECT id, emergency_id, staff_id, status, dispatch_time, estimated_arrival_time, actual_arrival_time, success_rate
     FROM dispatch_records
     ORDER BY dispatch_time DESC NULLS LAST, id DESC
     LIMIT $1`,
    [rowsLimit]
  );
  dispatchRows.forEach((row) => {
    sourceDocs.push(makeDocumentPayload({
      docKey: `dispatch-${row.id}`,
      sourceType: 'event',
      sourceTable: 'dispatch_records',
      sourceId: row.id,
      title: `派单记录 ${row.id}`,
      content: [
        '数据类型: 派单执行记录',
        `ID: ${row.id}`,
        `应急事件ID: ${safeText(row.emergency_id, 30)}`,
        `人员ID: ${safeText(row.staff_id, 30)}`,
        `状态: ${safeText(row.status, 40)}`,
        `派单时间: ${safeText(row.dispatch_time, 60)}`,
        `预计到达: ${safeText(row.estimated_arrival_time, 60)}`,
        `实际到达: ${safeText(row.actual_arrival_time, 60)}`,
        `成功率: ${safeNumber(row.success_rate, 2)}`
      ].join('\n'),
      metadata: {
        module: 'emergency_response',
        keywords: ['派单', '应急', '到达时间', '调度']
      }
    }));
  });

  const boundaryRows = await fetchRows(
    `SELECT id, name, type, address, phone, lng, lat, ROUND(ST_Area(geom::geography)::numeric, 2) as area_m2
     FROM boundaries
     ORDER BY id DESC
     LIMIT $1`,
    [rowsLimit]
  );
  boundaryRows.forEach((row) => {
    sourceDocs.push(makeDocumentPayload({
      docKey: `boundary-${row.id}`,
      sourceType: 'boundary',
      sourceTable: 'boundaries',
      sourceId: row.id,
      title: `行政边界 ${row.name || row.id}`,
      content: [
        '数据类型: 行政边界',
        `ID: ${row.id}`,
        `名称: ${safeText(row.name, 80)}`,
        `类型: ${safeText(row.type, 40)}`,
        `面积(㎡): ${safeText(row.area_m2, 50)}`,
        `地址: ${safeText(row.address, 120)}`,
        `电话: ${safeText(row.phone, 60)}`,
        `中心坐标: ${safeNumber(row.lng, 6)}, ${safeNumber(row.lat, 6)}`
      ].join('\n'),
      metadata: {
        module: 'spatial_governance',
        keywords: ['边界', '空间范围', '行政区']
      }
    }));
  });

  const roadRows = await fetchRows(
    `SELECT id, name, slope_category, length, avg_slope, max_slope
     FROM roads
     ORDER BY id DESC
     LIMIT $1`,
    [Math.min(rowsLimit, 180)]
  );
  roadRows.forEach((row) => {
    sourceDocs.push(makeDocumentPayload({
      docKey: `road-${row.id}`,
      sourceType: 'network',
      sourceTable: 'roads',
      sourceId: row.id,
      title: `道路 ${row.name || row.id}`,
      content: [
        '数据类型: 路网道路',
        `ID: ${row.id}`,
        `道路名称: ${safeText(row.name || `道路${row.id}`, 100)}`,
        `坡度分类: ${safeText(row.slope_category, 40)}`,
        `长度(m): ${safeNumber(row.length, 2)}`,
        `平均坡度: ${safeNumber(row.avg_slope, 2)}`,
        `最大坡度: ${safeNumber(row.max_slope, 2)}`
      ].join('\n'),
      metadata: {
        module: 'spatial_governance',
        keywords: ['路网', '可达性', '应急路径', '坡度']
      }
    }));
  });

  const knowledgeRows = await fetchRows(
    `SELECT id, title, type, content, address, phone, lng, lat, updated_at
     FROM knowledge_base
     ORDER BY updated_at DESC NULLS LAST, id DESC
     LIMIT $1`,
    [rowsLimit]
  );

  if (knowledgeRows.length === 0) {
    const defaultKnowledgeItems = [
      {
        docKey: 'knowledge-default-policy',
        title: '养老服务政策指南',
        type: 'policy',
        content: '章贡区养老服务政策包括居家养老服务补贴、社区养老服务中心建设、智慧养老平台建设等。符合条件的老年人可申请每月200-500元的居家养老服务补贴。社区养老服务中心提供日间照料、助餐助浴、康复护理等服务。智慧养老平台通过物联网技术实现老年人健康监测、定位跟踪和紧急呼叫功能。'
      },
      {
        docKey: 'knowledge-default-process',
        title: '养老服务申请流程',
        type: 'process',
        content: '养老服务申请流程：1.老年人或家属到社区服务中心提出申请；2.提交身份证、户口簿、收入证明等材料；3.社区进行资格审核和公示；4.审核通过后签订服务协议；5.安排服务人员上门服务。紧急救助服务可通过一键呼叫设备或拨打服务热线400-xxx-xxxx进行申请。'
      },
      {
        docKey: 'knowledge-default-standard',
        title: '养老服务质量标准',
        type: 'standard',
        content: '养老服务质量标准包括：服务人员资质要求、服务时间规范、服务内容标准、安全保障措施等。服务人员需持有养老护理员职业资格证书，定期接受培训。居家养老服务时间为每天8:00-20:00，紧急服务24小时响应。服务内容包括生活照料、健康护理、精神慰藉等方面。'
      },
      {
        docKey: 'knowledge-default-emergency',
        title: '应急响应流程',
        type: 'emergency',
        content: '应急响应流程：1.老年人触发告警设备或家属报警；2.智慧平台接收到告警信息并定位；3.系统自动通知最近的服务人员和医疗机构；4.服务人员在规定时间内到达现场；5.根据情况进行现场处理或转送到医院；6.事后进行回访和记录归档。应急响应时间目标：城区15分钟内到达，郊区30分钟内到达。'
      },
      {
        docKey: 'knowledge-default-facility',
        title: '养老设施使用规定',
        type: 'regulation',
        content: '养老设施使用规定：社区养老服务中心开放时间为每日8:00-18:00，老年人凭身份证或服务卡进入。设施包括棋牌室、阅览室、康复室、餐厅等。使用康复设备需在工作人员指导下进行。餐厅提供助餐服务，每餐收费标准为8-15元。预约使用场地需提前1天联系社区服务中心。'
      }
    ];

    defaultKnowledgeItems.forEach((item) => {
      sourceDocs.push(makeDocumentPayload({
        docKey: item.docKey,
        sourceType: 'knowledge',
        sourceTable: 'knowledge_base',
        sourceId: 'default',
        title: item.title,
        content: [
          '数据类型: 知识库条目',
          `标题: ${item.title}`,
          `类型: ${item.type}`,
          `正文: ${safeText(item.content, 800)}`
        ].join('\n'),
        metadata: {
          module: 'knowledge',
          keywords: ['规则', '政策', '经验', '流程']
        }
      }));
    });
  } else {
    knowledgeRows.forEach((row) => {
      sourceDocs.push(makeDocumentPayload({
        docKey: `knowledge-${row.id}`,
        sourceType: 'knowledge',
        sourceTable: 'knowledge_base',
        sourceId: row.id,
        title: row.title || `知识条目 ${row.id}`,
        content: [
          '数据类型: 知识库条目',
          `ID: ${row.id}`,
          `标题: ${safeText(row.title, 120)}`,
          `类型: ${safeText(row.type, 40)}`,
          `正文: ${safeText(row.content, 800)}`,
          `地址: ${safeText(row.address, 120)}`,
          `电话: ${safeText(row.phone, 60)}`,
          `坐标: ${safeNumber(row.lng, 6)}, ${safeNumber(row.lat, 6)}`
        ].join('\n'),
        metadata: {
          module: 'knowledge',
          keywords: ['规则', '政策', '经验', '流程']
        }
      }));
    });
  }

  return sourceDocs;
}

async function loadSimulationDocuments() {
  const docs = [];
  const limit = Math.min(RAG_ROW_LIMIT, 80);

  const boundaryMetricsRows = await fetchRows(
    `SELECT
       b.id,
       b.name,
       COUNT(DISTINCT e.id) AS elderly_count,
       COUNT(DISTINCT f.id) AS facility_count,
       COUNT(DISTINCT h.id) AS hospital_count,
       COUNT(DISTINCT a.id) FILTER (WHERE a.trigger_time >= NOW() - INTERVAL '30 days') AS alarm_count_30d
     FROM boundaries b
     LEFT JOIN elderly e ON b.geom IS NOT NULL AND e.geom IS NOT NULL AND ST_Contains(b.geom, e.geom)
     LEFT JOIN facilities f ON b.geom IS NOT NULL AND f.geom IS NOT NULL AND ST_Contains(b.geom, f.geom)
     LEFT JOIN hospitals h ON b.geom IS NOT NULL AND h.geom IS NOT NULL AND ST_Contains(b.geom, h.geom)
     LEFT JOIN alarm_records a ON b.geom IS NOT NULL AND a.geom IS NOT NULL AND ST_Contains(b.geom, a.geom)
     GROUP BY b.id, b.name
     ORDER BY alarm_count_30d DESC NULLS LAST, elderly_count DESC NULLS LAST
     LIMIT $1`,
    [limit]
  );

  boundaryMetricsRows.forEach((row) => {
    const elderlyCount = Number(row.elderly_count || 0);
    const facilityCount = Number(row.facility_count || 0);
    const hospitalCount = Number(row.hospital_count || 0);
    const alarmCount = Number(row.alarm_count_30d || 0);
    const elderlyPerFacility = facilityCount > 0 ? elderlyCount / facilityCount : null;
    const riskLevel = alarmCount >= 10 ? 'high' : alarmCount >= 4 ? 'medium' : 'low';

    docs.push(makeDocumentPayload({
      docKey: `sim-boundary-${row.id}`,
      sourceType: 'simulation',
      sourceTable: 'boundaries',
      sourceId: row.id,
      title: `区域模拟评估 ${row.name || row.id}`,
      content: [
        '数据类型: 基于数据库实时聚合的区域模拟评估',
        `区域: ${safeText(row.name, 80)}`,
        `老年人数量: ${elderlyCount}`,
        `养老设施数量: ${facilityCount}`,
        `医院数量: ${hospitalCount}`,
        `近30天告警数量: ${alarmCount}`,
        `老人/设施比: ${elderlyPerFacility == null ? '无设施' : elderlyPerFacility.toFixed(2)}`,
        `模拟风险等级: ${riskLevel}`,
        '评估依据: 通过行政边界空间叠加统计真实业务表数据得到。'
      ].join('\n'),
      metadata: {
        module: 'spatial_governance',
        tags: ['simulation', 'boundary', 'risk', 'coverage'],
        simulatedFrom: ['boundaries', 'elderly', 'facilities', 'hospitals', 'alarm_records']
      }
    }));
  });

  const alarmTrendRows = await fetchRows(
    `SELECT
       DATE(trigger_time) AS day,
       COUNT(*) AS alarm_total,
       COUNT(*) FILTER (
         WHERE LOWER(COALESCE(level, '')) IN ('high', 'critical')
       ) AS high_alarm_total
     FROM alarm_records
     WHERE trigger_time >= NOW() - INTERVAL '30 days'
     GROUP BY DATE(trigger_time)
     ORDER BY day DESC
     LIMIT 30`
  );

  if (alarmTrendRows.length > 0) {
    const trendText = alarmTrendRows
      .slice(0, 14)
      .map((row) => `${row.day}: 总告警${row.alarm_total}，高风险${row.high_alarm_total}`)
      .join('；');
    docs.push(makeDocumentPayload({
      docKey: 'sim-alarm-trend-30d',
      sourceType: 'simulation',
      sourceTable: 'alarm_records',
      sourceId: 'trend-30d',
      title: '告警趋势模拟（30天）',
      content: [
        '数据类型: 告警趋势模拟摘要',
        '统计周期: 最近30天',
        `趋势摘要: ${trendText}`,
        '用途: 用于预测预警模块中的时段风险判断与资源排班建议。'
      ].join('\n'),
      metadata: {
        module: 'prediction_warning',
        tags: ['simulation', 'alarm_trend', 'warning']
      }
    }));
  }

  const dispatchPerfRows = await fetchRows(
    `SELECT
       COUNT(*) AS total_dispatch,
       COUNT(*) FILTER (
         WHERE LOWER(COALESCE(status, '')) IN ('completed', 'done', 'success')
       ) AS completed_dispatch,
       AVG(success_rate) AS avg_success_rate,
       AVG(
         EXTRACT(EPOCH FROM (
           COALESCE(actual_arrival_time, estimated_arrival_time) - dispatch_time
         )) / 60.0
       ) AS avg_arrival_minutes
     FROM dispatch_records
     WHERE dispatch_time >= NOW() - INTERVAL '90 days'`
  );

  if (dispatchPerfRows.length > 0) {
    const row = dispatchPerfRows[0];
    docs.push(makeDocumentPayload({
      docKey: 'sim-dispatch-performance-90d',
      sourceType: 'simulation',
      sourceTable: 'dispatch_records',
      sourceId: 'perf-90d',
      title: '应急派单绩效模拟（90天）',
      content: [
        '数据类型: 派单绩效模拟摘要',
        '统计周期: 最近90天',
        `派单总量: ${safeText(row.total_dispatch, 30)}`,
        `已完成派单: ${safeText(row.completed_dispatch, 30)}`,
        `平均成功率: ${safeNumber(row.avg_success_rate, 3)}`,
        `平均到达时长(分钟): ${safeNumber(row.avg_arrival_minutes, 2)}`,
        '用途: 用于应急响应模块中的智能派单优化与人员排班建议。'
      ].join('\n'),
      metadata: {
        module: 'emergency_response',
        tags: ['simulation', 'dispatch', 'performance']
      }
    }));
  }

  return docs;
}

async function buildSourceDocuments() {
  const [entityDocs, simulationDocs] = await Promise.all([
    loadEntityDocuments(),
    loadSimulationDocuments()
  ]);

  const docs = [...entityDocs, ...simulationDocs];
  if (docs.length === 0) {
    docs.push(makeDocumentPayload({
      docKey: 'system-empty-fallback',
      sourceType: 'system',
      sourceTable: 'system',
      sourceId: 'empty',
      title: '知识库回退文档',
      content: '当前业务数据库暂无可用数据，请先导入业务数据后再执行 RAG 问答。',
      metadata: {
        module: 'system',
        tags: ['fallback']
      }
    }));
  }
  return docs;
}

async function splitDocuments(sourceDocs) {
  const baseDocs = sourceDocs.map((doc) => new Document({
    pageContent: doc.content,
    metadata: {
      ...doc.metadata,
      docKey: doc.docKey,
      title: doc.title,
      sourceType: doc.sourceType,
      sourceTable: doc.sourceTable,
      sourceId: doc.sourceId
    }
  }));

  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: RAG_CHUNK_SIZE,
    chunkOverlap: RAG_CHUNK_OVERLAP,
    separators: ['\n\n', '\n', '。', '；', '，', ' ', '']
  });

  return splitter.splitDocuments(baseDocs);
}

async function persistKnowledgeBase(sourceDocs, chunkDocs, vectors) {
  await transaction(async (client) => {
    await client.query('DELETE FROM rag_chunks');
    await client.query('DELETE FROM rag_documents');

    const docIdByKey = new Map();
    for (const doc of sourceDocs) {
      const result = await client.query(
        `INSERT INTO rag_documents (doc_key, source_type, source_table, source_id, title, content, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
         RETURNING id`,
        [
          doc.docKey,
          doc.sourceType,
          doc.sourceTable,
          doc.sourceId,
          doc.title,
          doc.content,
          JSON.stringify(doc.metadata || {})
        ]
      );
      docIdByKey.set(doc.docKey, result.rows[0].id);
    }

    for (let index = 0; index < chunkDocs.length; index += 1) {
      const doc = chunkDocs[index];
      const metadata = doc.metadata || {};
      const docKey = metadata.docKey;
      const documentId = docIdByKey.get(docKey);
      if (!documentId) continue;
      const embedding = vectors[index] || [];
      await client.query(
        `INSERT INTO rag_chunks (document_id, chunk_index, content, metadata, embedding, vector_norm)
         VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6)`,
        [
          documentId,
          index,
          doc.pageContent,
          JSON.stringify(metadata),
          JSON.stringify(embedding),
          vectorNorm(embedding)
        ]
      );
    }
  });
}

function selectBestSnippet(content) {
  const text = safeText(content || '', RAG_SNIPPET_LIMIT);
  return text;
}

function normalizeScore(rawScore) {
  const score = Number(rawScore);
  if (!Number.isFinite(score)) return null;
  return Number(score.toFixed(4));
}

async function tryLoadVectorStoreFromCache() {
  const cachedRows = await fetchRows(
    `SELECT
       c.id AS chunk_id,
       c.content AS chunk_content,
       c.metadata AS chunk_metadata,
       c.embedding AS chunk_embedding,
       d.doc_key,
       d.title,
       d.source_type,
       d.source_table,
       d.source_id
     FROM rag_chunks c
     JOIN rag_documents d ON d.id = c.document_id
     ORDER BY c.id ASC`
  );

  if (cachedRows.length === 0) return false;

  const embeddings = new ResilientEmbeddings();
  const vectorStore = new MemoryVectorStore(embeddings);

  const docs = [];
  const vectors = [];

  cachedRows.forEach((row) => {
    const vector = parseJsonArray(row.chunk_embedding);
    if (!vector.length) return;
    const metadata = row.chunk_metadata && typeof row.chunk_metadata === 'object'
      ? row.chunk_metadata
      : {};
    const doc = new Document({
      pageContent: row.chunk_content,
      metadata: {
        ...metadata,
        chunkId: row.chunk_id,
        docKey: row.doc_key,
        title: row.title,
        sourceType: row.source_type,
        sourceTable: row.source_table,
        sourceId: row.source_id
      }
    });
    docs.push(doc);
    vectors.push(vector);
  });

  if (!docs.length || !vectors.length) {
    return false;
  }

  await vectorStore.addVectors(vectors, docs);

  ragState.vectorStore = vectorStore;
  ragState.chunkDocs = docs;
  ragState.totalChunks = docs.length;
  ragState.totalDocuments = new Set(docs.map((doc) => doc.metadata?.docKey)).size;
  ragState.status = 'ready';
  ragState.lastBuildAt = new Date().toISOString();
  ragState.embeddingMode = 'cached';
  ragState.buildSource = 'db-cache';
  ragState.lastError = null;
  return true;
}

async function rebuildKnowledgeBase({ trigger = 'manual' } = {}) {
  if (ragState.buildPromise) {
    return ragState.buildPromise;
  }

  ragState.status = 'building';
  ragState.lastError = null;
  ragState.buildSource = trigger;

  ragState.buildPromise = (async () => {
    await ensureRagTables();
    const sourceDocs = await buildSourceDocuments();
    const chunkDocs = await splitDocuments(sourceDocs);
    const embeddings = new ResilientEmbeddings();
    const vectorStore = new MemoryVectorStore(embeddings);
    const vectors = await embeddings.embedDocuments(chunkDocs.map((doc) => doc.pageContent));

    await vectorStore.addVectors(vectors, chunkDocs);
    await persistKnowledgeBase(sourceDocs, chunkDocs, vectors);

    ragState.vectorStore = vectorStore;
    ragState.chunkDocs = chunkDocs;
    ragState.totalDocuments = sourceDocs.length;
    ragState.totalChunks = chunkDocs.length;
    ragState.status = 'ready';
    ragState.lastBuildAt = new Date().toISOString();
    ragState.embeddingMode = embeddings.fallbackUsed ? 'hash-fallback' : 'ollama';
    ragState.lastError = embeddings.lastError || null;
    ragState.retrievalCount = 0;

    return getRagStatus();
  })();

  try {
    const result = await ragState.buildPromise;
    return result;
  } catch (error) {
    ragState.status = 'error';
    ragState.lastError = error instanceof Error ? error.message : String(error);
    throw error;
  } finally {
    ragState.buildPromise = null;
  }
}

async function ensureKnowledgeBaseReady() {
  if (ragState.vectorStore && ragState.status === 'ready') {
    return;
  }
  if (ragState.buildPromise) {
    await ragState.buildPromise;
    return;
  }

  await ensureRagTables();
  const loaded = await tryLoadVectorStoreFromCache();
  if (loaded) return;
  await rebuildKnowledgeBase({ trigger: 'auto-build' });
}

async function retrieveByQuestion(question, topK = RAG_TOP_K) {
  await ensureKnowledgeBaseReady();
  if (!ragState.vectorStore) return [];

  const hits = await ragState.vectorStore.similaritySearchWithScore(question, topK);
  ragState.retrievalCount += 1;

  return hits.map(([doc, score], index) => ({
    rank: index + 1,
    score: normalizeScore(score),
    title: safeText(doc?.metadata?.title || doc?.metadata?.docKey || 'Untitled Document', 120),
    sourceType: safeText(doc?.metadata?.sourceType, 60),
    sourceTable: safeText(doc?.metadata?.sourceTable, 60),
    sourceId: doc?.metadata?.sourceId == null ? null : String(doc.metadata.sourceId),
    snippet: selectBestSnippet(doc?.pageContent || ''),
    docKey: doc?.metadata?.docKey || '',
    pageContent: doc?.pageContent || ''
  }));
}

function classifyIntent(question) {
  const text = String(question || '').toLowerCase();
  if (/(盲区|覆盖|均等|服务|设施|coverage|blind|equity|facility)/.test(text)) return 'service_coverage';
  if (/(应急|派单|路径|等时圈|急救|emergency|dispatch|route|isochrone)/.test(text)) return 'emergency_response';
  if (/(预测|预警|告警|趋势|风险|prediction|warning|alarm|trend|risk)/.test(text)) return 'prediction_warning';
  if (/(空间|边界|分级|权重|因子|分布|区域|spatial|boundary|weight|factor|distribution|area|region)/.test(text)) return 'spatial_governance';
  if (/(驾驶舱|总览|看板|dashboard|cockpit|overview)/.test(text)) return 'dashboard';
  if (/(知识库|政策|流程|规则|标准|指南|knowledge|policy|rule|standard|guide)/.test(text)) return 'spatial_governance';
  return 'general';
}

function formatIntentLabel(intent) {
  const intentMap = {
    service_coverage: '服务覆盖',
    emergency_response: '应急响应',
    prediction_warning: '预测预警',
    spatial_governance: '空间治理',
    dashboard: '综合驾驶舱',
    general: '通用问答'
  };
  return intentMap[intent] || intent;
}

function isUnsupportedNonRagQuestion(question) {
  const text = String(question || '').toLowerCase().trim();
  if (!text) return true;

  return /(天气|气温|首都|历史|地理常识|翻译|写诗|写一首|诗歌|诗|作文|小说|故事|散文|创作|歌词|笑话|星座|彩票|股票|基金|八卦|闲聊|感情|恋爱|编程题|算法题|数学题|英语作文|润色|生成代码|写代码|hello|hi|你好啊|你是谁|你会什么|能做什么|法国|美国|日本|欧洲|nba|足球)/i.test(text);
}

function hasMeaningfulSnippet(snippet) {
  const normalized = String(snippet || '').replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, '');
  return normalized.length >= 12;
}

function hasSufficientRagEvidence(intent, retrievalHits, toolOutputs = []) {
  if (intent === 'general') return false;
  if (!Array.isArray(retrievalHits) || retrievalHits.length === 0) return false;

  const validHits = retrievalHits.filter((item) => hasMeaningfulSnippet(item?.snippet));
  if (validHits.length === 0) return false;

  const hasKnowledgeHit = retrievalHits.some((item) => item.sourceTable === 'knowledge_base');
  if (hasKnowledgeHit) return true;

  if (validHits.length >= 2) return true;

  const dbStatsTool = toolOutputs.find((item) => item.name === 'db_statistics_tool');
  if (dbStatsTool?.output) {
    const stats = dbStatsTool.output;
    if (stats.elderlyTotal > 0 || stats.facilityTotal > 0 || stats.alarm30dTotal > 0) {
      return true;
    }
  }

  const spatialTool = toolOutputs.find((item) => item.name === 'spatial_governance_tool');
  if (spatialTool?.output?.matchedBoundaries?.length > 0) {
    return true;
  }

  return false;
}

function buildFallbackReason(reason) {
  if (reason === 'out_of_scope') {
    return '问题超出当前养老服务空间治理知识库范围，已切换为通用回答。';
  }

  return '当前知识库未检索到足够依据，已切换为通用回答。';
}

function planAgentTools(question) {
  const intent = classifyIntent(question);
  const selected = [
    {
      name: 'rag_retrieval_tool',
      reason: '先从向量知识库中检索与问题最相关的事实。'
    }
  ];

  if (/(多少|数量|占比|趋势|排名|统计|分布|总数|变化|count|total|ratio|trend|rank)/i.test(question)) {
    selected.push({
      name: 'db_statistics_tool',
      reason: '问题涉及数量、趋势或占比，需要读取数据库实时统计指标。'
    });
  }

  if (['spatial_governance', 'service_coverage', 'emergency_response', 'prediction_warning'].includes(intent)) {
    selected.push({
      name: 'spatial_governance_tool',
      reason: '问题涉及空间治理或区域差异，需要补充边界尺度指标。'
    });
  }

  return {
    intent,
    selectedTools: selected
  };
}

async function buildAgentTools() {
  const ragRetrievalTool = tool(
    async (input) => {
      const question = safeText(input.question || '', 400);
      const hits = await retrieveByQuestion(question, RAG_TOP_K);
      return {
        question,
        hitCount: hits.length,
        hits: hits.map((hit) => ({
          rank: hit.rank,
          score: hit.score,
          title: hit.title,
          sourceTable: hit.sourceTable,
          sourceId: hit.sourceId,
          snippet: hit.snippet
        }))
      };
    },
    {
      name: 'rag_retrieval_tool',
      description: '从养老服务空间治理知识库中检索与问题相关的事实片段。',
      schema: z.object({
        question: z.string()
      })
    }
  );

  const dbStatisticsTool = tool(
    async () => {
      const [elderlyCountRows, facilityCountRows, alarmCountRows, emergencyCountRows] = await Promise.all([
        fetchRows('SELECT COUNT(*)::int AS total FROM elderly'),
        fetchRows('SELECT COUNT(*)::int AS total FROM facilities'),
        fetchRows(`SELECT COUNT(*)::int AS total FROM alarm_records WHERE trigger_time >= NOW() - INTERVAL '30 days'`),
        fetchRows(`SELECT COUNT(*)::int AS total FROM emergencies WHERE created_at >= NOW() - INTERVAL '30 days'`)
      ]);
      return {
        elderlyTotal: Number(elderlyCountRows[0]?.total || 0),
        facilityTotal: Number(facilityCountRows[0]?.total || 0),
        alarm30dTotal: Number(alarmCountRows[0]?.total || 0),
        emergency30dTotal: Number(emergencyCountRows[0]?.total || 0)
      };
    },
    {
      name: 'db_statistics_tool',
      description: '读取数据库中的老人、设施、告警、应急等实时统计指标。',
      schema: z.object({
        question: z.string().optional()
      })
    }
  );

  const spatialGovernanceTool = tool(
    async (input) => {
      const question = String(input.question || '');
      const boundaryRows = await fetchRows(
        `SELECT
           b.id,
           b.name,
           COUNT(DISTINCT e.id) AS elderly_count,
           COUNT(DISTINCT f.id) AS facility_count,
           COUNT(DISTINCT a.id) FILTER (WHERE a.trigger_time >= NOW() - INTERVAL '30 days') AS alarm_count_30d
         FROM boundaries b
         LEFT JOIN elderly e ON b.geom IS NOT NULL AND e.geom IS NOT NULL AND ST_Contains(b.geom, e.geom)
         LEFT JOIN facilities f ON b.geom IS NOT NULL AND f.geom IS NOT NULL AND ST_Contains(b.geom, f.geom)
         LEFT JOIN alarm_records a ON b.geom IS NOT NULL AND a.geom IS NOT NULL AND ST_Contains(b.geom, a.geom)
         GROUP BY b.id, b.name
         ORDER BY alarm_count_30d DESC NULLS LAST, elderly_count DESC NULLS LAST
         LIMIT 12`
      );

      const normalized = boundaryRows.map((row) => ({
        boundaryId: row.id,
        boundaryName: row.name,
        elderlyCount: Number(row.elderly_count || 0),
        facilityCount: Number(row.facility_count || 0),
        alarm30d: Number(row.alarm_count_30d || 0)
      }));

      const hitRows = normalized.filter((row) => question.includes(String(row.boundaryName || '')));

      return {
        mentionMatched: hitRows.length > 0,
        matchedBoundaries: hitRows.length > 0 ? hitRows : normalized.slice(0, 5),
        topRiskBoundaries: normalized.slice(0, 5)
      };
    },
    {
      name: 'spatial_governance_tool',
      description: '返回边界尺度的空间治理指标，如老人数量、设施数量、近30天告警数。',
      schema: z.object({
        question: z.string()
      })
    }
  );

  return {
    ragRetrievalTool,
    dbStatisticsTool,
    spatialGovernanceTool
  };
}

function buildAnswerGenerationContext({
  message,
  history,
  context,
  retrievalHits,
  toolOutputs,
  allowThinkingStream = false
}) {
  const systemPrompt = allowThinkingStream
    ? [
      '你是社区养老服务空间治理系统的AI助手。',
      '回答必须基于提供的RAG检索事实和数据库统计结果。',
      '如果问题超出本地数据库和RAG知识库覆盖范围，直接回答“无法回答”，不要扩展。',
      '如果提供的数据不足，请明确说明“当前RAG数据不足，建议先补充数据或重建知识库”。',
      '不要编造未在上下文出现的数据。',
      '不要使用任何外部常识补充答案。',
      '请先在<think></think>标签内输出你的思考过程，再输出最终答案。',
      '思考过程和最终答案都必须只基于当前RAG与数据库证据。'
    ].join('\n')
    : [
      '你是社区养老服务空间治理系统的AI助手。',
      '回答必须基于提供的RAG检索事实和数据库统计结果。',
      '如果问题超出本地数据库和RAG知识库覆盖范围，直接回答“无法回答”，不要扩展。',
      '如果提供的数据不足，请明确说明“当前RAG数据不足，建议先补充数据或重建知识库”。',
      '请用中文输出，先给结论，再给依据，再给下一步建议。',
      '不要编造未在上下文出现的数据。',
      '不要使用任何外部常识补充答案。',
      '只输出最终答复，不要输出你的思考过程、推理草稿或自我分析。',
      '禁止输出“用户问的是/从上下文来看/我需要先分析”这类自述前缀。'
    ].join('\n');

  const routeContext = [
    context?.routePath ? `当前页面路由: ${context.routePath}` : '',
    context?.routeName ? `当前页面名称: ${context.routeName}` : ''
  ].filter(Boolean).join('\n');

  const historyText = (Array.isArray(history) ? history : [])
    .slice(-6)
    .map((item) => {
      const role = String(item?.role || '').toLowerCase() === 'assistant' ? '助手' : '用户';
      const content = safeText(item?.content || '', 320);
      return `${role}: ${content}`;
    })
    .join('\n');

  const retrievalContextText = retrievalHits
    .slice(0, RAG_TOP_K)
    .map((item) => `[#${item.rank}] ${item.title} (${item.sourceTable}:${item.sourceId || '-'})\n${safeText(item.snippet, 280)}`)
    .join('\n\n');

  const toolContextText = toolOutputs
    .map((item) => `${item.name}: ${safeText(JSON.stringify(item.output), 1200)}`)
    .join('\n');

  const finalPrompt = [
    routeContext ? `页面上下文:\n${routeContext}` : '',
    retrievalContextText ? `RAG检索上下文:\n${retrievalContextText}` : '',
    toolContextText ? `Agent工具结果:\n${toolContextText}` : '',
    `用户问题: ${message}`
  ].filter(Boolean).join('\n\n');

  return {
    systemPrompt,
    historyText,
    finalPrompt
  };
}

function buildGeneralAnswerContext({
  message,
  history,
  context,
  fallbackReason = '',
  allowThinkingStream = false
}) {
  const systemPrompt = allowThinkingStream
    ? [
      '你是一个通用 AI 助手。',
      '当前本地知识库已先执行检索，但没有命中足够可用数据，因此你可以直接基于通用知识回答。',
      '如果你不确定，请明确说明不确定。',
      '不要输出“用户可能是在测试系统”“我认为”“从页面来看”这类分析性自述。',
      '请先在<think></think>标签内输出思考过程，再输出最终答案。'
    ].join('\n')
    : [
      '你是一个通用 AI 助手。',
      '当前本地知识库已先执行检索，但没有命中足够可用数据，因此你可以直接基于通用知识回答。',
      '如果你不确定，请明确说明不确定。',
      '只输出最终答复，不要输出你的分析过程或自我解释。',
      '不要输出“用户可能是在测试系统”“我认为”“从页面来看”这类分析性自述。',
      '请用中文输出，先给结论，再给简要说明。'
    ].join('\n');

  const routeContext = [
    context?.routePath ? `当前页面路由: ${context.routePath}` : '',
    context?.routeName ? `当前页面名称: ${context.routeName}` : ''
  ].filter(Boolean).join('\n');

  const historyText = (Array.isArray(history) ? history : [])
    .slice(-6)
    .map((item) => {
      const role = String(item?.role || '').toLowerCase() === 'assistant' ? '助手' : '用户';
      const content = safeText(item?.content || '', 320);
      return `${role}: ${content}`;
    })
    .join('\n');

  const finalPrompt = [
    fallbackReason ? `知识库状态: ${fallbackReason}` : '',
    routeContext ? `页面上下文:\n${routeContext}` : '',
    `用户问题: ${message}`
  ].filter(Boolean).join('\n\n');

  return {
    systemPrompt,
    historyText,
    finalPrompt
  };
}

async function invokeOllamaGenerateFallback({
  model,
  systemPrompt,
  historyText,
  userPrompt
}) {
  const prompt = [
    systemPrompt,
    historyText ? `\n历史对话:\n${historyText}` : '',
    `\n用户问题与数据上下文:\n${userPrompt}`,
    '\n请输出结构化、可执行、简洁的中文答案。'
  ].join('\n');

  const response = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model,
      prompt,
      stream: false,
      options: {
        temperature: 0.2
      }
    })
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`ollama fallback failed: ${text}`);
  }
  const payload = await response.json();
  return safeText(payload?.response || '', 6000);
}

async function streamOllamaThinkingAndAnswer({
  model,
  prompt,
  signal,
  onThinkingStart,
  onThinkingDelta,
  onThinkingEnd
}) {
  const response = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model,
      prompt,
      stream: true,
      options: {
        temperature: 0.2
      }
    }),
    signal
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`ollama stream failed: ${text}`);
  }

  if (!response.body) {
    throw new Error('ollama stream body is empty');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let jsonBuffer = '';
  let textBuffer = '';
  let answerBuffer = '';
  let inThinking = false;
  let thinkingStarted = false;
  let thinkingFinished = false;
  let currentThinkingCloseTag = '</think>';
  const thinkingTagPairs = [
    { open: '<think>', close: '</think>' },
    { open: '<thinking>', close: '</thinking>' },
    { open: '<thought>', close: '</thought>' },
    { open: '<思考过程>', close: '</思考过程>' },
    { open: '<思考>', close: '</思考>' }
  ];

  const processTextChunk = (chunk) => {
    textBuffer += chunk;

    while (textBuffer.length > 0) {
      if (inThinking) {
        const closeIndex = textBuffer.indexOf(currentThinkingCloseTag);
        if (closeIndex === -1) {
          if (textBuffer) {
            if (!thinkingStarted) {
              thinkingStarted = true;
              onThinkingStart?.();
            }
            onThinkingDelta?.(textBuffer);
            textBuffer = '';
          }
          return;
        }

        const delta = textBuffer.slice(0, closeIndex);
        if (delta) {
          if (!thinkingStarted) {
            thinkingStarted = true;
            onThinkingStart?.();
          }
          onThinkingDelta?.(delta);
        }
        textBuffer = textBuffer.slice(closeIndex + currentThinkingCloseTag.length);
        inThinking = false;
        currentThinkingCloseTag = '</think>';
        if (!thinkingFinished) {
          thinkingFinished = true;
          onThinkingEnd?.();
        }
        continue;
      }

      let matchedTag = null;
      let matchedIndex = -1;
      for (const pair of thinkingTagPairs) {
        const currentIndex = textBuffer.indexOf(pair.open);
        if (currentIndex === -1) continue;
        if (matchedIndex === -1 || currentIndex < matchedIndex) {
          matchedIndex = currentIndex;
          matchedTag = pair;
        }
      }

      if (matchedIndex === -1 || !matchedTag) {
        answerBuffer += textBuffer;
        textBuffer = '';
        return;
      }

      if (matchedIndex > 0) {
        answerBuffer += textBuffer.slice(0, matchedIndex);
      }
      textBuffer = textBuffer.slice(matchedIndex + matchedTag.open.length);
      inThinking = true;
      currentThinkingCloseTag = matchedTag.close;
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    jsonBuffer += decoder.decode(value, { stream: true });

    while (jsonBuffer.includes('\n')) {
      const lineEnd = jsonBuffer.indexOf('\n');
      const line = jsonBuffer.slice(0, lineEnd).trim();
      jsonBuffer = jsonBuffer.slice(lineEnd + 1);

      if (!line) continue;

      const payload = JSON.parse(line);
      if (typeof payload.response === 'string' && payload.response) {
        processTextChunk(payload.response);
      }
    }
  }

  if (jsonBuffer.trim()) {
    const payload = JSON.parse(jsonBuffer.trim());
    if (typeof payload.response === 'string' && payload.response) {
      processTextChunk(payload.response);
    }
  }

  if (inThinking && !thinkingFinished) {
    thinkingFinished = true;
    onThinkingEnd?.();
  }

  if (textBuffer) {
    answerBuffer += textBuffer;
  }

  return {
    answer: sanitizeAssistantAnswer(answerBuffer),
    hasThinking: thinkingStarted
  };
}

async function generateAnswerFromRag({
  message,
  model,
  history,
  context,
  retrievalHits,
  toolOutputs
}) {
  const {
    systemPrompt,
    historyText,
    finalPrompt
  } = buildAnswerGenerationContext({
    message,
    history,
    context,
    retrievalHits,
    toolOutputs,
    allowThinkingStream: false
  });

  try {
    const llm = new ChatOllama({
      baseUrl: OLLAMA_BASE_URL,
      model,
      temperature: 0.2
    });
    const messages = [
      new SystemMessage(systemPrompt)
    ];

    (Array.isArray(history) ? history : []).slice(-6).forEach((item) => {
      const role = String(item?.role || '').toLowerCase();
      const content = safeText(item?.content || '', 320);
      if (!content || content === '-') return;
      if (role === 'assistant') {
        messages.push(new AIMessage(content));
      } else {
        messages.push(new HumanMessage(content));
      }
    });

    messages.push(new HumanMessage(finalPrompt));
    const response = await llm.invoke(messages);
    const output = sanitizeAssistantAnswer(contentFromMessageOutput(response?.content));
    if (output) return output;
  } catch (error) {
    console.warn('ChatOllama invoke failed, fallback to /api/generate:', error.message || error);
  }

  const fallbackOutput = await invokeOllamaGenerateFallback({
    model,
    systemPrompt,
    historyText,
    userPrompt: finalPrompt
  });
  return sanitizeAssistantAnswer(fallbackOutput);
}

async function generateGeneralAnswer({
  message,
  model,
  history,
  context,
  fallbackReason
}) {
  const {
    systemPrompt,
    historyText,
    finalPrompt
  } = buildGeneralAnswerContext({
    message,
    history,
    context,
    fallbackReason,
    allowThinkingStream: false
  });

  try {
    const llm = new ChatOllama({
      baseUrl: OLLAMA_BASE_URL,
      model,
      temperature: 0.4
    });
    const messages = [
      new SystemMessage(systemPrompt)
    ];

    (Array.isArray(history) ? history : []).slice(-6).forEach((item) => {
      const role = String(item?.role || '').toLowerCase();
      const content = safeText(item?.content || '', 320);
      if (!content || content === '-') return;
      if (role === 'assistant') {
        messages.push(new AIMessage(content));
      } else {
        messages.push(new HumanMessage(content));
      }
    });

    messages.push(new HumanMessage(finalPrompt));
    const response = await llm.invoke(messages);
    const output = sanitizeAssistantAnswer(contentFromMessageOutput(response?.content));
    if (output) return output;
  } catch (error) {
    console.warn('ChatOllama general invoke failed, fallback to /api/generate:', error.message || error);
  }

  const fallbackOutput = await invokeOllamaGenerateFallback({
    model,
    systemPrompt,
    historyText,
    userPrompt: finalPrompt
  });
  return sanitizeAssistantAnswer(fallbackOutput);
}

function buildReasoningSummary(plan, toolRuns, retrievalHits) {
  const steps = [
    '步骤1: 根据问题意图选择检索与分析工具。',
    '步骤2: 从向量知识库中检索与问题最相关的数据片段。',
    '步骤3: 结合数据库实时统计和空间治理指标进行综合判断。',
    '步骤4: 生成结构化答复，并附带可追溯的来源依据。'
  ];

  const toolSummaries = toolRuns.map((item) => {
    const outputPreview = safeText(JSON.stringify(item.output), 260);
    return {
      tool: item.name,
      reason: item.reason,
      outputPreview
    };
  });

  const retrieval = retrievalHits.slice(0, 6).map((item) => ({
    rank: item.rank,
    title: item.title,
    sourceTable: item.sourceTable,
    sourceId: item.sourceId,
    score: item.score,
    snippet: item.snippet
  }));

  return {
    note: '以下为可解释过程摘要（非模型完整内部推理链）。',
    intent: formatIntentLabel(plan.intent),
    steps,
    selectedTools: plan.selectedTools.map((item) => item.name),
    toolRuns: toolSummaries,
    retrieval
  };
}

async function prepareRagChatSession({
  message,
  model = DEFAULT_CHAT_MODEL,
  history = [],
  context = {}
}) {
  await ensureKnowledgeBaseReady();

  const plan = planAgentTools(message);
  const tools = await buildAgentTools();
  const toolRuns = [];

  for (const selected of plan.selectedTools) {
    let output = null;
    if (selected.name === 'rag_retrieval_tool') {
      output = await tools.ragRetrievalTool.invoke({ question: message });
    } else if (selected.name === 'db_statistics_tool') {
      output = await tools.dbStatisticsTool.invoke({ question: message });
    } else if (selected.name === 'spatial_governance_tool') {
      output = await tools.spatialGovernanceTool.invoke({ question: message });
    }

    toolRuns.push({
      name: selected.name,
      reason: selected.reason,
      output
    });
  }

  const retrievalOutput = toolRuns.find((item) => item.name === 'rag_retrieval_tool')?.output;
  const retrievalHits = Array.isArray(retrievalOutput?.hits)
    ? retrievalOutput.hits.map((item) => ({
      rank: item.rank,
      title: item.title,
      sourceTable: item.sourceTable,
      sourceId: item.sourceId,
      score: item.score,
      snippet: item.snippet
    }))
    : [];

  let answerMode = 'rag-grounded';
  let fallbackReason = '';

  if (plan.intent === 'general' || isUnsupportedNonRagQuestion(message)) {
    answerMode = 'general-fallback';
    fallbackReason = buildFallbackReason('out_of_scope');
  } else if (!hasSufficientRagEvidence(plan.intent, retrievalHits, toolRuns)) {
    answerMode = 'general-fallback';
    fallbackReason = buildFallbackReason('insufficient_evidence');
  }

  return {
    model,
    message,
    history,
    context,
    plan,
    toolRuns,
    retrievalHits,
    createdAt: new Date().toISOString(),
    answerMode,
    fallbackReason
  };
}

async function chatWithRagAgent({
  message,
  model = DEFAULT_CHAT_MODEL,
  history = [],
  context = {}
}) {
  const session = await prepareRagChatSession({
    message,
    model,
    history,
    context
  });

  const answer = session.answerMode === 'rag-grounded'
    ? await generateAnswerFromRag({
      message: session.message,
      model: session.model,
      history: session.history,
      context: session.context,
      retrievalHits: session.retrievalHits,
      toolOutputs: session.toolRuns
    })
    : await generateGeneralAnswer({
      message: session.message,
      model: session.model,
      history: session.history,
      context: session.context,
      fallbackReason: session.fallbackReason
    });

  return {
    model: session.model,
    content: answer,
    mode: session.answerMode === 'rag-grounded' ? 'langchain-rag-agent' : 'general-fallback',
    createdAt: session.createdAt,
    sources: session.answerMode === 'rag-grounded' ? session.retrievalHits : [],
    reasoningSummary: session.answerMode === 'rag-grounded'
      ? buildReasoningSummary(session.plan, session.toolRuns, session.retrievalHits)
      : null
  };
}

async function streamChatWithRagAgent({
  message,
  model = DEFAULT_CHAT_MODEL,
  history = [],
  context = {},
  signal,
  onEvent
}) {
  const session = await prepareRagChatSession({
    message,
    model,
    history,
    context
  });

  const emitTrace = (label, phase, state = 'running') => {
    onEvent?.({
      type: 'trace',
      label,
      phase,
      state,
      at: new Date().toISOString()
    });
  };

  emitTrace('已完成问题解析与工具规划', 'plan', 'done');
  emitTrace('已完成 RAG 检索与证据校验', 'rag', 'done');

  onEvent?.({
    type: 'meta',
    mode: session.answerMode === 'rag-grounded' ? 'langchain-rag-agent' : 'general-fallback',
    model: session.model,
    createdAt: session.createdAt
  });
  onEvent?.({
    type: 'status',
    phase: 'rag_ready',
    label: session.answerMode === 'rag-grounded'
      ? 'RAG检索完成，DeepSeek 开始基于知识库思考'
      : '知识库证据不足，切换为通用回答'
  });
  emitTrace('正在组织最终回答', 'answer_generate', 'running');

  const {
    systemPrompt,
    historyText,
    finalPrompt
  } = session.answerMode === 'rag-grounded'
    ? buildAnswerGenerationContext({
      message: session.message,
      history: session.history,
      context: session.context,
      retrievalHits: session.retrievalHits,
      toolOutputs: session.toolRuns,
      allowThinkingStream: true
    })
    : buildGeneralAnswerContext({
      message: session.message,
      history: session.history,
      context: session.context,
      fallbackReason: session.fallbackReason,
      allowThinkingStream: true
    });

  const streamPrompt = [
    systemPrompt,
    historyText ? `\n历史对话:\n${historyText}` : '',
    `\n用户问题与数据上下文:\n${finalPrompt}`,
    '\n你必须严格按照以下格式输出：',
    '<think>这里写基于RAG和数据库证据的思考过程</think>',
    '这里写最终答案',
    '\n请输出结构化、可执行、简洁的中文答案。'
  ].join('\n');

  let answer = '';
  let hasThinking = false;

  try {
    const streamed = await streamOllamaThinkingAndAnswer({
      model: session.model,
      prompt: streamPrompt,
      signal,
      onThinkingStart: () => {
        hasThinking = true;
        emitTrace('模型开始输出思考内容', 'thinking', 'running');
        onEvent?.({
          type: 'thinking_start'
        });
      },
      onThinkingDelta: (delta) => {
        if (!delta) return;
        onEvent?.({
          type: 'thinking_delta',
          delta
        });
      },
      onThinkingEnd: () => {
        emitTrace('模型思考完成，正在整理最终答案', 'thinking', 'done');
        onEvent?.({
          type: 'thinking_end'
        });
      }
    });
    answer = streamed.answer;
    hasThinking = streamed.hasThinking;
  } catch (error) {
    console.warn('stream ollama failed, fallback to non-stream answer:', error.message || error);
    answer = session.answerMode === 'rag-grounded'
      ? await generateAnswerFromRag({
        message: session.message,
        model: session.model,
        history: session.history,
        context: session.context,
        retrievalHits: session.retrievalHits,
        toolOutputs: session.toolRuns
      })
      : await generateGeneralAnswer({
        message: session.message,
        model: session.model,
        history: session.history,
        context: session.context,
        fallbackReason: session.fallbackReason
      });
  }

  onEvent?.({
    type: 'answer',
    content: answer
  });
  emitTrace('答案生成完成', 'answer_generate', 'done');
  onEvent?.({
    type: 'sources',
    sources: session.answerMode === 'rag-grounded' ? session.retrievalHits : []
  });
  onEvent?.({
    type: 'reasoning_summary',
    reasoningSummary: session.answerMode === 'rag-grounded' && !hasThinking
      ? buildReasoningSummary(session.plan, session.toolRuns, session.retrievalHits)
      : null
  });
  onEvent?.({
    type: 'done'
  });

  return {
    model: session.model,
    content: answer,
    mode: session.answerMode === 'rag-grounded' ? 'langchain-rag-agent' : 'general-fallback',
    createdAt: session.createdAt,
    sources: session.answerMode === 'rag-grounded' ? session.retrievalHits : [],
    reasoningSummary: session.answerMode === 'rag-grounded' && !hasThinking
      ? buildReasoningSummary(session.plan, session.toolRuns, session.retrievalHits)
      : null
  };
}

function getRagStatus() {
  return {
    status: ragState.status,
    lastBuildAt: ragState.lastBuildAt,
    totalDocuments: ragState.totalDocuments,
    totalChunks: ragState.totalChunks,
    retrievalCount: ragState.retrievalCount,
    embeddingMode: ragState.embeddingMode,
    buildSource: ragState.buildSource,
    lastError: ragState.lastError
  };
}

async function warmupRagKnowledgeBase() {
  try {
    await ensureKnowledgeBaseReady();
  } catch (error) {
    console.warn('warmup rag failed:', error.message || error);
  }
}

module.exports = {
  chatWithRagAgent,
  streamChatWithRagAgent,
  rebuildKnowledgeBase,
  getRagStatus,
  warmupRagKnowledgeBase,
  ensureKnowledgeBaseReady,
  retrieveByQuestion
};
