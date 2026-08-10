<script setup>
import { ref, watch, onMounted, onBeforeUnmount, nextTick, shallowRef } from 'vue'
import { get, USER_CENTER_URL } from './api.js'
import AuthForm from './components/AuthForm.vue'
import SolvePanel from './components/SolvePanel.vue'
import FarePanel from './components/FarePanel.vue'
import CostRefPanel from './components/CostRefPanel.vue'

// 地球上的 50 个热点城市（按 IATA 码硬编码）
const HOTSPOT_CODES = [
  'JFK','NRT','LAX','LHR','CDG','SHA','PEK','ORD','ICN','SFO',
  'DFW','IAD','IAH','HKG','SIN','YYZ','BOS','SYD','SVO','BOM',
  'GRU','MEL','MEX','IST','MAD','AMS','FRA','ZRH','BKK','MIA',
  'JKT','BER','DXB','STO','DEL','VIE','MUC','EZE','SZX','CAN',
  'FCO','CPH','WAW','TLV','DOH','YVR','BRU','SCL','LIS','OSL',
]

const user = ref(null)
const authLoading = ref(true)
const cities = ref([])       // 传给子组件（兼容已有 prop）
const activeTab = ref('solve')
const selectedCandidate = ref(null)
const globeEl = ref(null)
const globe = shallowRef(null)
const globeError = ref('')
const hotspots = ref([])     // 地球上的 50 个热点城市
const cityCache = new Map()  // code -> city 对象（热点 + 航线城市缓存）

const tabs = [
  { key: 'solve', label: '路线优化' },
  { key: 'fares', label: '票组管理' },
  { key: 'cost-refs', label: '价格数据库' },
]

async function loadUser() {
  try {
    const res = await get('/auth/me')
    user.value = res.ok ? res.user : null
  } catch {
    user.value = null
  } finally {
    authLoading.value = false
  }
}

async function loadCities() {
  try {
    const res = await get('/cities')
    cities.value = res.data || []
  } catch {
    cities.value = []
  }
}

function formatCity(c) {
  return `${c.code} · ${c.name} (${c.country_name || c.country_code})`
}

// 按 IATA 码查单个城市，优先精确匹配 code
async function fetchCity(code) {
  if (!code) return null
  try {
    const res = await get(`/cities?q=${encodeURIComponent(code)}`)
    const list = res.data || []
    return list.find((c) => c.code === code) || list[0] || null
  } catch {
    return null
  }
}

async function loadHotspots() {
  const results = await Promise.all(HOTSPOT_CODES.map(fetchCity))
  const list = []
  results.forEach((c) => {
    if (c) {
      list.push(c)
      cityCache.set(c.code, c)
    }
  })
  hotspots.value = list
  updateGlobePoints()
}

// 确保一组城市码都在缓存中（航线点/弧线需要经纬度）
async function ensureCities(codes) {
  const missing = codes.filter((c) => c && !cityCache.has(c))
  if (missing.length === 0) return
  const results = await Promise.all(missing.map(fetchCity))
  results.forEach((c) => {
    if (c) cityCache.set(c.code, c)
  })
}

