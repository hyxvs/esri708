<template>
  <div class="admin-management">
    <el-container class="admin-layout">
      <el-aside width="252px" class="admin-sidebar">
        <div class="admin-logo">
          <span class="admin-logo__badge">管理台</span>
          <strong>后台数据管理</strong>
        </div>

        <el-menu :default-active="activeTable" class="admin-menu" @select="handleTableSelect" :collapse="false">
          <el-sub-menu v-for="category in tableCategories" :key="category.key" :index="category.key">
            <template #title>
              <span>{{ category.label }}</span>
            </template>
            <el-menu-item v-for="item in category.children" :key="item.key" :index="item.key">
              <span>{{ item.label }}</span>
            </el-menu-item>
          </el-sub-menu>
        </el-menu>
      </el-aside>

      <el-container>
        <el-header class="admin-header">
          <div class="header-left">
            <el-button type="text" class="back-button" @click="handleBack">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
                <path d="M15 18l-6-6 6-6"/>
              </svg>
              返回
            </el-button>
            <h1>{{ currentTableLabel }}</h1>
          </div>
          <div class="header-right">
            <el-input
              v-model="searchQuery"
              placeholder="按关键词搜索"
              clearable
              class="search-input"
              @input="onSearchInput"
            />
            <el-button type="primary" @click="handleAdd">新增数据</el-button>
            <el-button @click="loadTableData">刷新</el-button>
          </div>
        </el-header>

        <el-main class="admin-main">
            <section class="admin-summary">
              <article class="admin-summary-card">
                <span>当前表</span>
                <strong>{{ currentTableLabel }}</strong>
              </article>
              <article class="admin-summary-card">
                <span>总记录数</span>
                <strong>{{ total }}</strong>
              </article>
              <article class="admin-summary-card">
                <span>当前页</span>
                <strong>{{ currentPage }}</strong>
              </article>
            </section>

            <el-card class="data-card">
              <el-table v-loading="tableLoading" :data="tableData" border style="width: 100%">
                <el-table-column prop="id" label="ID" width="90" fixed="left" />
                <el-table-column
                  v-for="column in displayColumns"
                  :key="column.name"
                  :prop="column.name"
                  :label="formatFieldName(column.name)"
                  min-width="140"
                  show-overflow-tooltip
                >
                  <template #default="{ row }">
                    {{ formatCellValue(row[column.name]) }}
                  </template>
                </el-table-column>

                <el-table-column label="操作" width="180" fixed="right">
                  <template #default="{ row }">
                    <el-button type="primary" link @click="handleEdit(row)">编辑</el-button>
                    <el-button type="danger" link @click="handleDelete(row.id)">删除</el-button>
                  </template>
                </el-table-column>
              </el-table>

              <div class="pagination">
                <el-pagination
                  :current-page="currentPage"
                  :page-size="pageSize"
                  :page-sizes="[10, 20, 50, 100]"
                  layout="total, sizes, prev, pager, next, jumper"
                  :total="total"
                  @size-change="handleSizeChange"
                  @current-change="handleCurrentChange"
                />
              </div>
            </el-card>
        </el-main>
      </el-container>
    </el-container>

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="680px" destroy-on-close>
      <el-form :model="formData" label-width="120px" class="data-form">
        <el-form-item v-for="column in formColumns" :key="column.name" :label="formatFieldName(column.name)">
          <el-input-number
            v-if="isNumberType(column)"
            v-model="formData[column.name]"
            :precision="getNumberPrecision(column)"
            :controls="false"
            style="width: 100%"
          />

          <el-date-picker
            v-else-if="isDateType(column)"
            v-model="formData[column.name]"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="请选择日期时间"
            style="width: 100%"
          />

          <el-input
            v-else-if="isPasswordField(column)"
            v-model="formData[column.name]"
            type="password"
            show-password
            :placeholder="isEditMode ? '留空表示不修改密码' : '请输入密码'"
          />

          <el-input
            v-else-if="isLongTextField(column)"
            v-model="formData[column.name]"
            type="textarea"
            :rows="4"
            :placeholder="`请输入${formatFieldName(column.name)}`"
          />

          <el-input
            v-else
            v-model="formData[column.name]"
            :placeholder="`请输入${formatFieldName(column.name)}`"
          />
        </el-form-item>
      </el-form>

      <template #footer>
        <span class="dialog-footer">
          <el-button @click="dialogVisible = false">取消</el-button>
          <el-button type="primary" :loading="saveLoading" @click="handleSave">保存</el-button>
        </span>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useAuthStore } from '@/stores/auth'
