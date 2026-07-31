<script setup>
import { ref, reactive, onMounted } from 'vue'
import { get, post, del } from '../api.js'
import CitySearch from './CitySearch.vue'

defineProps({
  cities: { type: Array, default: () => [] },
})

const fares = ref([])
const loading = ref(false)
const error = ref('')
const submitting = ref(false)
const editingId = ref(null)
const cityMap = reactive(new Map())

const typeLabels = { ow: '单程', rt: '往返', oj: '开口' }

function emptySegment() {
  return { origin: '', dest: '', dep_time: '', arr_time: '' }
}

const form = reactive({
  type: 'ow',
  segments: [emptySegment()],
  price: '',
  currency: 'CNY',
  source: '携程',
})

async function ensureCity(code) {
  if (!code || cityMap.has(code)) return
  try {
    const res = await get(`/cities?q=${encodeURIComponent(code)}`)
    const found = (res.data || []).find((c) => c.code === code)
    if (found) cityMap.set(code, found)
  } catch { /* ignore */ }
}

function cityLabel(code) {
  const c = cityMap.get(code)
  if (!c) return code
  return `${c.code}·${c.name}(${c.country_name || c.country_code})`
}

function fareRoute(f) {
  const segs = f.segments || []
  const codes = []
  if (segs.length > 0) {
    codes.push(segs[0].origin)
    segs.forEach((s) => codes.push(s.dest))
  } else {
    codes.push(f.origin, f.destination)
  }
  return codes.map(cityLabel).join(' → ')
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const res = await get('/fares')
    fares.value = res.data || []
    const codes = new Set()
    fares.value.forEach((f) => {
      ;(f.segments || []).forEach((s) => {
        if (s.origin) codes.add(s.origin)
        if (s.dest) codes.add(s.dest)
      })
    })
    await Promise.all([...codes].map(ensureCity))
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

function resetForm() {
  editingId.value = null
  form.type = 'ow'
  form.segments = [emptySegment()]
  form.price = ''
  form.currency = 'CNY'
  form.source = '携程'
}

function addSegment() {
  form.segments.push(emptySegment())
}

function removeSegment(i) {
  if (form.segments.length > 1) form.segments.splice(i, 1)
}

function editFare(f) {
  editingId.value = f.id
  form.type = f.type
  form.segments = (f.segments && f.segments.length > 0)
    ? f.segments.map((s) => ({
        origin: s.origin || '',
        dest: s.dest || '',
        dep_time: s.dep_time || '',
        arr_time: s.arr_time || '',
      }))
    : [emptySegment()]
  form.price = String(f.price)
  form.currency = f.currency || 'CNY'
  form.source = f.source || '携程'
}

async function submit() {
  error.value = ''
  if (!form.price) {
    error.value = '请填写价格'
    return
  }
  submitting.value = true
  try {
    // 编辑 = 删除旧票组 + 创建新票组（后端无 PUT）
    if (editingId.value != null) {
      await del(`/fares/${editingId.value}`)
    }
    await post('/fares', {
      type: form.type,
      segments: form.segments.map((s) => ({
        origin: s.origin.toUpperCase(),
        dest: s.dest.toUpperCase(),
        airline: '',
        flight_no: '',
        dep_time: s.dep_time,
        arr_time: s.arr_time,
      })),
      price: Number(form.price),
      currency: form.currency,
      source: form.source || '携程',
    })
    resetForm()
    await load()
  } catch (e) {
    error.value = e.message
  } finally {
    submitting.value = false
  }
}

async function remove(id) {
  if (!confirm('删除该票组？')) return
  try {
    await del(`/fares/${id}`)
    await load()
  } catch (e) {
    error.value = e.message
  }
}

function fmtDate(s) {
  if (!s) return '-'
  return String(s).slice(0, 16).replace('T', ' ')
}

onMounted(load)
</script>

<template>
  <div class="fare-panel">
    <div class="form-card">
      <div class="form-title">{{ editingId != null ? '编辑票组' : '添加票组' }}</div>
      <div v-if="error" class="msg msg-error">{{ error }}</div>

      <div class="form-row">
        <div class="field field-sm">
          <label>类型</label>
          <select
            v-model="form.type"
            class="input"
            title="单程=一去不回；往返=去回同一航线；开口=去程飞A→B，回程从C→A"
          >
            <option value="ow">单程</option>
            <option value="rt">往返</option>
            <option value="oj">开口</option>
          </select>
        </div>
        <div class="field">
          <label>来源</label>
          <input v-model="form.source" class="input" type="text" placeholder="携程 / 官网" />
        </div>
      </div>

      <div v-for="(s, i) in form.segments" :key="i" class="seg-block">
        <div class="seg-title">
          <span>航段 {{ i + 1 }}</span>
          <button
            v-if="form.segments.length > 1"
            class="btn-mini btn-del"
            type="button"
            @click="removeSegment(i)"
          >✕</button>
        </div>
        <div class="seg-row">
          <div class="field">
            <CitySearch v-model="s.origin" placeholder="出发 BJS" />
          </div>
          <span class="seg-arrow">→</span>
          <div class="field">
            <CitySearch v-model="s.dest" placeholder="到达 HAN" />
          </div>
        </div>
        <div class="seg-row">
          <div class="field">
            <input v-model="s.dep_time" class="input" type="datetime-local" />
          </div>
          <div class="field">
            <input v-model="s.arr_time" class="input" type="datetime-local" />
          </div>
        </div>
      </div>

      <button class="btn-mini btn-add-seg" type="button" @click="addSegment">+ 添加航段</button>

      <div class="form-row">
        <div class="field">
          <label>价格</label>
          <input v-model="form.price" class="input" type="number" step="any" placeholder="1280" />
        </div>
        <div class="field field-sm">
          <label>币种</label>
          <input v-model="form.currency" class="input" type="text" placeholder="CNY" />
        </div>
      </div>

      <div class="form-actions">
        <button class="btn btn-primary" type="button" :disabled="submitting" @click="submit">
          {{ submitting ? '处理中…' : (editingId != null ? '保存' : '添加') }}
        </button>
        <button class="btn" type="button" @click="resetForm">清空</button>
      </div>
    </div>

    <div class="list">
      <div class="list-head">
        <span class="list-title">票组列表</span>
        <button class="btn-mini" type="button" @click="load">刷新</button>
      </div>
      <div v-if="loading" class="empty">加载中…</div>
      <div v-for="f in fares" :key="f.id" class="fare-row">
        <div class="fare-main">
          <span class="fare-type">{{ typeLabels[f.type] || f.type }}</span>
          <span class="fare-route">{{ fareRoute(f) }}</span>
        </div>
        <div class="fare-meta">
          <span class="fare-price">¥{{ f.price }} {{ f.currency }}</span>
          <span class="fare-date">{{ fmtDate(f.segments && f.segments[0] && f.segments[0].dep_time) }}</span>
        </div>
        <button class="btn-mini" type="button" @click="editFare(f)">编辑</button>
        <button class="btn-mini btn-del" type="button" @click="remove(f.id)">删除</button>
      </div>
      <div v-if="!loading && fares.length === 0" class="empty">暂无票组</div>
    </div>
  </div>
</template>

<style scoped>
.fare-panel {
  height: 100%;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.form-card {
  background: #141414;
  border: 1px solid #1f1f1f;
  border-radius: 6px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.form-title {
  font-size: 13px;
  font-weight: 600;
  color: #e0e0e0;
}

.msg {
  font-size: 12px;
  padding: 7px 10px;
  border-radius: 4px;
}

.msg-error {
  color: #ef4444;
  background: #1a1010;
  border: 1px solid #3a1f1f;
}

.form-row {
  display: flex;
  gap: 8px;
}

.field {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.field-sm {
  flex: 0 0 90px;
}

.field label {
  font-size: 11px;
  color: #6b7280;
}

.input {
  width: 100%;
  height: 30px;
  padding: 0 8px;
  font-size: 13px;
  color: #e0e0e0;
  background: #141414;
  border: 1px solid #2a2a2a;
  border-radius: 4px;
  outline: none;
}

.input:focus {
  border-color: #ffaa00;
}

.input::placeholder {
  color: #4b5563;
}

select.input {
  cursor: pointer;
}

.seg-block {
  background: #0f0f0f;
  border: 1px solid #1f1f1f;
  border-radius: 4px;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.seg-title {
  font-size: 11px;
  color: #6b7280;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.seg-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.seg-arrow {
  font-size: 13px;
  color: #6b7280;
  flex-shrink: 0;
  align-self: center;
  padding-top: 0;
}

.btn-add-seg {
  align-self: flex-start;
}

.form-actions {
  display: flex;
  gap: 8px;
}

.btn {
  padding: 6px 14px;
  font-size: 13px;
  color: #e0e0e0;
  background: #1f1f1f;
  border: 1px solid #2a2a2a;
  border-radius: 4px;
  cursor: pointer;
  transition: background 0.15s ease;
}

.btn:hover {
  background: #2a2a2a;
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-primary {
  color: #0a0a0a;
  background: #ffaa00;
  border-color: #ffaa00;
  font-weight: 600;
}

.btn-primary:hover {
  background: #ffbb33;
}

.list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 2px;
}

.list-title {
  font-size: 12px;
  color: #6b7280;
}

.fare-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  background: #141414;
  border: 1px solid #1f1f1f;
  border-radius: 4px;
}

.fare-row:hover {
  background: #1a1a1a;
}

.fare-main {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
}

.fare-type {
  font-size: 10px;
  font-weight: 600;
  color: #0a0a0a;
  background: #ffaa00;
  padding: 2px 6px;
  border-radius: 3px;
  flex-shrink: 0;
}

.fare-route {
  font-size: 13px;
  color: #e0e0e0;
  font-weight: 600;
  letter-spacing: 0.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}

.fare-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  flex-shrink: 0;
}

.fare-price {
  font-size: 13px;
  color: #ffaa00;
  font-weight: 600;
}

.fare-date {
  font-size: 11px;
  color: #6b7280;
}

.btn-mini {
  padding: 3px 8px;
  font-size: 11px;
  color: #e0e0e0;
  background: #1f1f1f;
  border: 1px solid #2a2a2a;
  border-radius: 3px;
  cursor: pointer;
  flex-shrink: 0;
}

.btn-mini:hover {
  background: #2a2a2a;
}

.btn-del {
  color: #ef4444;
}

.empty {
  font-size: 12px;
  color: #4b5563;
  text-align: center;
  padding: 20px 0;
}
</style>