async function logout() {
  try {
    await fetch(`${USER_CENTER_URL}/api/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    })
  } catch { /* ignore */ }
  user.value = null
  selectedCandidate.value = null
}

function handleAuthDone() { loadUser() }

function onUnauthorized() {
  user.value = null
  selectedCandidate.value = null
}

// ---- 地球点位 ----
function hotspotPoints() {
  return hotspots.value.map((c) => ({
    lat: c.lat,
    lng: c.lng,
    label: formatCity(c),
    color: '#4a9eff',
    radius: 0.3,
    altitude: 0.01,
  }))
}

// 方案路由中出现的所有城市码（含出发、到达、中转）
function routeCityCodes(candidate) {
  if (!candidate) return []
  const codes = new Set()
  const segs = []
  if (candidate.anchor?.segments) segs.push(...candidate.anchor.segments)
  if (candidate.legs) candidate.legs.forEach((l) => l.segments && segs.push(...l.segments))
  segs.forEach((s) => {
    if (s.origin) codes.add(s.origin)
    if (s.dest) codes.add(s.dest)
  })
  ;(candidate.cities || []).forEach((c) => codes.add(c))
  return [...codes]
}

function candidatePoints(candidate) {
  if (!candidate) return []
  const pts = []
  for (const code of routeCityCodes(candidate)) {
    const c = cityCache.get(code)
    if (c) {
      pts.push({
        lat: c.lat,
        lng: c.lng,
        label: formatCity(c),
        color: '#ffaa00',
        radius: 0.4,
        altitude: 0.015,
      })
    }
  }
  return pts
}

function updateGlobePoints() {
  if (!globe.value) return
  globe.value.pointsData([...hotspotPoints(), ...candidatePoints(selectedCandidate.value)])
}

// ---- 航线弧线 ----
function buildArcs(candidate) {
  if (!candidate) return []
  const lookup = (code) => cityCache.get(code)

  const segs = []
  if (candidate.anchor?.segments) segs.push(...candidate.anchor.segments)
  if (candidate.legs) candidate.legs.forEach((l) => l.segments && segs.push(...l.segments))

  const arcs = []
  segs.forEach((s) => {
    const a = lookup(s.origin)
    const b = lookup(s.dest)
    if (a && b) arcs.push({ startLat: a.lat, startLng: a.lng, endLat: b.lat, endLng: b.lng })
  })
  // fallback: 从 cities 数组构建弧线（闭合环线）
  if (arcs.length === 0 && candidate.cities?.length > 1) {
    const cities = candidate.cities
    for (let i = 0; i < cities.length; i++) {
      const next = (i + 1) % cities.length // 闭合环线
      if (next === 0 && cities.length === 1) break
      const a = lookup(cities[i])
      const b = lookup(cities[next])
      if (a && b) arcs.push({ startLat: a.lat, startLng: a.lng, endLat: b.lat, endLng: b.lng })
    }
  }
  return arcs
}

async function onSelectCandidate(candidate) {
  selectedCandidate.value = candidate
  const codes = routeCityCodes(candidate)
  console.log('[globe] routeCityCodes:', codes)
  await ensureCities(codes)
  console.log('[globe] cityCache keys:', [...cityCache.keys()])
  const arcs = buildArcs(candidate)
  console.log('[globe] arcs:', arcs.length, JSON.stringify(arcs))
  console.log('[globe] globe.value:', !!globe.value)
  if (globe.value) {
    globe.value.arcsData(arcs)
    updateGlobePoints()
  }
}

function clearSelection() {
  selectedCandidate.value = null
  if (globe.value) {
    globe.value.arcsData([])
    updateGlobePoints()
  }
}

// ---- 地球初始化 ----
function initGlobe() {
  if (!globeEl.value || globe.value) return
  const w = globeEl.value.clientWidth
  const h = globeEl.value.clientHeight
  if (w === 0 || h === 0) {
    // 容器尚未完成布局，稍后重试
    setTimeout(initGlobe, 100)
    return
  }
  import('globe.gl').then(({ default: Globe }) => {
    globe.value = new Globe(globeEl.value)
      .globeImageUrl('//unpkg.com/three-globe/example/img/earth-night.jpg')
      .backgroundColor('#0a0a0a')
      .width(w)
      .height(h)
      .pointsData([])
      .pointColor((d) => d.color || '#4a9eff')
      .pointAltitude((d) => d.altitude ?? 0.01)
      .pointRadius((d) => d.radius ?? 0.3)
      .pointLabel((d) => d.label)
      .arcsData([])
      .arcColor(() => '#ffaa00')
      .arcDashLength(0.5)
      .arcDashGap(0.3)
      .arcDashAnimateTime(2000)
      .arcStroke(0.5)
      .arcAltitude(0.25)
    updateGlobePoints()
  }).catch((e) => {
    console.error('globe.gl 加载失败:', e)
    globeError.value = '地球加载失败：' + e.message
  })
}

// 窗口缩放时更新地球尺寸
function onResize() {
  if (!globe.value || !globeEl.value) return
  globe.value.width(globeEl.value.clientWidth).height(globeEl.value.clientHeight)
}

onMounted(async () => {
  window.addEventListener('resize', onResize)
  window.addEventListener('unauthorized', onUnauthorized)
  await loadUser()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  window.removeEventListener('unauthorized', onUnauthorized)
})

watch(user, async (u) => {
  if (u) {
    await Promise.all([loadCities(), loadHotspots()])
    await nextTick()
    if (!globe.value) initGlobe()
    else updateGlobePoints()
  } else {
    if (globe.value) { globe.value.pointsData([]); globe.value.arcsData([]) }
    selectedCandidate.value = null
  }
})
</script>

<template>
  <div class="app">
    <div v-if="authLoading" class="loading">加载中…</div>
    <AuthForm v-else-if="!user" @done="handleAuthDone" />
    <template v-else>
      <header class="topbar">
        <h1 class="title">优飞极解</h1>
        <div class="user-area">
          <span class="user-email">{{ user.email }}</span>
          <button class="btn btn-danger" type="button" @click="logout">退出</button>
        </div>
      </header>

      <main class="main">
        <div class="globe-wrap">
          <div id="globe" ref="globeEl" class="globe"></div>
          <div v-if="globeError" class="globe-error">{{ globeError }}</div>
        </div>
        <aside class="panel">
          <nav class="tabs">
            <button
              v-for="t in tabs"
              :key="t.key"
              class="tab"
              :class="{ active: activeTab === t.key }"
              type="button"
              @click="activeTab = t.key"
            >
              {{ t.label }}
            </button>
          </nav>
          <div class="tab-content">
            <SolvePanel
              v-show="activeTab === 'solve'"
              :cities="cities"
              @select="onSelectCandidate"
              @clear="clearSelection"
            />
            <FarePanel v-show="activeTab === 'fares'" :cities="cities" />
            <CostRefPanel v-show="activeTab === 'cost-refs'" :cities="cities" />
          </div>
        </aside>
      </main>
    </template>
  </div>
</template>

<style scoped>
.app {
  display: flex;
  flex-direction: column;
  height: 100vh;
  width: 100vw;
  overflow: hidden;
}

.loading {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100vh;
  color: #6b7280;
  font-size: 14px;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 48px;
  padding: 0 16px;
  background: #141414;
  border-bottom: 1px solid #1f1f1f;
  flex-shrink: 0;
}

.title {
  font-size: 16px;
  font-weight: 600;
  color: #e0e0e0;
}

.user-area {
  display: flex;
  align-items: center;
  gap: 12px;
}

.user-email {
  font-size: 13px;
  color: #6b7280;
}

.btn {
  padding: 5px 14px;
  font-size: 13px;
  color: #e0e0e0;
  background: #1f1f1f;
  border: 1px solid #2a2a2a;
  border-radius: 4px;
  cursor: pointer;
  transition: background 0.15s ease;
}

.btn:hover { background: #2a2a2a; }

.btn-danger {
  color: #ef4444;
  border-color: #3a1f1f;
}

.btn-danger:hover { background: #2a1515; }

.main {
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.globe-wrap {
  width: 67%;
  height: 100%;
  position: relative;
  overflow: hidden;
  flex-shrink: 0;
}

.globe {
  width: 100%;
  height: 100%;
  position: relative;
}

.globe-error {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  color: #6b7280;
  font-size: 13px;
  text-align: center;
}

.panel {
  width: 33%;
  height: 100%;
  background: #0f0f0f;
  border-left: 1px solid #1f1f1f;
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex-shrink: 0;
  z-index: 10;
  position: relative;
}

.tabs {
  display: flex;
  border-bottom: 1px solid #1f1f1f;
  flex-shrink: 0;
}

.tab {
  flex: 1;
  padding: 10px 8px;
  font-size: 13px;
  color: #6b7280;
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  cursor: pointer;
  transition: color 0.15s ease;
}

.tab:hover { color: #e0e0e0; }

.tab.active {
  color: #ffaa00;
  border-bottom-color: #ffaa00;
}

.tab-content {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
</style>