import { adminApi } from '@/api'


const router = useRouter()
const authStore = useAuthStore()

const tableCategories = [
  {
    key: 'geography',
    label: '地理空间',
    children: [
      { key: 'boundaries', label: '行政边界' },
      { key: 'communities', label: '社区' },
      { key: 'roads', label: '道路' },
      { key: 'hospitals', label: '医院' },
      { key: 'parks', label: '公园' },
      { key: 'homes', label: '居住点' }
    ]
  },
  {
    key: 'people',
    label: '人员管理',
    children: [
      { key: 'elderly', label: '老人' },
      { key: 'staff', label: '工作人员' },
      { key: 'family_members', label: '家属' }
    ]
  },
  {
    key: 'business',
    label: '业务数据',
    children: [
      { key: 'facilities', label: '设施点' },
      { key: 'alarm_records', label: '告警记录' },
      { key: 'emergencies', label: '紧急事件' },
      { key: 'dispatch_records', label: '派单记录' }
    ]
  },
  {
        key: 'system',
        label: '系统管理',
        children: [
          { key: 'fences', label: '电子围栏' },
          { key: 'routes', label: '路线轨迹' }
        ]
      }
]

const hiddenListColumns = new Set(['geom', 'vector_embedding', 'password_hash'])
const hiddenFormColumns = new Set(['geom', 'vector_embedding', 'password_hash'])

const activeTable = ref('elderly')
const tableSchema = ref([])
const tableData = ref([])
const total = ref(0)
const currentPage = ref(1)
const pageSize = ref(20)
const searchQuery = ref('')

const tableLoading = ref(false)
const schemaLoading = ref(false)
const saveLoading = ref(false)

const dialogVisible = ref(false)
const isEditMode = ref(false)
const editId = ref(null)
const formData = ref({})

let searchTimer = null

const currentTableLabel = computed(() => {
  for (const category of tableCategories) {
    const found = category.children.find((item) => item.key === activeTable.value)
    if (found) return found.label
  }
  return '后台管理'
})

const displayColumns = computed(() => {
  return tableSchema.value.filter(
    (column) => column.name !== 'id' && !hiddenListColumns.has(column.name)
  )
})

const formColumns = computed(() => {
  const columns = tableSchema.value.filter((column) => {
    if (!column.writable || column.name === 'id') return false
    return !hiddenFormColumns.has(column.name)
  })

  if (activeTable.value === 'staff') {
    columns.push({
      name: 'password',
      dataType: 'virtual_password',
      nullable: true
    })
  }

  return columns
})

const dialogTitle = computed(() => {
  return isEditMode.value ? `编辑${currentTableLabel.value}` : `新增${currentTableLabel.value}`
})

