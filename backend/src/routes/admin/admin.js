const express = require('express');
const bcrypt = require('bcryptjs');
const { query } = require('../../config/database');
const { authMiddleware, adminMiddleware } = require('../../middleware/auth.middleware');

const router = express.Router();

const TABLES = [
  'boundaries',
  'communities',
  'roads',
  'hospitals',
  'parks',
  'homes',
  'elderly',
  'staff',
  'family_members',
  'alarm_records',
  'emergencies',
  'facilities',
  'dispatch_records',
  'fences',
  'routes',
  'knowledge_base'
];

const SYSTEM_COLUMNS = new Set(['created_at', 'updated_at']);
const tableColumnsCache = new Map();

const isValidTable = (table) => TABLES.includes(table);

const isBcryptHash = (value) => /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(String(value || ''));

async function getTableColumns(table) {
  if (tableColumnsCache.has(table)) {
    return tableColumnsCache.get(table);
  }

  const result = await query(
    `
      SELECT
        column_name,
        data_type,
        udt_name,
        is_nullable,
        column_default
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1
      ORDER BY ordinal_position
    `,
    [table]
  );

  tableColumnsCache.set(table, result.rows);
  return result.rows;
}

function pickPayload(input, allowedColumns) {
  const output = {};
  for (const column of allowedColumns) {
    if (Object.prototype.hasOwnProperty.call(input, column) && input[column] !== undefined) {
      output[column] = input[column];
    }
  }
  return output;
}

async function normalizeStaffPayload(payload, isUpdate) {
  const normalized = { ...payload };

  if (Object.prototype.hasOwnProperty.call(normalized, 'password')) {
    const plainPassword = String(normalized.password || '').trim();
    if (plainPassword) {
      normalized.password_hash = await bcrypt.hash(plainPassword, 10);
    }
    delete normalized.password;
  }

  if (Object.prototype.hasOwnProperty.call(normalized, 'password_hash')) {
    const value = normalized.password_hash;
    if (value === null || value === undefined || String(value).trim() === '') {
      if (isUpdate) {
        delete normalized.password_hash;
      } else {
        normalized.password_hash = null;
      }
    } else if (!isBcryptHash(value)) {
      normalized.password_hash = await bcrypt.hash(String(value), 10);
    }
  }

  return normalized;
}

async function ensureIdForInsert(table, payload, columnsMeta) {
  const idMeta = columnsMeta.find((column) => column.column_name === 'id');
  if (!idMeta) {
    return payload;
  }

  if (Object.prototype.hasOwnProperty.call(payload, 'id')) {
    return payload;
  }

  if (idMeta.column_default) {
    return payload;
  }

  const result = await query(`SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM ${table}`);
  return {
    id: Number(result.rows[0].next_id),
    ...payload
  };
}

function parsePagination(queryParams) {
  const page = Math.max(Number.parseInt(queryParams.page, 10) || 1, 1);
  const pageSize = Math.min(Math.max(Number.parseInt(queryParams.pageSize, 10) || 20, 1), 200);
  const offset = (page - 1) * pageSize;
  return { page, pageSize, offset };
}

function parseSearch(queryParams) {
  return String(queryParams.search || '').trim();
}

router.get('/:table/schema', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const { table } = req.params;
    if (!isValidTable(table)) {
      return res.status(400).json({ error: '无效的数据表' });
    }

    const columnsMeta = await getTableColumns(table);
    const columns = columnsMeta.map((column) => ({
      name: column.column_name,
      dataType: column.data_type,
      udtName: column.udt_name,
      nullable: column.is_nullable === 'YES',
      hasDefault: Boolean(column.column_default),
      writable: !SYSTEM_COLUMNS.has(column.column_name)
    }));

    res.json({
      table,
      columns
    });
  } catch (error) {
    next(error);
  }
});

