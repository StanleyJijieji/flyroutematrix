<script setup>
import { ref, reactive, watch, onMounted } from 'vue'
import { get, post } from '../api.js'
import CitySearch from './CitySearch.vue'

defineProps({
  cities: { type: Array, default: () => [] },
})

const emit = defineEmits(['select', 'clear'])

const lodgingTiers = [
  { value: '1star_downtown', label: '1星·市中心' },
  { value: '1star_suburb', label: '1星·郊区' },
  { value: '2star_downtown', label: '2星·市中心' },
  { value: '2star_suburb', label: '2星·郊区' },
  { value: '3star_downtown', label: '3星·市中心' },
  { value: '3star_suburb', label: '3星·郊区' },
  { value: '4star_downtown', label: '4星·市中心' },
  { value: '4star_suburb', label: '4星·郊区' },
  { value: '5star_downtown', label: '5星·市中心' },
  { value: '5star_suburb', label: '5星·郊区' },
]

const dailyTiers = [
  { value: 'budget', label: '经济' },
  { value: 'tight', label: '紧凑' },
  { value: 'comfort', label: '舒适' },
  { value: 'luxury', label: '奢华' },
  { value: 'extravagant', label: '奢侈' },
]

const form = reactive({
  origin: '',
  destination: '',
  transit: [{ code: '', desire: 50 }],
  lodging_tier: '3star_downtown',
  daily_tier: 'comfort',
  weights: { cost: 0.5, comfort: 0.3, desire: 0.2 },
})

// 表单持久化到 localStorage（用户不改不清缓存则不变动）
const STORAGE_KEY = 'solve-form'
function saveForm() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(form)) } catch {}
}
function loadForm() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) Object.assign(form, JSON.parse(saved))
  } catch {}
}
watch(form, saveForm, { deep: true })
onMounted(loadForm)

const results = ref([])
const loading = ref(false)
const error = ref('')
const selectedIndex = ref(-1)
const aiPick = ref(null)
const aiLoading = ref(false)
const aiError = ref('')

const cityMap = reactive(new Map())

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

function routeLabel(c) {
  return (c.cities || []).map(cityLabel).join(' → ')
}

async function loadCityNames(candidates) {
  const codes = new Set()
  candidates.forEach((c) => (c.cities || []).forEach((code) => codes.add(code)))
  await Promise.all([...codes].map(ensureCity))
}

function addTransit() {
  form.transit.push({ code: '', desire: 50 })
}

function removeTransit(i) {
  form.transit.splice(i, 1)
}

function clamp(v) {
  return Math.max(0, Math.min(1, Number(v) || 0))
}

function fmt(n) {
  if (n == null) return '-'
  return Math.round(Number(n)).toLocaleString()
}

