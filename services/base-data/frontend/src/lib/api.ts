/*
 * API 客户端 —— 封装 admin 后端调用，自动带 token
 */
const TOKEN_KEY = 'base_admin_token'

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}
export function setToken(t: string | null) {
  if (t) localStorage.setItem(TOKEN_KEY, t)
  else localStorage.removeItem(TOKEN_KEY)
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

async function request<T = any>(method: string, path: string, body?: any): Promise<T> {
  const headers: Record<string, string> = {}
  const token = getToken()
  if (token) headers['authorization'] = `Bearer ${token}`
  if (body !== undefined) headers['content-type'] = 'application/json'

  const res = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data.ok === false) {
    throw new ApiError(res.status, data.error || `HTTP ${res.status}`)
  }
  return data as T
}

// ---- 类型（对应 /api/admin/docs 的 RESOURCES 结构）----
export interface FieldInfo {
  name: string
  type: string
  desc: string
}
export interface ResourceInfo {
  label: string
  table: string
  pk: string
  pkType: string
  cols: string[]
  search: string[]
  labels?: Record<string, string>
  desc: string
  fields: FieldInfo[]
}
export type DocsResponse = { ok: true; resources: Record<string, ResourceInfo> }

export interface ListResponse<T = any> {
  ok: true
  data: T[]
  total: number
  page: number
  limit: number
}

export interface User {
  id: number
  email: string
  phone: string | null
  status: number
  avatar_url: string | null
  nickname: string | null
  timezone: string | null
  locale: string | null
  created_at: string
  updated_at: string | null
  last_login_at: string | null
}

// ---- API 调用 ----
export const api = {
  login: (email: string, password: string) =>
    request<{ ok: true; token: string; admin: { id: number; email: string } }>('POST', '/api/admin/login', { email, password }),
  me: () => request<{ ok: true; admin: { id: number; email: string } | null }>('GET', '/api/admin/me'),
  docs: () => request<DocsResponse>('GET', '/api/admin/docs'),
  list: <T = any>(resource: string, params: { page?: number; limit?: number; search?: string; [key: string]: any }) => {
    const q = new URLSearchParams()
    if (params.page) q.set('page', String(params.page))
    if (params.limit) q.set('limit', String(params.limit))
    if (params.search) q.set('search', params.search)
    for (const [k, v] of Object.entries(params)) {
      if (!['page', 'limit', 'search'].includes(k) && v !== undefined && v !== null && v !== '') {
        q.set(k, String(v))
      }
    }
    return request<ListResponse<T>>('GET', `/api/admin/${resource}?${q}`)
  },
  create: (resource: string, body: Record<string, any>) =>
    request<{ ok: true; id: number | string }>('POST', `/api/admin/${resource}`, body),
  update: (resource: string, id: string, body: Record<string, any>) =>
    request<{ ok: true; changes: number }>('PUT', `/api/admin/${resource}/${id}`, body),
  remove: (resource: string, id: string) =>
    request<{ ok: true; changes: number }>('DELETE', `/api/admin/${resource}/${id}`),
  listUsers: (params: { page?: number; limit?: number; search?: string }) => {
    const q = new URLSearchParams()
    if (params.page) q.set('page', String(params.page))
    if (params.limit) q.set('limit', String(params.limit))
    if (params.search) q.set('search', params.search)
    return request<{ ok: true; data: User[]; total: number; page: number; limit: number }>('GET', `/api/admin/users?${q}`)
  },
  resetPassword: (userId: number, newPassword: string) =>
    request<{ ok: true }>('POST', '/api/admin/users/reset-password', { userId, newPassword }),
  updateUser: (userId: number, body: Record<string, any>) =>
    request<{ ok: true }>('PUT', `/api/admin/users/${userId}`, body),
}