const formatFieldName = (field) => {
  return field
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

const formatCellValue = (value) => {
  if (value === null || value === undefined || value === '') return '-'
  if (typeof value === 'object') return JSON.stringify(value)
  const asText = String(value)
  return asText.length > 120 ? `${asText.slice(0, 120)}...` : asText
}

const isNumberType = (column) => {
  return ['integer', 'smallint', 'bigint', 'real', 'double precision', 'numeric', 'decimal'].includes(
    column.dataType
  )
}

const isDateType = (column) => {
  return ['date', 'timestamp without time zone', 'timestamp with time zone'].includes(column.dataType)
}

const isPasswordField = (column) => column.name === 'password'

const isLongTextField = (column) => {
  if (column.name === 'description' || column.name === 'content' || column.name === 'dispatch_route') {
    return true
  }
  return column.dataType === 'text'
}

const getNumberPrecision = (column) => {
  return ['real', 'double precision', 'numeric', 'decimal'].includes(column.dataType) ? 6 : 0
}

const resetFormData = () => {
  const next = {}
  for (const column of formColumns.value) {
    next[column.name] = null
  }
  formData.value = next
}

const buildSavePayload = () => {
  const payload = {}
  for (const column of formColumns.value) {
    const value = formData.value[column.name]

    if (column.name === 'password') {
      if (value && String(value).trim()) {
        payload.password = String(value).trim()
      }
      continue
    }

    if (value === '') {
      payload[column.name] = null
    } else {
      payload[column.name] = value
    }
  }
  return payload
}

const loadTableSchema = async () => {
  schemaLoading.value = true
  try {
    const response = await adminApi.getTableSchema(activeTable.value)
    tableSchema.value = response.columns || []
  } catch (error) {
    ElMessage.error('加载表结构失败')
    console.error('load table schema failed:', error)
  } finally {
    schemaLoading.value = false
  }
}

const loadTableData = async () => {
  tableLoading.value = true
  try {
    const response = await adminApi.getTableData(activeTable.value, {
      page: currentPage.value,
      pageSize: pageSize.value,
      search: searchQuery.value.trim()
    })
    tableData.value = response.rows || []
    total.value = response.total || 0
  } catch (error) {
    ElMessage.error('加载数据失败')
    console.error('load table data failed:', error)
  } finally {
    tableLoading.value = false
  }
}

const refreshTable = async () => {
  await loadTableSchema()
  await loadTableData()
}

const handleTableSelect = async (key) => {
  activeTable.value = key
  currentPage.value = 1
  searchQuery.value = ''
  await refreshTable()
}

const handleAdd = () => {
  isEditMode.value = false
  editId.value = null
  resetFormData()
  dialogVisible.value = true
}

const handleEdit = (row) => {
  isEditMode.value = true
  editId.value = row.id
  const next = {}

  for (const column of formColumns.value) {
    if (column.name === 'password') {
      next.password = ''
      continue
    }
    next[column.name] = row[column.name] ?? null
  }

  formData.value = next
  dialogVisible.value = true
}

const handleSave = async () => {
  const payload = buildSavePayload()
  if (!Object.keys(payload).length) {
    ElMessage.warning('没有可保存的数据')
    return
  }

  saveLoading.value = true
  try {
    if (isEditMode.value && editId.value !== null) {
      await adminApi.updateData(activeTable.value, editId.value, payload)
      ElMessage.success('更新成功')
    } else {
      await adminApi.addData(activeTable.value, payload)
      ElMessage.success('新增成功')
    }

    dialogVisible.value = false
    await loadTableData()
  } catch (error) {
    ElMessage.error('保存失败')
    console.error('save table data failed:', error)
  } finally {
    saveLoading.value = false
  }
}

const handleDelete = async (id) => {
  try {
    await ElMessageBox.confirm('删除后不可恢复，是否继续？', '删除确认', {
      type: 'warning',
      confirmButtonText: '确认删除',
      cancelButtonText: '取消'
    })

    await adminApi.deleteData(activeTable.value, id)
    ElMessage.success('删除成功')

    if (tableData.value.length === 1 && currentPage.value > 1) {
      currentPage.value -= 1
    }
    await loadTableData()
  } catch (error) {
    if (error !== 'cancel' && error !== 'close') {
      ElMessage.error('删除失败')
      console.error('delete table data failed:', error)
    }
  }
}

const handleSizeChange = async (size) => {
  pageSize.value = size
  currentPage.value = 1
  await loadTableData()
}

const handleCurrentChange = async (page) => {
  currentPage.value = page
  await loadTableData()
}

const handleBack = () => {
  router.back()
}

const onSearchInput = () => {
  if (searchTimer) {
    clearTimeout(searchTimer)
  }
  searchTimer = setTimeout(async () => {
    currentPage.value = 1
    await loadTableData()
  }, 300)
}

onBeforeUnmount(() => {
  if (searchTimer) {
    clearTimeout(searchTimer)
  }
})

onMounted(async () => {
  if (authStore.user && authStore.user.role !== 'admin') {
    router.push('/dashboard')
    return
  }

  await refreshTable()
})
</script>

<style scoped>
.admin-management {
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  background:
    radial-gradient(circle at 12% 10%, rgba(135, 198, 255, 0.14), transparent 24%),
    radial-gradient(circle at 86% 2%, rgba(219, 239, 255, 0.48), transparent 22%),
    linear-gradient(180deg, #f8fbff 0%, #f1f7ff 52%, #edf4ff 100%);
}

.admin-layout {
  height: 100%;
}

.admin-sidebar {
  display: flex;
  flex-direction: column;
  border-right: 1px solid rgba(188, 210, 242, 0.82);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.96), rgba(243, 248, 255, 0.95));
  box-shadow: inset -1px 0 0 rgba(255, 255, 255, 0.72);
}

