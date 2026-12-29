import { API_BASE_URL } from "./config.js";

export const API_BASE = API_BASE_URL.replace(/\/$/, "");
const REQUEST_TIMEOUT_MS = 15000;
const MAX_READ_RETRIES = 2;
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const AUTH_EXEMPT_PATHS = new Set(["/auth/login", "/auth/register", "/auth/recovery"]);
let csrfToken = "";

export function getApiErrorMessage(value, fallback = "COVARA could not complete that request.") {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    const messages = value.map((item) => getApiErrorMessage(item, "")).filter(Boolean);
    if (messages.length) return messages.join(" ");
  }
  if (value && typeof value === "object") {
    for (const key of ["message", "error", "detail", "title"]) {
      const message = getApiErrorMessage(value[key], "");
      if (message) return message;
    }
  }
  return fallback;
}

function requestUrl(path) {
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}/${String(path).replace(/^\/+/, "")}`;
}

function isRetryableRead(method, path) {
  return method === "GET" && (path === "/health" || path === "/health/live" || path === "/health/ready");
}

async function fetchWithTimeout(url, options) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new ApiError("COVARA is taking too long to respond. The service may be waking from a cold start; please try again.", 0, null, "timeout");
    }
    throw new ApiError("COVARA could not be reached. Check your connection and try again.", 0, null, "network");
  } finally {
    clearTimeout(timeout);
  }
}

export class ApiError extends Error {
  constructor(message, status = 0, payload = null, kind = "http") {
    super(getApiErrorMessage(message));
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
    this.kind = kind;
  }
}

async function readPayload(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

function httpErrorMessage(status, payload) {
  if (payload?.error === "DATABASE_UNAVAILABLE") {
    return "COVARA is reachable, but its database is unavailable. Please try again shortly.";
  }
  if (status === 401) return getApiErrorMessage(payload, "Your session has expired. Please sign in again.");
  if (status === 403 && payload?.error === "CORS_ORIGIN_NOT_ALLOWED") {
    return "COVARA rejected this frontend origin. Check the backend CLIENT_ORIGIN setting.";
  }
  if (status === 403) return getApiErrorMessage(payload, "This request was not authorized.");
  if (status === 429) return getApiErrorMessage(payload, "Too many requests. Please wait and try again.");
  if (status >= 500) return getApiErrorMessage(payload, "COVARA encountered a server error. Please try again.");
  return getApiErrorMessage(payload, `Request failed (${status}).`);
}

async function fetchResponse(path, options, retryCount = 0) {
  const method = (options.method || "GET").toUpperCase();
  const url = requestUrl(path);
  try {
    const response = await fetchWithTimeout(url, options);
    const payload = await readPayload(response);
    if (!response.ok) {
      const kind = response.status === 401 || response.status === 403
        ? "authentication"
        : response.status >= 500 ? "server" : "http";
      if (isRetryableRead(method, path) && retryCount < MAX_READ_RETRIES && response.status >= 500) {
        await new Promise((resolve) => setTimeout(resolve, 500 * (retryCount + 1)));
        return fetchResponse(path, options, retryCount + 1);
      }
      throw new ApiError(httpErrorMessage(response.status, payload), response.status, payload, kind);
    }
    return payload;
  } catch (error) {
    if (error instanceof ApiError && error.status === 0 && isRetryableRead(method, path) && retryCount < MAX_READ_RETRIES) {
      await new Promise((resolve) => setTimeout(resolve, 500 * (retryCount + 1)));
      return fetchResponse(path, options, retryCount + 1);
    }
    throw error;
  }
}

async function ensureCsrf() {
  if (csrfToken) return csrfToken;
  const payload = await fetchResponse("/auth/csrf", {
    method: "GET",
    headers: { Accept: "application/json" },
    credentials: "include",
    cache: "no-store"
  });
  csrfToken = typeof payload?.csrfToken === "string" ? payload.csrfToken : "";
  if (!csrfToken) throw new ApiError("COVARA did not provide a CSRF token. Please refresh and try again.", 500, payload, "server");
  return csrfToken;
}

async function request(path, options = {}, csrfRetried = false) {
  const headers = { Accept: "application/json", ...(options.headers || {}) };
  const method = (options.method || "GET").toUpperCase();
  if (MUTATING_METHODS.has(method) && !AUTH_EXEMPT_PATHS.has(path)) {
    headers["X-CSRF-Token"] = await ensureCsrf();
  }
  let body = options.body;
  if (body !== undefined && body !== null && typeof body !== "string") {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }
  try {
    const payload = await fetchResponse(path, {
      ...options, method, body, headers, credentials: "include", cache: "no-store"
    });
    if (payload?.csrfToken) csrfToken = payload.csrfToken;
    return payload;
  } catch (error) {
    if (error?.payload?.error === "CSRF_TOKEN_INVALID" && !csrfRetried) {
      csrfToken = "";
      return request(path, options, true);
    }
    console.warn("COVARA API request failed", {
      method,
      path,
      status: error?.status || 0,
      kind: error?.kind || "unknown",
      code: typeof error?.payload?.error === "string" ? error.payload.error : undefined
    });
    throw error instanceof ApiError ? error : new ApiError(getApiErrorMessage(error), 0, null, "network");
  }
}

export const api = {
  request,
  health: () => request("/health"),
  register: (body) => request("/auth/register", { method: "POST", body }),
  login: (body) => request("/auth/login", { method: "POST", body }),
  logout: () => request("/auth/logout", { method: "POST" }),
  recovery: (body) => request("/auth/recovery", { method: "POST", body }),
  me: () => request("/auth/me"),
  conversations: (cursor = "") => request(`/conversations${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`),
  searchConversations: (query) => request(`/conversations/search?q=${encodeURIComponent(query)}`),
  createConversation: (body) => request("/conversations", { method: "POST", body }),
  messages: (id, cursor = "", limit = 50) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (cursor) params.set("cursor", cursor);
    return request(`/conversations/${encodeURIComponent(id)}/messages?${params}`);
  },
  sendMessage: (id, body) => request(`/conversations/${encodeURIComponent(id)}/messages`, { method: "POST", body }),
  contacts: () => request("/contacts"),
  addContact: (body) => request("/contacts/requests", { method: "POST", body }),
  requests: () => request("/contacts/requests"),
  acceptRequest: (id) => request(`/contacts/requests/${encodeURIComponent(id)}/accept`, { method: "POST" }),
  declineRequest: (id) => request(`/contacts/requests/${encodeURIComponent(id)}/decline`, { method: "POST" }),
  user: () => request("/users/me"),
  updateUser: (body) => request("/users/me", { method: "PATCH", body }),
  privacy: () => request("/privacy/settings"),
  updatePrivacy: (body) => request("/privacy/settings", { method: "PATCH", body }),
  devices: () => request("/devices"),
  removeDevice: (id) => request(`/devices/${encodeURIComponent(id)}`, { method: "DELETE" }),
  revokeAllDevices: () => request("/devices/revoke-all", { method: "POST" }),
  notifications: () => request("/notifications"),
  markNotificationRead: (id) => request(`/notifications/${encodeURIComponent(id)}/read`, { method: "POST" }),
  readAllNotifications: () => request("/notifications/read-all", { method: "POST" }),
  groups: () => request("/groups"),
  group: (id) => request(`/groups/${encodeURIComponent(id)}`),
  createGroup: (body) => request("/groups", { method: "POST", body }),
  addGroupMember: (id, body) => request(`/groups/${encodeURIComponent(id)}/members`, { method: "POST", body }),
  removeGroupMember: (id, userId) => request(`/groups/${encodeURIComponent(id)}/members/${encodeURIComponent(userId)}`, { method: "DELETE" }),
  blockContact: (id) => request(`/contacts/${encodeURIComponent(id)}/block`, { method: "POST" }),
  unblockContact: (id) => request(`/contacts/${encodeURIComponent(id)}/block`, { method: "DELETE" })
};

export function checkHealth() { return api.health(); }