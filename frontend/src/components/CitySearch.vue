<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { get } from '../api.js'

const props = defineProps({
  modelValue: { type: String, default: '' },
  placeholder: { type: String, default: '' },
})

const emit = defineEmits(['update:modelValue'])

const inputText = ref('')
const results = ref([])
const open = ref(false)
const highlightIndex = ref(-1)
const selectedCity = ref(null)
const rootEl = ref(null)
let debounceTimer = null
let seq = 0
let lastEmitted // 上次 emit 的值，用于忽略自身引起的回声

function formatCity(c) {
  return `${c.code} · ${c.name} (${c.country_name || c.country_code})`
}

async function fetchInitial() {
  if (!props.modelValue) {
    inputText.value = ''
    selectedCity.value = null
    lastEmitted = ''
    return
  }
  const mySeq = ++seq
  try {
    const res = await get(`/cities?q=${encodeURIComponent(props.modelValue)}`)
    if (mySeq !== seq) return
    const list = res.data || []
    const found = list.find((c) => c.code === props.modelValue) || list[0]
    if (found) {
      inputText.value = formatCity(found)
      selectedCity.value = found
    } else {
      inputText.value = props.modelValue
      selectedCity.value = null
    }
    lastEmitted = props.modelValue
  } catch {
    inputText.value = props.modelValue
    selectedCity.value = null
    lastEmitted = props.modelValue
  }
}

onMounted(() => {
  fetchInitial()
  document.addEventListener('click', onDocClick)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  clearTimeout(debounceTimer)
})

watch(
  () => props.modelValue,
  (v) => {
    // 忽略由自身 emit 引起的变化
    if (v === lastEmitted) return
    if (!v) {
      inputText.value = ''
      selectedCity.value = null
    } else {
      fetchInitial()
    }
  }
)

async function search(q) {
  if (!q || !q.trim()) {
    results.value = []
    open.value = false
    return
  }
  const mySeq = ++seq
  try {
    const res = await get(`/cities?q=${encodeURIComponent(q.trim())}`)
    if (mySeq !== seq) return
    results.value = res.data || []
    open.value = results.value.length > 0
    highlightIndex.value = results.value.length > 0 ? 0 : -1
  } catch {
    results.value = []
    open.value = false
  }
}

function onInput(e) {
  inputText.value = e.target.value
  const hadSelection = !!selectedCity.value
  if (hadSelection) selectedCity.value = null
  if (!inputText.value) {
    results.value = []
    open.value = false
  }
  // 重新输入意味着之前的确认选择失效，向父组件发出空串
  if (hadSelection || props.modelValue) {
    lastEmitted = ''
    emit('update:modelValue', '')
  }
  if (inputText.value) {
    clearTimeout(debounceTimer)
    debounceTimer = setTimeout(() => search(inputText.value), 200)
  }
}

function selectCity(c) {
  inputText.value = formatCity(c)
  selectedCity.value = c
  lastEmitted = c.code
  emit('update:modelValue', c.code)
  open.value = false
  results.value = []
  highlightIndex.value = -1
}

function onFocus() {
  if (results.value.length > 0) open.value = true
}

function onKeydown(e) {
  if (e.key === 'ArrowDown') {
    if (results.value.length === 0) return
    e.preventDefault()
    open.value = true
    highlightIndex.value = (highlightIndex.value + 1) % results.value.length
    return
  }
  if (e.key === 'ArrowUp') {
    if (results.value.length === 0) return
    e.preventDefault()
    open.value = true
    highlightIndex.value =
      (highlightIndex.value - 1 + results.value.length) % results.value.length
    return
  }
  if (e.key === 'Enter') {
    e.preventDefault()
    // 若输入的恰好是结果中某个 IATA 码，直接选中它
    const typed = inputText.value.trim().toUpperCase()
    const codeMatch = results.value.find((c) => c.code.toUpperCase() === typed)
    if (codeMatch) {
      selectCity(codeMatch)
      return
    }
    // 否则选中高亮项
    if (
      open.value &&
      highlightIndex.value >= 0 &&
      highlightIndex.value < results.value.length
    ) {
      selectCity(results.value[highlightIndex.value])
    }
    return
  }
  if (e.key === 'Escape') {
    open.value = false
  }
}

function onDocClick(e) {
  if (rootEl.value && !rootEl.value.contains(e.target)) {
    open.value = false
  }
}
</script>

<template>
  <div ref="rootEl" class="city-search">
    <input
      class="cs-input"
      type="text"
      :value="inputText"
      :placeholder="placeholder"
      autocomplete="off"
      @input="onInput"
      @focus="onFocus"
      @keydown="onKeydown"
    />
    <div v-if="open" class="cs-dropdown">
      <div
        v-for="(c, i) in results"
        :key="c.id || c.code"
        class="cs-item"
        :class="{ active: i === highlightIndex }"
        @mousedown.prevent="selectCity(c)"
        @mouseenter="highlightIndex = i"
      >
        {{ formatCity(c) }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.city-search {
  position: relative;
  width: 100%;
}

.cs-input {
  width: 100%;
  height: 30px;
  padding: 0 8px;
  font-size: 13px;
  color: #e0e0e0;
  background: #141414;
  border: 1px solid #2a2a2a;
  border-radius: 4px;
  outline: none;
  transition: border-color 0.15s ease;
}

.cs-input:focus {
  border-color: #ffaa00;
}

.cs-input::placeholder {
  color: #4b5563;
}

.cs-dropdown {
  position: absolute;
  top: calc(100% + 2px);
  left: 0;
  right: 0;
  z-index: 100;
  background: #0f0f0f;
  border: 1px solid #2a2a2a;
  border-radius: 4px;
  max-height: 240px;
  overflow-y: auto;
}

.cs-item {
  padding: 6px 8px;
  font-size: 13px;
  color: #e0e0e0;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cs-item:hover,
.cs-item.active {
  background: #1f1f1f;
}
</style>
