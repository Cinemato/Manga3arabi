// Thin client for the Manga3arabi API. Errors come back as ProblemDetails with a "code";
// callers show their own Arabic or English text for it (see app.errors in appStrings.js).

const TOKEN_KEY = 'auth';

// Mirrors the backend's Retention:ProjectDays (chapters are deleted this long after their last change).
export const RETENTION_DAYS = 30;

export class ApiError extends Error {
  constructor(status, code, extra = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export function readSession() {
  try {
    const saved = JSON.parse(localStorage.getItem(TOKEN_KEY));
    if (saved?.token && new Date(saved.expiresAt) > new Date()) return saved;
  } catch {
    // Corrupt entry: treat as signed out.
  }
  localStorage.removeItem(TOKEN_KEY);
  return null;
}

export function saveSession(session) {
  if (session) localStorage.setItem(TOKEN_KEY, JSON.stringify(session));
  else localStorage.removeItem(TOKEN_KEY);
}

let onUnauthorized = () => {};
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

function codeFor(status, body) {
  if (body?.code) return body.code;
  if (status === 400) return 'validation';
  if (status === 401) return 'unauthorized';
  if (status === 404) return 'not_found';
  if (status === 413) return 'too_large';
  if (status === 429) return 'rate_limited';
  return 'unexpected';
}

async function request(path, { method = 'GET', body, form, raw, signal } = {}) {
  const headers = {};
  const session = readSession();
  if (session) headers.Authorization = `Bearer ${session.token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
      signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError(0, 'offline');
  }

  if (!response.ok) {
    let problem = null;
    try {
      problem = await response.json();
    } catch {
      // Not JSON (proxy error page and the like).
    }
    if (response.status === 401 && session) onUnauthorized();
    const { code, ...extra } = problem ?? {};
    throw new ApiError(response.status, codeFor(response.status, problem), { ...extra, code });
  }

  if (raw) return response;
  if (response.status === 204) return null;
  return response.json();
}

export const api = {
  register: (email, password, displayName) => request('/auth/register', { method: 'POST', body: { email, password, displayName } }),
  login: (email, password) => request('/auth/login', { method: 'POST', body: { email, password } }),
  me: () => request('/auth/me'),
  deleteAccount: (password) => request('/account', { method: 'DELETE', body: { password } }),

  credits: () => request('/credits'),

  projects: () => request('/projects'),
  createProject: (data) => request('/projects', { method: 'POST', body: data }),
  project: (id, signal) => request(`/projects/${id}`, { signal }),
  updateProject: (id, data) => request(`/projects/${id}`, { method: 'PUT', body: data }),
  deleteProject: (id) => request(`/projects/${id}`, { method: 'DELETE' }),
  status: (id, signal) => request(`/projects/${id}/status`, { signal }),
  translate: (id, data = {}) => request(`/projects/${id}/translate`, { method: 'POST', body: data }),
  deletePage: (id, pageId) => request(`/projects/${id}/pages/${pageId}`, { method: 'DELETE' }),
  reorderPages: (id, pageIds) => request(`/projects/${id}/pages/order`, { method: 'PUT', body: { pageIds } }),

  // XHR so the upload can report progress.
  uploadPages(id, files, onProgress) {
    return new Promise((resolve, reject) => {
      const form = new FormData();
      files.forEach((file) => form.append('files', file, file.name));
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/api/projects/${id}/pages`);
      const session = readSession();
      if (session) xhr.setRequestHeader('Authorization', `Bearer ${session.token}`);
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress?.(event.loaded / event.total);
      };
      xhr.onload = () => {
        let body = null;
        try {
          body = JSON.parse(xhr.responseText);
        } catch {
          // empty
        }
        if (xhr.status >= 200 && xhr.status < 300) resolve(body);
        else {
          if (xhr.status === 401 && session) onUnauthorized();
          const { code, ...extra } = body ?? {};
          reject(new ApiError(xhr.status, codeFor(xhr.status, body), extra));
        }
      };
      xhr.onerror = () => reject(new ApiError(0, 'offline'));
      xhr.send(form);
    });
  },

  // The archive needs the bearer token, so fetch it and hand the browser a blob.
  async downloadArchive(id, format, fileName) {
    const response = await request(`/projects/${id}/download?format=${format}`, { raw: true });
    const blob = await response.blob();
    saveBlob(blob, `${fileName}.${format}`);
  },
};

export function saveBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function safeFileName(title) {
  return title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'manga';
}
