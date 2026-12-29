import { api } from "./api.js";

const THEME_KEY = "covara-theme";
const body = document.body;
const root = document.documentElement;
const rootPath = body.dataset.root || ".";

export const esc = (value) => String(value ?? "")
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");

export const listFrom = (payload, key) => {
  const value = Array.isArray(payload) ? payload : (payload?.[key] || payload?.data || []);
  return Array.isArray(value) ? value : [];
};

export const idOf = (item) => item?.id || item?._id || item?.userId || item?.conversationId || "";
export const nameOf = (item) => item?.name || item?.displayName
  || [item?.firstName, item?.lastName].filter(Boolean).join(" ") || item?.email || "Unknown";
export const initials = (item) => nameOf(item).split(/\s+/).filter(Boolean).slice(0, 2)
  .map((part) => part[0]).join("").toUpperCase() || "C";
export const dateLabel = (value) => value
  ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value))
  : "";

export function pageUrl(page) {
  return `${rootPath}/pages/${page}.html`;
}

export function homeUrl() {
  return `${rootPath}/index.html`;
}

export function applyTheme(theme = localStorage.getItem(THEME_KEY) || "system") {
  const selected = ["light", "dark", "system"].includes(theme) ? theme : "system";
  if (selected === "system") root.removeAttribute("data-theme");
  else root.dataset.theme = selected;
  localStorage.setItem(THEME_KEY, selected);
  const button = document.querySelector("[data-theme-toggle]");
  if (button) button.setAttribute("aria-label", `Theme: ${selected}. Change theme`);
}

function cycleTheme() {
  const current = localStorage.getItem(THEME_KEY) || "system";
  applyTheme(current === "system" ? "light" : current === "light" ? "dark" : "system");
}

function navLink(page, icon, label) {
  return `<a href="${pageUrl(page)}"><span aria-hidden="true">${icon}</span><span>${label}</span></a>`;
}

function shellHeader(user) {
  const authenticated = Boolean(user);
  const links = authenticated
    ? `${navLink("dashboard", "⌂", "Dashboard")}${navLink("conversations", "☷", "Conversations")}${navLink("contacts", "♧", "Contacts")}${navLink("requests", "↗", "Requests")}${navLink("groups", "◌", "Groups")}<hr>${navLink("notifications", "✦", "Notifications")}${navLink("profile", "◎", "Profile")}${navLink("settings", "⚙", "Settings")}${navLink("privacy", "◈", "Privacy")}${navLink("devices", "▣", "Devices")}${navLink("security", "✓", "Security")}`
    : `${navLink("../index", "→", "Sign in")}${navLink("register", "+", "Create account")}${navLink("recovery", "?", "Account recovery")}`;
  return `<header class="site-header" aria-label="COVARA header">
    <a class="brand" href="${authenticated ? pageUrl("dashboard") : homeUrl()}" aria-label="COVARA home">
      <img class="brand__mark" src="${rootPath}/assets/logo.svg" alt=""><span class="brand__name">COVARA</span>
    </a>
    <div class="header-actions">
      <span class="connection-status" data-connection-status role="status">Checking connection…</span>
      <button class="button button--quiet theme-toggle" data-theme-toggle type="button"><span aria-hidden="true">◐</span><span>Theme</span></button>
      <details class="page-menu">
        <summary class="button button--quiet"><span aria-hidden="true">☰</span><span>Menu</span></summary>
        <nav class="page-menu__links" aria-label="Page navigation">${links}${authenticated ? '<hr><button type="button" data-sign-out>↪&nbsp; Sign out</button>' : ""}</nav>
      </details>
    </div>
  </header>`;
}

function shellFooter() {
  return `<footer class="site-footer"><span>© <span data-current-year></span> COVARA</span><span class="footer-separator" aria-hidden="true"></span><span data-footer-status>Private by design</span></footer>`;
}

export function stateCard(title, copy, kind = "empty", action = "") {
  const icon = kind === "error" ? "!" : kind === "loading" ? "…" : "○";
  return `<div class="state-card state-card--${kind}" role="status"><div class="state-card__icon" aria-hidden="true">${icon}</div><h3>${esc(title)}</h3><p>${esc(copy)}</p>${action}</div>`;
}

export function pageLayout({ kicker, title, copy = "", action = "", content = "" }) {
  return `<main class="page-container"><div class="page-header"><div><p class="eyebrow">${esc(kicker)}</p><h1>${esc(title)}</h1>${copy ? `<p class="page-header__copy">${esc(copy)}</p>` : ""}</div>${action}</div>${content}</main>`;
}

function setConnection(online, detail = "") {
  const offline = !online || !navigator.onLine;
  document.querySelector("[data-offline-banner]")?.toggleAttribute("hidden", !offline);
  const status = document.querySelector("[data-connection-status]");
  if (status) {
    status.textContent = offline ? "Offline" : (detail || "Connected");
    status.dataset.state = offline ? "offline" : "online";
  }
  const footer = document.querySelector("[data-footer-status]");
  if (footer) footer.textContent = offline ? "Offline shell available" : "Private by design";
}

async function checkBackend() {
  if (!navigator.onLine) return setConnection(false);
  try {
    const health = await api.health();
    setConnection(true, health?.database === "connected" ? "Backend connected" : "Database offline");
  } catch {
    setConnection(false, "Backend unavailable");
  }
}

export function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

export function setFormStatus(form, message, state = "error") {
  const target = form?.querySelector("[data-form-status]");
  if (!target) return;
  target.textContent = message;
  target.dataset.state = state;
}

export async function requireAuth() {
  try {
    const response = await api.me();
    return response;
  } catch (error) {
    if (error.status === 401) window.location.replace(homeUrl());
    throw error;
  }
}

export function initShell(user = null) {
  document.querySelector("#site-header")?.replaceWith(document.createRange().createContextualFragment(shellHeader(user)));
  document.querySelector("#site-footer")?.replaceWith(document.createRange().createContextualFragment(shellFooter()));
  document.querySelector("[data-current-year]")?.append(new Date().getFullYear());
  document.querySelector("[data-theme-toggle]")?.addEventListener("click", cycleTheme);
  document.querySelector("[data-sign-out]")?.addEventListener("click", async () => {
    try { await api.logout(); } finally { window.location.replace(homeUrl()); }
  });
  document.addEventListener("click", (event) => {
    const menu = document.querySelector(".page-menu[open]");
    if (menu && !menu.contains(event.target)) menu.removeAttribute("open");
  });
  window.addEventListener("online", () => checkBackend());
  window.addEventListener("offline", () => setConnection(false));
  applyTheme();
  checkBackend();
}

export async function boot({ auth = false, page }) {
  if (auth) {
    let session = null;
    try { session = await api.me(); } catch (error) {
      if (error.status !== 401 && page !== "index") {
        document.querySelector("[data-page-error]")?.replaceChildren(document.createTextNode(error.message));
      }
    }
    if (session?.user) {
      window.location.replace(pageUrl("dashboard"));
      return null;
    }
    initShell(null);
    return null;
  }
  const session = await requireAuth();
  initShell(session.user);
  return session;
}

export function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register(`${rootPath}/service-worker.js`, { scope: `${rootPath}/` }).catch(() => {}));
  }
}

export function encodeMessage(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}

export function decodeMessage(value) {
  try {
    const binary = atob(value);
    return new TextDecoder().decode(Uint8Array.from(binary, (character) => character.charCodeAt(0)));
  } catch { return "Encrypted message"; }
}

export function randomNonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes));
}

registerServiceWorker();