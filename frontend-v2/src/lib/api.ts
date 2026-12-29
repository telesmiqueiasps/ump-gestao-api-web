export const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'https://umpgestaopopb-825585682536.us-west1.run.app'

export function getAccessToken(): string | null {
  return localStorage.getItem('access_token')
}

let refreshPromise: Promise<boolean> | null = null

async function tryRefresh(): Promise<boolean> {
  if (refreshPromise) return refreshPromise

  refreshPromise = (async () => {
    const refresh_token = localStorage.getItem('refresh_token')
    if (!refresh_token) return false
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token }),
      })
      if (!res.ok) return false
      const data = await res.json()
      localStorage.setItem('access_token', data.access_token)
      localStorage.setItem('refresh_token', data.refresh_token)
      return true
    } catch {
      return false
    } finally {
      refreshPromise = null
    }
  })()

  return refreshPromise
}

async function request<T>(
  method: string,
  path: string,
  body: unknown = null,
  isFormData = false,
  customTimeout = 30000
): Promise<T> {
  const token = localStorage.getItem('access_token')

  const headers: Record<string, string> = {}
  if (token) headers['Authorization'] = `Bearer ${token}`
  if (!isFormData) headers['Content-Type'] = 'application/json'

  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(), customTimeout)

  const options: RequestInit = {
    method,
    headers,
    signal: controller.signal,
  }
  if (body !== null && body !== undefined) {
    options.body = isFormData ? (body as FormData) : JSON.stringify(body)
  }

  let res: Response
  try {
    res = await fetch(`${API_BASE_URL}${path}`, options)
  } catch (err: unknown) {
    window.clearTimeout(timeoutId)
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Servidor demorando para responder. Aguarde e tente novamente.')
    }
    throw err
  }
  window.clearTimeout(timeoutId)

  if (res.status === 401 && !path.includes('/auth/')) {
    const refreshed = await tryRefresh()
    if (refreshed) {
      headers['Authorization'] = `Bearer ${localStorage.getItem('access_token')}`
      res = await fetch(`${API_BASE_URL}${path}`, { ...options, headers })
    } else {
      localStorage.removeItem('access_token')
      localStorage.removeItem('refresh_token')
      localStorage.removeItem('user')
      window.location.href = '/login'
      throw new Error('Sessão expirada')
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: `Erro ${res.status}` }))
    let message = `Erro ${res.status}`
    if (typeof err.detail === 'string') {
      message = err.detail
    } else if (Array.isArray(err.detail)) {
      message = err.detail.map((d: { msg?: string; detail?: string }) => d.msg || d.detail || JSON.stringify(d)).join(', ')
    } else if (err.message) {
      message = err.message
    }
    throw new Error(message)
  }

  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

export const api = {
  get: <T>(path: string, timeout?: number) => request<T>('GET', path, null, false, timeout),
  post: <T>(path: string, body?: unknown, timeout?: number) => request<T>('POST', path, body ?? null, false, timeout),
  put: <T>(path: string, body?: unknown, timeout?: number) => request<T>('PUT', path, body ?? null, false, timeout),
  delete: <T = void>(path: string, timeout?: number) => request<T>('DELETE', path, null, false, timeout),
  upload: <T>(path: string, formData: FormData, timeout?: number) => request<T>('POST', path, formData, true, timeout),
}
