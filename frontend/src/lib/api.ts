// API 客户端 —— token 走 httpOnly cookie（ADR-0009），credentials:'include' 自动携带

export const USER_CENTER_URL = import.meta.env.VITE_USER_CENTER_URL || 'http://localhost:3001'
export const BASE_DATA_URL = import.meta.env.VITE_BASE_DATA_URL || 'http://localhost:3002'

async function api(base: string, path: string, options: RequestInit = {}) {
  const url = path.startsWith('/') ? `${base}/api${path}` : `${base}/api/${path}`
  const headers: Record<string, string> = { ...options.headers as Record<string, string> }
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json'
  }
  const res = await fetch(url, { ...options, headers, credentials: 'include' })
  if (res.status === 401) {
    window.dispatchEvent(new Event('unauthorized'))
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }))
    throw new Error(err.error || err.message || `HTTP ${res.status}`)
  }
  if (res.status === 204) return null
  return res.json()
}

// 本服务 API（flyroutematrix）
async function localApi(path: string, options: RequestInit = {}) {
  const url = path.startsWith('/') ? `/api${path}` : `/api/${path}`
  const headers: Record<string, string> = { ...options.headers as Record<string, string> }
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json'
  }
  const res = await fetch(url, { ...options, headers, credentials: 'include' })
  if (res.status === 401) window.dispatchEvent(new Event('unauthorized'))
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }))
    throw new Error(err.error || err.message || `HTTP ${res.status}`)
  }
  if (res.status === 204) return null
  return res.json()
}

// ---- Auth (user-center) ----
export const auth = {
  sendCode: (email: string, type: 'register' | 'reset') =>
    api(USER_CENTER_URL, '/auth/send-code', { method: 'POST', body: JSON.stringify({ email, type }) }),
  register: (email: string, code: string, password: string) =>
    api(USER_CENTER_URL, '/auth/register', { method: 'POST', body: JSON.stringify({ email, code, password }) }),
  login: (email: string, password: string) =>
    api(USER_CENTER_URL, '/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  logout: () => api(USER_CENTER_URL, '/auth/logout', { method: 'POST' }),
  me: () => api(USER_CENTER_URL, '/auth/me'),
  changePassword: (currentPassword: string, newPassword: string) =>
    api(USER_CENTER_URL, '/auth/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) }),
}

// ---- Profile (user-center) ----
export const profile = {
  get: () => api(USER_CENTER_URL, '/profile'),
  update: (data: { nickname?: string; avatar_url?: string; locale?: string; timezone?: string }) =>
    api(USER_CENTER_URL, '/profile', { method: 'PUT', body: JSON.stringify(data) }),
}

// ---- Upload (base-data) ----
export const upload = {
  avatar: async (file: File) => {
    const res = await fetch(`${BASE_DATA_URL}/api/public/upload`, {
      method: 'POST',
      headers: { 'Content-Type': file.type },
      body: file,
      credentials: 'include',
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: '上传失败' }))
      throw new Error(err.error || '上传失败')
    }
    return res.json()
  },
}

// ---- Airport search (base-data) ----
export const airports = {
  search: (q: string) =>
    api(BASE_DATA_URL, `/public/airports/search?q=${encodeURIComponent(q)}`),
}

// ---- Plans (flyroutematrix local) ----
export const plans = {
  list: () => localApi('/plans'),
  get: (id: number) => localApi(`/plans/${id}`),
  create: (data: { name: string; origin_city: string; return_city?: string; depart_date: string; return_date: string; stopovers?: any[] }) =>
    localApi('/plans', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: number, data: any) =>
    localApi(`/plans/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  remove: (id: number) => localApi(`/plans/${id}`, { method: 'DELETE' }),
  search: (id: number) => localApi(`/plans/${id}/search`, { method: 'POST' }),
  analyze: (id: number) => localApi(`/plans/${id}/analyze`, { method: 'POST' }),
  createFare: (planId: number, data: { type: string; segments: any[]; price: number; currency?: string }) =>
    localApi(`/plans/${planId}/fares`, { method: 'POST', body: JSON.stringify(data) }),
  deleteFare: (planId: number, fareId: number) =>
    localApi(`/plans/${planId}/fares/${fareId}`, { method: 'DELETE' }),
}

// ---- Cities (flyroutematrix local, reads from base.db) ----
export const cities = {
  search: (q: string) => localApi(`/cities?q=${encodeURIComponent(q)}`),
}

// ---- Local Airports (flyroutematrix local, reads from base.db) ----
export const localAirports = {
  search: (q: string) => localApi(`/airports?q=${encodeURIComponent(q)}`),
  searchByCity: (q: string) =>
    localApi(`/airports?q=${encodeURIComponent(q)}&types=large_airport,medium_airport`),
}
