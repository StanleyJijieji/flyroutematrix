<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import { get, post, del } from '../api.js'
import CitySearch from './CitySearch.vue'

defineProps({
  cities: { type: Array, default: () => [] },
})

const categories = [
  { value: 'lodging', label: '住宿' },
  { value: 'daily', label: '日常' },
  { value: 'transport', label: '交通' },
  { value: 'visa', label: '签证' },
]

const tierOptions = {
  lodging: [
    { value: '1star_downtown', label: '1星市区' },
    { value: '1star_suburb', label: '1星郊外' },
    { value: '2star_downtown', label: '2星市区' },
    { value: '2star_suburb', label: '2星郊外' },
    { value: '3star_downtown', label: '3星市区' },
    { value: '3star_suburb', label: '3星郊外' },
    { value: '4star_downtown', label: '4星市区' },
    { value: '4star_suburb', label: '4星郊外' },
    { value: '5star_downtown', label: '5星市区' },
    { value: '5star_suburb', label: '5星郊外' },
  ],
  daily: [
    { value: 'budget', label: '穷游' },
    { value: 'tight', label: '紧巴' },
    { value: 'comfort', label: '舒适' },
    { value: 'luxury', label: '豪华' },
    { value: 'extravagant', label: '奢靡' },
  ],
  visa: [
    { value: 'single', label: '单次' },
    { value: 'multiple', label: '多次' },
  ],
  transport: [{ value: 'local', label: '当地交通' }],
}

const filterCity = ref('')
const filterCategory = ref('lodging')
const refs = ref([])
const loading = ref(false)
const error = ref('')

const editingTier = ref(null)
const editPrice = ref('')
const editInputEl = ref(null)

const currentTiers = computed(() => tierOptions[filterCategory.value] || [])

function refFor(tierValue) {
  return refs.value.find((r) => r.tier === tierValue) || null
}

async function load() {
  if (!filterCity.value) {
    refs.value = []
    return
  }
  loading.value = true
  error.value = ''
  try {
    const res = await get(
      `/cost-refs?city=${encodeURIComponent(filterCity.value)}&category=${filterCategory.value}`
    )
    refs.value = res.data || []
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

watch(filterCity, () => {
  editingTier.value = null
  load()
})
watch(filterCategory, () => {
  editingTier.value = null
  load()
})

function startEdit(tierValue) {
  const r = refFor(tierValue)
  editingTier.value = tierValue
  editPrice.value = r ? String(r.price) : ''
  nextTick(() => {
    const el = Array.isArray(editInputEl.value)
      ? editInputEl.value[0]
      : editInputEl.value
    el?.focus?.()
    el?.select?.()
  })
}

function cancelEdit() {
  editingTier.value = null
}

async function saveEdit(tierValue) {
  if (editingTier.value !== tierValue) return
  const raw = editPrice.value
  const price = Number(raw)
  editingTier.value = null
  if (raw === '' || raw == null || isNaN(price)) return
  const r = refFor(tierValue)
  error.value = ''
  try {
    await post('/cost-refs', {
      city_code: filterCity.value,
      category: filterCategory.value,
      tier: tierValue,
      price,
      currency: r?.currency || 'CNY',
      note: r?.note ?? null,
    })
    await load()
  } catch (e) {
    error.value = e.message
  }
}

async function remove(id) {
  if (!confirm('删除该价格？')) return
  error.value = ''
  try {
    await del(`/cost-refs/${id}`)
    await load()
  } catch (e) {
    error.value = e.message
  }
}
</script>

<template>
  <div class="costref-panel">
    <div class="filter-bar">
      <CitySearch v-model="filterCity" placeholder="搜索城市（如 PEK / 北京）" />
    </div>

    <div class="pill-tabs">
      <button
        v-for="c in categories"
        :key="c.value"
        class="pill"
        :class="{ active: filterCategory === c.value }"
        type="button"
        @click="filterCategory = c.value"
      >
        {{ c.label }}
      </button>
    </div>

    <div v-if="error" class="msg msg-error">{{ error }}</div>

    <div class="list">
      <div v-if="loading" class="empty">加载中…</div>
      <template v-else-if="filterCity">
        <div v-for="t in currentTiers" :key="t.value" class="ref-row">
          <span class="ref-tier">{{ t.label }}</span>
          <span v-if="refFor(t.value)?.note" class="ref-note" :title="refFor(t.value).note">
            {{ refFor(t.value).note }}
          </span>
          <span v-else class="ref-note ref-note-empty">—</span>

          <div class="ref-price-area">
            <input
              v-if="editingTier === t.value"
              ref="editInputEl"
              v-model="editPrice"
              class="price-input"
              type="number"
              step="any"
              placeholder="价格"
              @keydown.enter="saveEdit(t.value)"
              @keydown.esc="cancelEdit"
              @blur="saveEdit(t.value)"
            />
            <span
              v-else
              class="ref-price"
              :class="{ placeholder: !refFor(t.value) }"
              @click="startEdit(t.value)"
            >
              {{ refFor(t.value) ? `¥${refFor(t.value).price}` : '设置价格' }}
            </span>
          </div>

          <button
            v-if="refFor(t.value)"
            class="btn-mini btn-del"
            type="button"
            @click="remove(refFor(t.value).id)"
          >
            删除
          </button>
        </div>
      </template>
      <div v-else class="empty">请先选择城市</div>
    </div>
  </div>
</template>

<style scoped>
.costref-panel {
  height: 100%;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.filter-bar {
  display: flex;
  gap: 8px;
}

.pill-tabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.pill {
  padding: 5px 14px;
  font-size: 13px;
  color: #9ca3af;
  background: #141414;
  border: 1px solid #2a2a2a;
  border-radius: 999px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.pill:hover {
  color: #e0e0e0;
  background: #1f1f1f;
}

.pill.active {
  color: #0a0a0a;
  background: #ffaa00;
  border-color: #ffaa00;
  font-weight: 600;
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

.list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ref-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 10px;
  background: #141414;
  border: 1px solid #1f1f1f;
  border-radius: 4px;
}

.ref-row:hover {
  background: #1a1a1a;
}

.ref-tier {
  font-size: 13px;
  color: #e0e0e0;
  font-weight: 600;
  flex-shrink: 0;
  min-width: 64px;
}

.ref-note {
  flex: 1;
  font-size: 11px;
  color: #6b7280;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}

.ref-note-empty {
  color: #3a3a3a;
}

.ref-price-area {
  flex-shrink: 0;
  display: flex;
  align-items: center;
}

.ref-price {
  font-size: 13px;
  color: #ffaa00;
  font-weight: 600;
  cursor: pointer;
  padding: 2px 6px;
  border-radius: 4px;
  white-space: nowrap;
}

.ref-price:hover {
  background: #1f1f1f;
}

.ref-price.placeholder {
  color: #6b7280;
  font-weight: 400;
}

.price-input {
  width: 90px;
  height: 28px;
  padding: 0 8px;
  font-size: 13px;
  color: #ffaa00;
  background: #0a0a0a;
  border: 1px solid #ffaa00;
  border-radius: 4px;
  outline: none;
}

.price-input::placeholder {
  color: #4b5563;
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
