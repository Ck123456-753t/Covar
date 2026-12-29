import { API_BASE_URL } from "./config.js";

const API_BASE = (API_BASE_URL || "/api/v1").replace(/\/$/, "");
let csrfToken = "";

export class ApiError extends Error {
  constructor(message, status = 0, payload = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

async function request(path, options = {}) {
  const headers = { Accept: "application/json", ...(options.headers || {}) };
  const method = (options.method || "GET").toUpperCase();
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)
    && !/^\/auth\/(login|register|recovery)$/.test(path)) {
    if (!csrfToken) {
      const csrfResponse = await fetch(`${API_BASE}/auth/csrf`, { credentials: "include", cache: "no-store" });
      const csrfPayload = await csrfResponse.json();
      csrfToken = csrfPayload.csrfToken || "";
    }
    if (csrfToken) headers["X-CSRF-Token"] = csrfToken;
  }
  let body = options.body;
  if (body !== undefined && body !== null && typeof body !== "string") {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options, method, body, headers, credentials: "include", cache: "no-store"
    });
  } catch (error) {
    throw new ApiError("Unable to reach COVARA. Check your connection and try again.", 0, error);
  }
  const text = await response.text();
  let payload = null;
  if (text) {
    try { payload = JSON.parse(text); } catch { payload = { message: text }; }
  }
  if (!response.ok) {
    throw new ApiError(payload?.message || payload?.error || `Request failed (${response.status})`, response.status, payload);
  }
  if (payload?.csrfToken) csrfToken = payload.csrfToken;
  return payload;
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