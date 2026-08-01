// API 客户端 —— 自动注入 JWT（来自 user-center），401 时清除令牌
const TOKEN_KEY = 'fly_token'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(t) {
  if (t) localStorage.setItem(TOKEN_KEY, t)
  else localStorage.removeItem(TOKEN_KEY)
}

// user-center 地址（登录/注册/改密走它，业务 API 走本服务）
export const USER_CENTER_URL = import.meta.env.VITE_USER_CENTER_URL || 'http://localhost:3001'

async function api(path, options = {}) {
  const url = path.startsWith('/') ? `/api${path}` : `/api/${path}`
  const token = getToken()
  const headers = { 'Content-Type': 'application/json', ...options.headers }
  if (token) headers['Authorization'] = `Bearer ${token}`

  const res = await fetch(url, { ...options, headers })

  if (res.status === 401) {
    setToken(null)
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }))
    throw new Error(err.error || err.message || `HTTP ${res.status}`)
  }

  if (res.status === 204) return null
  return res.json()
}

export const get = (path, options) => api(path, { ...options, method: 'GET' })

export const post = (path, data, options) =>
  api(path, { ...options, method: 'POST', body: JSON.stringify(data) })

export const put = (path, data, options) =>
  api(path, { ...options, method: 'PUT', body: JSON.stringify(data) })

export const del = (path, options) => api(path, { ...options, method: 'DELETE' })

export default api
