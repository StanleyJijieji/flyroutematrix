// Simple fetch wrapper for the backend API.
// All requests are sent to /api/<path> and proxied to the Node backend in dev.

async function api(path, options = {}) {
  const url = path.startsWith('/') ? `/api${path}` : `/api/${path}`

  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }))
    throw new Error(err.error || err.message || `HTTP ${res.status}`)
  }

  // Some responses (e.g. 204 No Content) have no body.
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