async function solve() {
  error.value = ''
  if (!form.origin || !form.destination) {
    error.value = '请填写出发城市和终点城市'
    return
  }
  loading.value = true
  results.value = []
  selectedIndex.value = -1
  aiPick.value = null
  emit('clear')
  try {
    const body = {
      origin: form.origin.toUpperCase(),
      destination: form.destination.toUpperCase(),
      transit_cities: form.transit
        .filter((t) => t.code.trim())
        .map((t) => ({ code: t.code.toUpperCase(), desire: Number(t.desire) })),
      lodging_tier: form.lodging_tier,
      daily_tier: form.daily_tier,
      weights: {
        cost: Number(form.weights.cost),
        comfort: Number(form.weights.comfort),
        desire: Number(form.weights.desire),
      },
    }
    const res = await post('/solve', body)
    results.value = res.data || []
    loadCityNames(results.value)
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

function selectCandidate(c, i) {
  selectedIndex.value = i
  emit('select', c)
}

async function aiPickTop() {
  aiError.value = ''
  if (results.value.length === 0) return
  aiLoading.value = true
  aiPick.value = null
  try {
    const top5 = results.value.slice(0, 5)
    const res = await post('/ai-pick', {
      candidates: top5,
      tripParams: {
        origin: form.origin.toUpperCase(),
        destination: form.destination.toUpperCase(),
      },
    })
    aiPick.value = res.data
  } catch (e) {
    aiError.value = e.message
  } finally {
    aiLoading.value = false
  }
}
</script>

<template>
  <div class="solve-panel">
    <!-- Form -->
    <div class="form-section">
      <div v-if="error" class="msg msg-error">{{ error }}</div>

      <div class="form-row">
        <div class="field">
          <label>出发城市</label>
          <CitySearch v-model="form.origin" placeholder="BJS" />
        </div>
        <div class="field">
          <label>终点城市</label>
          <CitySearch v-model="form.destination" placeholder="HAN" />
        </div>
      </div>

      <div class="section-label">
        <span>备选中转城市</span>
        <button class="btn-mini" type="button" @click="addTransit">+ 添加</button>
      </div>
      <div class="transit-list">
        <div v-for="(t, i) in form.transit" :key="i" class="transit-row">
          <div class="transit-city">
            <CitySearch v-model="t.code" placeholder="KUL" />
          </div>
          <div class="slider-wrap" title="100%必去，&lt;10%基本不考虑去">
            <input v-model.number="t.desire" class="slider" type="range" min="0" max="100" title="100%必去，&lt;10%基本不考虑去" />
            <span class="slider-val">{{ t.desire }}</span>
          </div>
          <button class="btn-mini btn-del" type="button" @click="removeTransit(i)">✕</button>
        </div>
      </div>

      <div class="form-row">
        <div class="field">
          <label>住宿档次</label>
          <select v-model="form.lodging_tier" class="input">
            <option v-for="t in lodgingTiers" :key="t.value" :value="t.value">{{ t.label }}</option>
          </select>
        </div>
        <div class="field">
          <label>消费档次</label>
          <select v-model="form.daily_tier" class="input">
            <option v-for="t in dailyTiers" :key="t.value" :value="t.value">{{ t.label }}</option>
          </select>
        </div>
      </div>

      <div class="section-label"><span>权重</span></div>
      <div class="weights">
        <div class="weight-row">
          <span class="weight-label">成本</span>
          <input v-model.number="form.weights.cost" class="slider" type="range" min="0" max="1" step="0.05" />
          <span class="slider-val">{{ form.weights.cost.toFixed(2) }}</span>
        </div>
        <div class="weight-row">
          <span class="weight-label">舒适</span>
          <input v-model.number="form.weights.comfort" class="slider" type="range" min="0" max="1" step="0.05" />
          <span class="slider-val">{{ form.weights.comfort.toFixed(2) }}</span>
        </div>
        <div class="weight-row">
          <span class="weight-label">意愿</span>
          <input v-model.number="form.weights.desire" class="slider" type="range" min="0" max="1" step="0.05" />
          <span class="slider-val">{{ form.weights.desire.toFixed(2) }}</span>
        </div>
      </div>

      <button class="btn btn-primary" type="button" :disabled="loading" @click="solve">
        {{ loading ? '求解中…' : '求解' }}
      </button>
    </div>

    <!-- Results -->
    <div class="results-section">
      <template v-if="results.length > 0">
        <div class="results-head">
          <span class="results-count">{{ results.length }} 个方案</span>
          <button
            class="btn btn-ai"
            type="button"
            :disabled="aiLoading"
            @click="aiPickTop"
          >
            {{ aiLoading ? 'AI 分析中…' : 'AI 终选' }}
          </button>
        </div>

        <div v-if="aiError" class="msg msg-error">{{ aiError }}</div>

        <div v-if="aiPick" class="ai-box">
          <div class="ai-box-head">
            AI 终选 · 第 {{ aiPick.pick }} 方案
          </div>
          <div class="ai-box-reason">{{ aiPick.reason }}</div>
        </div>

        <div
          v-for="(c, i) in results"
          :key="i"
          class="candidate"
          :class="{
            selected: selectedIndex === i,
            aipick: aiPick && aiPick.pick === i + 1,
          }"
          @click="selectCandidate(c, i)"
        >
          <div class="cand-head">
            <div class="cand-route">{{ routeLabel(c) }}</div>
            <div v-if="aiPick && aiPick.pick === i + 1" class="ai-tag">AI</div>
          </div>
          <div class="cand-cost">¥{{ fmt(c.cost) }}</div>

          <div class="cand-scores">
            <div class="score">
              <span class="score-label">成本</span>
              <div class="score-bar">
                <div class="score-fill fill-cost" :style="{ width: clamp(c.scores?.cost) * 100 + '%' }"></div>
              </div>
              <span class="score-val">{{ (c.scores?.cost ?? 0).toFixed(2) }}</span>
            </div>
            <div class="score">
              <span class="score-label">舒适</span>
              <div class="score-bar">
                <div class="score-fill fill-comfort" :style="{ width: clamp(c.scores?.comfort) * 100 + '%' }"></div>
              </div>
              <span class="score-val">{{ (c.scores?.comfort ?? 0).toFixed(2) }}</span>
            </div>
            <div class="score">
              <span class="score-label">意愿</span>
              <div class="score-bar">
                <div class="score-fill fill-desire" :style="{ width: clamp(c.scores?.desire) * 100 + '%' }"></div>
              </div>
              <span class="score-val">{{ (c.scores?.desire ?? 0).toFixed(2) }}</span>
            </div>
          </div>

          <div class="cand-breakdown">
            <span>机票 {{ fmt(c.breakdown?.airfare) }}</span>
            <span>住宿 {{ fmt(c.breakdown?.lodging) }}</span>
            <span>日常 {{ fmt(c.breakdown?.daily) }}</span>
            <span>签证 {{ fmt(c.breakdown?.visa) }}</span>
            <span>交通 {{ fmt(c.breakdown?.transport) }}</span>
          </div>
          <div class="cand-foot">
            <span>{{ c.breakdown?.tripDays ?? '-' }} 天</span>
            <span>综合 {{ (c.totalScore ?? 0).toFixed(3) }}</span>
          </div>
        </div>
      </template>
      <div v-else-if="!loading" class="empty">无结果，填写表单后点击求解</div>
    </div>
  </div>
</template>

<style scoped>
.solve-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.form-section {
  flex-shrink: 0;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  border-bottom: 1px solid #1f1f1f;
}

.results-section {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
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

.field label,
.section-label {
  font-size: 11px;
  color: #6b7280;
}

.section-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 2px;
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

.transit-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.transit-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.transit-city {
  flex: 1;
  min-width: 0;
}

.slider-wrap {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.slider {
  -webkit-appearance: none;
  appearance: none;
  flex: 1;
  height: 4px;
  background: #2a2a2a;
  border-radius: 2px;
  outline: none;
  cursor: pointer;
}

.slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 13px;
  height: 13px;
  border-radius: 50%;
  background: #ffaa00;
  cursor: pointer;
}

.slider::-moz-range-thumb {
  width: 13px;
  height: 13px;
  border: none;
  border-radius: 50%;
  background: #ffaa00;
  cursor: pointer;
}

.slider-val {
  font-size: 12px;
  color: #6b7280;
  width: 32px;
  text-align: right;
  flex-shrink: 0;
}

.weights {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.weight-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.weight-label {
  font-size: 12px;
  color: #9ca3af;
  width: 32px;
  flex-shrink: 0;
}

.btn {
  padding: 7px 14px;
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
  margin-top: 2px;
}

.btn-primary:hover {
  background: #ffbb33;
}

.btn-ai {
  color: #0a0a0a;
  background: #6366f1;
  border-color: #6366f1;
  font-weight: 600;
  padding: 5px 12px;
}

.btn-ai:hover {
  background: #818cf8;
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
  padding: 3px 7px;
}

.results-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.results-count {
  font-size: 12px;
  color: #6b7280;
}

.ai-box {
  background: #141a2e;
  border: 1px solid #2a3a6f;
  border-radius: 6px;
  padding: 10px 12px;
}

.ai-box-head {
  font-size: 12px;
  color: #818cf8;
  font-weight: 600;
  margin-bottom: 5px;
}

.ai-box-reason {
  font-size: 12px;
  color: #c7d2fe;
  line-height: 1.5;
}

.candidate {
  background: #141414;
  border: 1px solid #1f1f1f;
  border-radius: 6px;
  padding: 10px 12px;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.candidate:hover {
  border-color: #2a2a2a;
  background: #1a1a1a;
}

.candidate.selected {
  border-color: #ffaa00;
  background: #1a1606;
}

.candidate.aipick {
  box-shadow: 0 0 0 1px #6366f1 inset;
}

.cand-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.cand-route {
  font-size: 13px;
  font-weight: 600;
  color: #e0e0e0;
  letter-spacing: 0.5px;
}

.ai-tag {
  font-size: 10px;
  font-weight: 700;
  color: #0a0a0a;
  background: #6366f1;
  padding: 1px 6px;
  border-radius: 3px;
}

.cand-cost {
  font-size: 22px;
  font-weight: 700;
  color: #ffaa00;
  line-height: 1;
}

.cand-scores {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.score {
  display: flex;
  align-items: center;
  gap: 6px;
}

.score-label {
  font-size: 11px;
  color: #6b7280;
  width: 28px;
  flex-shrink: 0;
}

.score-bar {
  flex: 1;
  height: 5px;
  background: #0a0a0a;
  border-radius: 3px;
  overflow: hidden;
}

.score-fill {
  height: 100%;
  border-radius: 3px;
  transition: width 0.3s ease;
}

.fill-cost {
  background: #22c55e;
}

.fill-comfort {
  background: #6366f1;
}

.fill-desire {
  background: #ffaa00;
}

.score-val {
  font-size: 11px;
  color: #6b7280;
  width: 32px;
  text-align: right;
  flex-shrink: 0;
}

.cand-breakdown {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  font-size: 11px;
  color: #9ca3af;
}

.cand-foot {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: #6b7280;
  border-top: 1px solid #1f1f1f;
  padding-top: 6px;
}

.empty {
  font-size: 12px;
  color: #4b5563;
  text-align: center;
  padding: 30px 0;
}
</style>