.admin-logo {
  padding: 22px 20px;
  border-bottom: 1px solid rgba(198, 218, 246, 0.84);
}

.admin-logo__badge {
  display: inline-flex;
  padding: 6px 10px;
  margin-bottom: 12px;
  border-radius: 999px;
  color: var(--gis-accent-strong);
  font-size: 12px;
  background: rgba(90, 168, 255, 0.12);
  border: 1px solid rgba(188, 210, 242, 0.82);
}

.admin-logo strong {
  display: block;
  font-size: 22px;
  color: var(--gis-text-primary);
}

.admin-logo p {
  margin-top: 8px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--gis-text-muted);
}

.admin-menu {
  flex: 1;
  overflow-y: auto;
  background: transparent;
  border-right: none;
  padding: 10px 10px 16px;
}

.admin-menu :deep(.el-menu-item) {
  margin-bottom: 6px;
  border-radius: 14px;
  color: var(--gis-text-secondary);
}

.admin-menu :deep(.el-menu-item.is-active) {
  background: linear-gradient(180deg, rgba(126, 199, 255, 0.22), rgba(90, 168, 255, 0.18));
  color: var(--gis-accent-strong);
}

.admin-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 0 20px;
  border-bottom: 1px solid rgba(188, 210, 242, 0.82);
  background: rgba(255, 255, 255, 0.78);
  backdrop-filter: blur(10px);
}

.header-left {
  display: flex;
  align-items: baseline;
  gap: 12px;
}

.back-button {
  color: var(--gis-text-secondary);
  padding: 6px 12px;
  border-radius: 10px;
  transition: all 0.2s ease;
}

.back-button:hover {
  color: var(--gis-accent-strong);
  background: rgba(90, 168, 255, 0.1);
}

.header-left h1 {
  margin: 0;
  color: var(--gis-text-primary);
  font-size: 22px;
}

.table-subtitle {
  color: var(--gis-text-muted);
  font-size: 13px;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.search-input {
  width: 280px;
}

.admin-main {
  padding: 18px;
  overflow: auto;
  background: transparent;
}

.admin-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 14px;
}

.admin-summary-card {
  padding: 16px 18px;
  border-radius: 18px;
  border: 1px solid rgba(188, 210, 242, 0.82);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.96), rgba(243, 248, 255, 0.94));
  box-shadow: 0 12px 24px rgba(101, 154, 223, 0.08);
}

.admin-summary-card span {
  display: block;
  color: var(--gis-text-muted);
  font-size: 12px;
}

.admin-summary-card strong {
  display: block;
  margin-top: 8px;
  color: var(--gis-text-primary);
  font-size: 24px;
  font-family: var(--font-number);
}

.data-card {
  border-radius: 22px;
  border: 1px solid rgba(188, 210, 242, 0.82);
  background: rgba(255, 255, 255, 0.96);
  box-shadow: 0 16px 34px rgba(101, 154, 223, 0.1);
}

.data-card :deep(.el-card__body) {
  padding: 18px;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 18px;
}

.data-form {
  max-height: 62vh;
  overflow-y: auto;
  padding-right: 8px;
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
}

@media (max-width: 1200px) {
  .admin-summary {
    grid-template-columns: 1fr;
  }
}
</style>
