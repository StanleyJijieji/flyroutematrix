// API 客户端 —— token 走 httpOnly cookie（ADR-0009），credentials:'include' 自动携带
// user-center 地址（登录/注册/改密走它，业务 API 走本服务）
export const USER_CENTER_URL = import.meta.env.VITE_USER_CENTER_URL || 'http://localhost:3001'

async function api(path, options = {}) {
  const url = path.startsWith('/') ? `/api${path}` : `/api/${path}`
  const headers = { 'Content-Type': 'application/json', ...options.headers }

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

export const get = (path, options) => api(path, { ...options, method: 'GET' })

export const post = (path, data, options) =>
  api(path, { ...options, method: 'POST', body: JSON.stringify(data) })

export const put = (path, data, options) =>
  api(path, { ...options, method: 'PUT', body: JSON.stringify(data) })

export const del = (path, options) => api(path, { ...options, method: 'DELETE' })

export default api