router.get('/:table', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const { table } = req.params;
    if (!isValidTable(table)) {
      return res.status(400).json({ error: '无效的数据表' });
    }

    const columnsMeta = await getTableColumns(table);
    const textColumns = columnsMeta
      .filter((column) => ['character varying', 'text', 'character'].includes(column.data_type))
      .map((column) => column.column_name);

    const { page, pageSize, offset } = parsePagination(req.query);
    const search = parseSearch(req.query);

    let whereSql = '';
    let whereParams = [];
    if (search && textColumns.length > 0) {
      const likeParamIndex = 1;
      const keyword = `%${search}%`;
      whereSql = `WHERE ${textColumns.map((column) => `${column} ILIKE $${likeParamIndex}`).join(' OR ')}`;
      whereParams = [keyword];
    }

    const countResult = await query(
      `SELECT COUNT(*)::int AS total FROM ${table} ${whereSql}`,
      whereParams
    );

    const dataResult = await query(
      `SELECT * FROM ${table} ${whereSql} ORDER BY id DESC LIMIT $${whereParams.length + 1} OFFSET $${whereParams.length + 2}`,
      [...whereParams, pageSize, offset]
    );

    res.json({
      rows: dataResult.rows,
      total: countResult.rows[0].total,
      page,
      pageSize
    });
  } catch (error) {
    next(error);
  }
});

router.get('/:table/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const { table, id } = req.params;
    if (!isValidTable(table)) {
      return res.status(400).json({ error: '无效的数据表' });
    }

    const result = await query(`SELECT * FROM ${table} WHERE id = $1`, [id]);
    if (!result.rows.length) {
      return res.status(404).json({ error: '数据不存在' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.post('/:table', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const { table } = req.params;
    if (!isValidTable(table)) {
      return res.status(400).json({ error: '无效的数据表' });
    }

    const columnsMeta = await getTableColumns(table);
    const writableColumns = columnsMeta
      .map((column) => column.column_name)
      .filter((column) => !SYSTEM_COLUMNS.has(column));

    let incoming = req.body || {};
    if (table === 'staff') {
      incoming = await normalizeStaffPayload(incoming, false);
    }

    let payload = pickPayload(incoming, writableColumns);
    payload = await ensureIdForInsert(table, payload, columnsMeta);

    const columns = Object.keys(payload);
    if (!columns.length) {
      return res.status(400).json({ error: '新增数据不能为空' });
    }

    const values = Object.values(payload);
    const placeholders = columns.map((_, index) => `$${index + 1}`).join(', ');
    const sql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders}) RETURNING *`;
    const result = await query(sql, values);

    tableColumnsCache.delete(table);
    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.put('/:table/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const { table, id } = req.params;
    if (!isValidTable(table)) {
      return res.status(400).json({ error: '无效的数据表' });
    }

    const existsResult = await query(`SELECT id FROM ${table} WHERE id = $1`, [id]);
    if (!existsResult.rows.length) {
      return res.status(404).json({ error: '数据不存在' });
    }

    const columnsMeta = await getTableColumns(table);
    const editableColumns = columnsMeta
      .map((column) => column.column_name)
      .filter((column) => column !== 'id' && !SYSTEM_COLUMNS.has(column));

    let incoming = req.body || {};
    if (table === 'staff') {
      incoming = await normalizeStaffPayload(incoming, true);
    }

    const payload = pickPayload(incoming, editableColumns);
    const columns = Object.keys(payload);
    if (!columns.length) {
      return res.status(400).json({ error: '更新数据不能为空' });
    }

    const values = Object.values(payload);
    const setClause = columns.map((column, index) => `${column} = $${index + 1}`).join(', ');
    const sql = `UPDATE ${table} SET ${setClause} WHERE id = $${values.length + 1} RETURNING *`;
    const result = await query(sql, [...values, id]);

    tableColumnsCache.delete(table);
    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.delete('/:table/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const { table, id } = req.params;
    if (!isValidTable(table)) {
      return res.status(400).json({ error: '无效的数据表' });
    }

    const result = await query(`DELETE FROM ${table} WHERE id = $1 RETURNING *`, [id]);
    if (!result.rows.length) {
      return res.status(404).json({ error: '数据不存在' });
    }

    res.json({ message: '删除成功' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
