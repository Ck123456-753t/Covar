import { api, ApiError } from "./api.js";

const THEME_KEY = "covara-theme";
const root = document.documentElement;
const appRoot = document.querySelector("#app-root");
const headerLogout = document.querySelector("#header-logout");
const connectionStatus = document.querySelector("#connection-status");
const footerStatus = document.querySelector("#footer-status");
const offlineBanner = document.querySelector("#offline-banner");

const state = {
  user: null,
  settings: {},
  mode: "login",
  view: "dashboard",
  selectedConversation: null,
  conversations: [],
  nextCursor: null,
  messages: [],
  contacts: [],
  requests: [],
  devices: [],
  privacy: {},
  notifications: [],
  loading: false,
  messageLoading: false,
  error: "",
  viewError: "",
  notice: ""
};

const esc = (value) => String(value ?? "")
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
const text = (value, fallback = "") => value === undefined || value === null || value === "" ? fallback : String(value);
const listFrom = (payload, key) => {
  const value = Array.isArray(payload) ? payload : (payload?.[key] || payload?.data || []);
  return Array.isArray(value) ? value : [];
};
const idOf = (item) => item?.id || item?._id || item?.userId || item?.conversationId || "";
const nameOf = (item) => item?.name || item?.displayName || [item?.firstName, item?.lastName].filter(Boolean).join(" ") || item?.email || "Unknown contact";
const initials = (item) => nameOf(item).split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "C";
const dateLabel = (value) => value ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value)) : "";

function preferredTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  return ["light", "dark", "system"].includes(saved) ? saved : "system";
}

function applyTheme(theme = preferredTheme()) {
  if (theme === "system") root.removeAttribute("data-theme");
  else root.dataset.theme = theme;
  const toggle = document.querySelector("#theme-toggle");
  if (toggle) toggle.setAttribute("aria-label", `Theme: ${theme}. Change theme`);
}

function cycleTheme() {
  const current = preferredTheme();
  const next = current === "system" ? "light" : current === "light" ? "dark" : "system";
  localStorage.setItem(THEME_KEY, next);
  applyTheme(next);
}

function setConnection(online, detail = "") {
  const offline = !online || !navigator.onLine;
  offlineBanner.hidden = !offline;
  connectionStatus.textContent = offline ? "Offline" : (detail || "Connected");
  connectionStatus.dataset.state = offline ? "offline" : "online";
  footerStatus.textContent = offline ? "Offline shell available" : "Private by design";
}

async function checkBackend() {
  if (!navigator.onLine) { setConnection(false); return; }
  try {
    const health = await api.health();
    const database = health?.database === "connected" ? "Backend connected" : "Backend available · database offline";
    setConnection(true, database);
  } catch {
    setConnection(true, "Backend unavailable");
    connectionStatus.dataset.state = "offline";
    footerStatus.textContent = "Backend unavailable · shell still usable";
  }
}

function setBusy(button, busy) {
  if (!button) return;
  button.disabled = busy;
  button.setAttribute("aria-busy", String(busy));
  const label = button.querySelector("[data-label]");
  if (label) label.textContent = busy ? "Working…" : label.dataset.label;
}

function stateCard(title, copy, kind = "empty", action = "") {
  return `<div class="state-card state-card--${kind}" role="status">
    <div class="state-card__icon" aria-hidden="true">${kind === "error" ? "!" : kind === "loading" ? "…" : "○"}</div>
    <h3>${esc(title)}</h3><p>${esc(copy)}</p>${action}
  </div>`;
}

function authShell(content) {
  return `<section class="auth-shell">
    <div class="auth-intro"><p class="eyebrow"><span class="status-dot" aria-hidden="true"></span> Private by design</p>
      <h1>Your circle.<br><em>Your conversations.</em></h1>
      <p class="hero__copy">A calm, private place for the people you trust. Stay close without the noise.</p>
      <div class="hero__notes"><span>Open registration</span><span>No advertising</span><span>Built for your privacy</span></div>
    </div>${content}</section>`;
}

function authTabs() {
  return `<div class="auth-tabs" role="tablist" aria-label="Account access">
    <button class="tab ${state.mode === "login" ? "is-active" : ""}" data-action="auth-mode" data-mode="login" role="tab" aria-selected="${state.mode === "login"}">Sign in</button>
    <button class="tab ${state.mode === "register" ? "is-active" : ""}" data-action="auth-mode" data-mode="register" role="tab" aria-selected="${state.mode === "register"}">Create account</button>
  </div>`;
}

function renderAuth() {
  const isLogin = state.mode === "login";
  const isRegister = state.mode === "register";
  const isRecovery = state.mode === "recovery";
  let form = "";
  if (isRecovery) {
    form = `<div class="card auth-card"><p class="eyebrow">Account recovery</p><h2>Reset your password</h2>
      <p class="card__copy">Enter your account email. If recovery is available, we’ll send the next steps.</p>
      <form data-form="recovery" novalidate><div class="field"><label for="recovery-email">Email address</label><input id="recovery-email" name="email" type="email" autocomplete="email" required></div>
      <button class="button button--primary button--full" type="submit"><span data-label="Send recovery email">Send recovery email</span></button><p class="form-status" data-form-status role="status" aria-live="polite"></p></form>
      <div class="card__footer"><button class="text-button" data-action="auth-mode" data-mode="login" type="button">Back to sign in</button></div></div>`;
  } else if (isLogin) {
    form = `<div class="card auth-card">${authTabs()}<p class="eyebrow">Welcome back</p><h2>Sign in to COVARA</h2>
      <form data-form="login" novalidate><div class="field"><label for="login-email">Email address</label><input id="login-email" name="email" type="email" autocomplete="email" required></div>
      <div class="field"><label for="login-password">Password</label><input id="login-password" name="password" type="password" autocomplete="current-password" minlength="8" required></div>
      <button class="button button--primary button--full" type="submit"><span data-label="Sign in">Sign in</span></button><p class="form-status" data-form-status role="status" aria-live="polite"></p></form>
      <div class="card__footer"><button class="text-button" data-action="auth-mode" data-mode="recovery" type="button">Forgot password?</button></div></div>`;
  } else {
    form = `<div class="card auth-card">${authTabs()}<p class="eyebrow">Start here</p><h2>Create your account</h2>
      <form data-form="register" novalidate><div class="form-grid"><div class="field"><label for="first-name">First name</label><input id="first-name" name="firstName" autocomplete="given-name" required></div>
      <div class="field"><label for="last-name">Last name</label><input id="last-name" name="lastName" autocomplete="family-name" required></div></div>
      <div class="field"><label for="register-email">Email address</label><input id="register-email" name="email" type="email" autocomplete="email" required></div>
      <div class="field"><label for="phone-country">Country code</label><select id="phone-country" name="phoneCountryCode" required><option value="+254" selected>Kenya (+254)</option><option value="+1">United States/Canada (+1)</option><option value="+44">United Kingdom (+44)</option><option value="+61">Australia (+61)</option><option value="+91">India (+91)</option><option value="+234">Nigeria (+234)</option><option value="+27">South Africa (+27)</option></select></div>
      <div class="field"><label for="phone-number">Phone number</label><input id="phone-number" name="phoneNumber" type="tel" inputmode="tel" autocomplete="tel" required></div></div>
      <div class="field"><label for="register-password">Password</label><input id="register-password" name="password" type="password" autocomplete="new-password" minlength="12" required><small class="field__hint">Use at least 12 characters. Passphrases are welcome.</small></div>
      <div class="field"><label for="confirm-password">Confirm password</label><input id="confirm-password" name="confirmPassword" type="password" autocomplete="new-password" minlength="8" required></div>
      <button class="button button--primary button--full" type="submit"><span data-label="Create account">Create account</span></button><p class="form-status" data-form-status role="status" aria-live="polite"></p></form></div>`;
  }
  return authShell(`${state.error ? `<div class="notice notice--error" role="alert">${esc(state.error)}</div>` : ""}${form}`);
}

function navItem(view, icon, label, count = 0) {
  return `<button class="nav-item ${state.view === view ? "is-active" : ""}" data-action="navigate" data-view="${view}" type="button"><span class="nav-item__icon" aria-hidden="true">${icon}</span><span>${label}</span>${count ? `<b class="nav-count">${count}</b>` : ""}</button>`;
}

function workspace(content) {
  const requestCount = state.requests.length;
  return `<section class="workspace">
    <aside class="sidebar" aria-label="Main navigation"><div class="sidebar__welcome"><span class="avatar avatar--large">${esc(initials(state.user))}</span><div><strong>${esc(nameOf(state.user))}</strong><small>${esc(state.user?.email || "")}</small></div></div>
      <nav class="sidebar__nav">${navItem("dashboard", "⌂", "Overview")}${navItem("conversations", "☷", "Conversations")}${navItem("contacts", "♧", "Contacts")}${navItem("requests", "↗", "Requests", requestCount)}${navItem("groups", "◌", "Groups")}</nav>
      <div class="sidebar__bottom">${navItem("settings", "⚙", "Settings")}<button class="nav-item" data-action="logout" type="button"><span class="nav-item__icon" aria-hidden="true">↪</span><span>Sign out</span></button></div>
    </aside><div class="main-column">${content}</div>
    <nav class="mobile-nav" aria-label="Mobile navigation">${navItem("dashboard", "⌂", "Home")}${navItem("conversations", "☷", "Chats")}${navItem("contacts", "♧", "People")}${navItem("settings", "⚙", "Settings")}</nav>
  </section>`;
}

function pageHeader(kicker, title, copy = "", action = "") {
  return `<div class="page-header"><div><p class="eyebrow">${esc(kicker)}</p><h1>${esc(title)}</h1>${copy ? `<p class="page-header__copy">${esc(copy)}</p>` : ""}</div>${action}</div>`;
}

function conversationName(conversation) {
  return conversation?.title || conversation?.name || conversation?.participant?.name || conversation?.otherUser?.name || conversation?.otherParticipant?.name || "Conversation";
}

function conversationList() {
  if (state.loading) return stateCard("Loading conversations", "Fetching your conversations…", "loading");
  if (state.viewError) return stateCard("Couldn’t load conversations", state.viewError, "error", `<button class="button button--quiet" data-action="reload-view" type="button">Try again</button>`);
  if (!state.conversations.length) return stateCard("No conversations yet", "When you start a conversation, it will appear here.", "empty", `<button class="button button--primary" data-action="navigate" data-view="contacts" type="button">Find a contact</button>`);
  return `<div class="conversation-list">${state.conversations.map((item) => {
    const id = idOf(item); const latest = item.lastMessage || item.latestMessage || {};
    return `<button class="conversation-row ${state.selectedConversation === id ? "is-selected" : ""}" data-action="open-conversation" data-id="${esc(id)}" type="button"><span class="avatar">${esc(initials({ name: conversationName(item) }))}</span><span class="conversation-row__body"><strong>${esc(conversationName(item))}</strong><small>${esc(latest.text || latest.ciphertext || item.preview || "No messages yet")}</small></span><span class="conversation-row__meta">${esc(dateLabel(latest.createdAt || item.updatedAt))}</span></button>`;
  }).join("")}</div>${state.nextCursor ? `<button class="button button--quiet button--full load-more" data-action="load-more" type="button">Load more</button>` : ""}`;
}

function renderDashboard() {
  const unread = state.notifications.filter((n) => !n.read && !n.isRead).length;
  return workspace(`<div class="view"><div class="mobile-topbar"><span class="avatar">${esc(initials(state.user))}</span><strong>COVARA</strong><button class="icon-button" data-action="navigate" data-view="settings" aria-label="Settings">⚙</button></div>
    ${pageHeader("Your space", `Good to see you, ${nameOf(state.user).split(" ")[0] || "there"}.`, "A quiet place for the conversations that matter.")}
    ${state.notice ? `<div class="notice notice--success" role="status">${esc(state.notice)}</div>` : ""}
    <div class="dashboard-grid"><section class="card stat-card"><span class="stat-card__icon">☷</span><strong>${state.conversations.length}</strong><span>Conversations</span><button class="text-button" data-action="navigate" data-view="conversations">View all</button></section>
      <section class="card stat-card"><span class="stat-card__icon">♧</span><strong>${state.contacts.length}</strong><span>Contacts</span><button class="text-button" data-action="navigate" data-view="contacts">View contacts</button></section>
      <section class="card stat-card"><span class="stat-card__icon">◔</span><strong>${unread}</strong><span>Notifications</span><button class="text-button" data-action="load-notifications">Refresh</button></section></div>
    <section class="card dashboard-panel"><div class="section-heading"><div><p class="eyebrow">Recent activity</p><h2>Conversations</h2></div><button class="text-button" data-action="navigate" data-view="conversations">See all</button></div>${conversationList()}</section>
  </div>`);
}

function renderConversations() {
  if (state.selectedConversation) return renderConversationView();
  return workspace(`<div class="view">${pageHeader("Messages", "Conversations", "Your private conversations in one place.", `<button class="button button--primary" data-action="navigate" data-view="contacts" type="button">New conversation</button>`)}<section class="card list-panel">${conversationList()}</section></div>`);
}

function renderConversationView() {
  const item = state.conversations.find((entry) => idOf(entry) === state.selectedConversation) || { id: state.selectedConversation };
  const messages = state.messageLoading ? stateCard("Loading messages", "Fetching this conversation…", "loading") : state.messages.length ? state.messages.map((message) => {
    const mine = message.senderId === idOf(state.user) || message.authorId === idOf(state.user) || message.isMine;
    return `<div class="message ${mine ? "message--mine" : ""}"><div class="message__bubble">${esc(message.text || message.body || message.ciphertext || "Encrypted message")}</div><time>${esc(dateLabel(message.createdAt || message.sentAt))}</time></div>`;
  }).join("") : state.viewError ? stateCard("Couldn’t load messages", state.viewError, "error", `<button class="button button--quiet" data-action="reload-messages" type="button">Try again</button>`) : stateCard("No messages yet", "Start the conversation when you’re ready.", "empty");
  return workspace(`<div class="view conversation-view"><div class="conversation-header"><button class="icon-button" data-action="close-conversation" type="button" aria-label="Back to conversations">←</button><span class="avatar">${esc(initials({ name: conversationName(item) }))}</span><div><h1>${esc(conversationName(item))}</h1><small>Private conversation</small></div></div><section class="message-panel"><div class="message-list" aria-live="polite">${messages}</div><form class="message-composer" data-form="message"><label class="sr-only" for="message-text">Write a message</label><textarea id="message-text" name="message" rows="1" placeholder="Write a message…" required></textarea><button class="button button--primary" type="submit" aria-label="Send message">↑</button><p class="form-status" data-form-status role="status"></p></form></section></div>`);
}

function renderContacts() {
  const list = state.loading ? stateCard("Loading contacts", "Fetching your contacts…", "loading") : state.viewError ? stateCard("Couldn’t load contacts", state.viewError, "error", `<button class="button button--quiet" data-action="reload-view" type="button">Try again</button>`) : !state.contacts.length ? stateCard("Your contact list is empty", "Add someone using their email address to start a conversation.", "empty") : `<div class="contact-list">${state.contacts.map((item) => `<div class="contact-row"><span class="avatar">${esc(initials(item))}</span><div><strong>${esc(nameOf(item))}</strong><small>${esc(item.email || item.phoneNumber || "Contact")}</small></div><button class="button button--quiet" data-action="start-conversation" data-id="${esc(idOf(item))}" type="button">Message</button></div>`).join("")}</div>`;
  return workspace(`<div class="view">${pageHeader("People", "Contacts", "People you can reach on COVARA.", `<button class="button button--primary" data-action="show-add-contact" type="button">Add contact</button>`)}<section class="card list-panel">${list}</section></div>`);
}

function renderRequests() {
  const list = state.loading ? stateCard("Loading requests", "Fetching contact requests…", "loading") : state.viewError ? stateCard("Couldn’t load requests", state.viewError, "error", `<button class="button button--quiet" data-action="reload-view" type="button">Try again</button>`) : !state.requests.length ? stateCard("No pending requests", "New contact requests will appear here.", "empty") : `<div class="request-list">${state.requests.map((item) => `<div class="contact-row"><span class="avatar">${esc(initials(item.from || item.requester || item))}</span><div><strong>${esc(nameOf(item.from || item.requester || item))}</strong><small>${esc((item.from || item.requester || item).email || "Wants to connect")}</small></div><div class="row-actions"><button class="button button--primary" data-action="accept-request" data-id="${esc(idOf(item))}" type="button">Accept</button><button class="button button--quiet" data-action="decline-request" data-id="${esc(idOf(item))}" type="button">Decline</button></div></div>`).join("")}</div>`;
  return workspace(`<div class="view">${pageHeader("People", "Requests", "Manage incoming contact requests.")}<section class="card list-panel">${list}</section></div>`);
}

function renderGroups() {
  return workspace(`<div class="view">${pageHeader("Together", "Groups", "Keep shared conversations organized.")}<section class="card list-panel">${stateCard("Groups are not available yet", "Group conversations are not connected to this account yet. Your existing conversations remain available.", "empty")}</section></div>`);
}

function settingsNav() {
  return `<div class="settings-nav" role="tablist" aria-label="Settings sections">${["settings", "privacy", "devices", "security"].map((item) => `<button class="tab ${state.view === item ? "is-active" : ""}" data-action="navigate" data-view="${item}" type="button">${item[0].toUpperCase() + item.slice(1)}</button>`).join("")}</div>`;
}

function renderSettings() {
  let panel;
  if (state.view === "privacy") panel = `<section class="card settings-panel"><p class="eyebrow">Control your data</p><h2>Privacy</h2><p class="card__copy">Choose how your account handles visibility and receipts.</p><form data-form="privacy">${toggleField("readReceipts", "Read receipts", "Allow contacts to see when you read a message.")}${toggleField("onlineStatus", "Online status", "Show when you are active.")}${toggleField("profileVisibility", "Discoverable profile", "Allow people to find you by your account details.", state.privacy.profileVisibility !== false)}<button class="button button--primary" type="submit">Save privacy settings</button><p class="form-status" data-form-status role="status"></p></form></section>`;
  else if (state.view === "devices") panel = `<section class="card settings-panel"><p class="eyebrow">Account security</p><h2>Devices</h2><p class="card__copy">Review devices with an active COVARA session.</p>${state.loading ? stateCard("Loading devices", "Fetching active devices…", "loading") : state.viewError ? stateCard("Couldn’t load devices", state.viewError, "error", `<button class="button button--quiet" data-action="reload-view" type="button">Try again</button>`) : !state.devices.length ? stateCard("No devices to show", "Device information is unavailable right now.", "empty") : `<div class="device-list">${state.devices.map((device) => `<div class="device-row"><span class="device-icon">▣</span><div><strong>${esc(device.name || device.deviceName || "Unnamed device")}</strong><small>${esc(device.lastActiveAt ? `Last active ${dateLabel(device.lastActiveAt)}` : device.current ? "Current device" : "Device")}</small></div>${device.current ? `<span class="badge">This device</span>` : `<button class="button button--quiet" data-action="remove-device" data-id="${esc(idOf(device))}" type="button">Remove</button>`}</div>`).join("")}`}</section>`;
  else if (state.view === "security") panel = `<section class="card settings-panel"><p class="eyebrow">Stay protected</p><h2>Security</h2><p class="card__copy">COVARA will never pretend an account action succeeded without a server response.</p><div class="security-note"><strong>Session controls</strong><span>Use Devices to review active sessions, or sign out of this device from the header.</span></div><div class="security-note"><strong>Recovery</strong><span>Update your recovery details through your account email.</span></div></section>`;
  else panel = `<section class="card settings-panel"><p class="eyebrow">Your account</p><h2>Settings</h2><p class="card__copy">Update your profile information.</p><form data-form="profile"><div class="form-grid"><div class="field"><label for="settings-first">First name</label><input id="settings-first" name="firstName" value="${esc(state.user?.firstName)}" autocomplete="given-name" required></div><div class="field"><label for="settings-last">Last name</label><input id="settings-last" name="lastName" value="${esc(state.user?.lastName)}" autocomplete="family-name" required></div></div><div class="field"><label for="settings-email">Email address</label><input id="settings-email" name="email" value="${esc(state.user?.email)}" type="email" autocomplete="email" required></div><div class="field"><label for="settings-phone">Phone number</label><input id="settings-phone" name="phoneNumber" value="${esc(state.user?.phoneNumber)}" type="tel" autocomplete="tel"></div><button class="button button--primary" type="submit">Save changes</button><p class="form-status" data-form-status role="status"></p></form></section>`;
  return workspace(`<div class="view">${pageHeader("Account", "Settings", "Manage your account and privacy.")}${settingsNav()}${panel}</div>`);
}

function toggleField(name, label, copy, fallback = false) {
  const value = state.privacy[name] ?? state.settings[name] ?? fallback;
  return `<label class="toggle-row"><span><strong>${esc(label)}</strong><small>${esc(copy)}</small></span><input type="checkbox" name="${name}" ${value ? "checked" : ""}><span class="switch" aria-hidden="true"></span></label>`;
}

function render() {
  headerLogout.hidden = !state.user;
  appRoot.innerHTML = state.user
    ? ({ dashboard: renderDashboard, conversations: renderConversations, contacts: renderContacts, requests: renderRequests, groups: renderGroups, settings: renderSettings, privacy: renderSettings, devices: renderSettings, security: renderSettings }[state.view] || renderDashboard)()
    : renderAuth();
  applyTheme(preferredTheme());
}

function formData(form) { return Object.fromEntries(new FormData(form).entries()); }
function formStatus(form, message, kind = "error") { const target = form.querySelector("[data-form-status]"); if (target) { target.textContent = message; target.dataset.state = kind; } }

async function submitAuth(form) {
  const type = form.dataset.form; const data = formData(form); const button = form.querySelector("button[type=submit]");
  if (!form.checkValidity()) { form.reportValidity(); return; }
  if (type === "register" && data.password !== data.confirmPassword) { formStatus(form, "Passwords do not match."); return; }
  setBusy(button, true);
  try {
    const response = type === "login" ? await api.login(data) : type === "register" ? await api.register(data) : await api.recovery(data);
    if (type === "recovery") { formStatus(form, "If an account matches, recovery instructions will be sent.", "success"); form.reset(); return; }
    if (type === "register" && !response?.user && !response?.session) {
      formStatus(form, "Your registration request was accepted. Sign in to continue.", "success"); state.mode = "login"; render(); return;
    }
    await loadSession();
  } catch (error) { formStatus(form, error.message, "error"); }
  finally { setBusy(button, false); }
}

async function loadSession() {
  try {
    const response = await api.me();
    state.user = response?.user || response;
    state.settings = response?.settings || {};
    state.mode = "login"; state.view = "dashboard"; state.error = ""; render();
    await loadDashboardData();
  } catch (error) {
    if (error.status === 401 || error.status === 403) { state.user = null; render(); }
    else { state.user = null; state.error = error.message; render(); }
  }
}

async function loadDashboardData() {
  try {
    const [conversations, contacts, requests] = await Promise.all([api.conversations(), api.contacts(), api.requests()]);
    state.conversations = listFrom(conversations, "conversations"); state.nextCursor = conversations?.nextCursor || null;
    state.contacts = listFrom(contacts, "contacts"); state.requests = listFrom(requests, "requests"); state.viewError = "";
    render();
  } catch (error) { state.viewError = error.message; render(); }
}

async function loadViewData(view = state.view) {
  state.loading = true; state.viewError = ""; render();
  try {
    if (view === "conversations") { const result = await api.conversations(); state.conversations = listFrom(result, "conversations"); state.nextCursor = result?.nextCursor || null; }
    if (view === "contacts") state.contacts = listFrom(await api.contacts(), "contacts");
    if (view === "requests") state.requests = listFrom(await api.requests(), "requests");
    if (view === "devices") state.devices = listFrom(await api.devices(), "devices");
    if (view === "settings") {
      const result = await api.user();
      state.user = result?.user || result || state.user;
    }
    if (view === "privacy") {
      const result = await api.privacy();
      state.privacy = result?.settings || result || {};
    }
  } catch (error) { state.viewError = error.message; }
  finally { state.loading = false; render(); }
}

async function openConversation(id) {
  state.selectedConversation = id; state.messages = []; state.messageLoading = true; state.viewError = ""; render();
  try { const result = await api.messages(id); state.messages = listFrom(result, "messages"); }
  catch (error) { state.viewError = error.message; }
  finally { state.messageLoading = false; render(); }
}

function encodeMessage(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = ""; bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}

async function sendMessage(form) {
  const data = formData(form); if (!data.message?.trim() || !state.selectedConversation) return;
  const button = form.querySelector("button[type=submit]"); setBusy(button, true);
  try {
    await api.sendMessage(state.selectedConversation, { ciphertext: encodeMessage(data.message.trim()), nonce: "", protocolMetadata: { version: 1, encoding: "base64" } });
    form.reset(); await openConversation(state.selectedConversation);
  } catch (error) { formStatus(form, error.message, "error"); }
  finally { setBusy(button, false); }
}

async function logout() {
  try { await api.logout(); } catch { /* A failed logout is not a local success. Clear the local view regardless. */ }
  state.user = null; state.selectedConversation = null; state.view = "dashboard"; state.mode = "login"; render();
}

async function submitAppForm(form) {
  const type = form.dataset.form; const data = formData(form); const button = form.querySelector("button[type=submit]");
  if (!form.checkValidity()) { form.reportValidity(); return; }
  setBusy(button, true);
  try {
    if (type === "message") return await sendMessage(form);
    if (type === "profile") {
      const updated = await api.updateUser(data);
      const nextUser = updated?.user || updated || await api.user();
      state.user = { ...state.user, ...(nextUser?.user || nextUser) };
      formStatus(form, "Profile saved.", "success");
    }
    if (type === "privacy") {
      const body = Object.fromEntries(["readReceipts", "onlineStatus", "profileVisibility"].map((key) => [key, form.querySelector(`[name="${key}"]`)?.checked === true]));
      state.privacy = (await api.updatePrivacy(body))?.settings || body;
      formStatus(form, "Privacy settings saved.", "success");
    }
  } catch (error) { formStatus(form, error.message, "error"); }
  finally { setBusy(button, false); }
}

document.addEventListener("click", async (event) => {
  const target = event.target.closest("[data-action]"); if (!target) return;
  const action = target.dataset.action;
  if (action === "auth-mode") { state.mode = target.dataset.mode; state.error = ""; render(); return; }
  if (action === "navigate") { state.view = target.dataset.view; state.selectedConversation = null; state.notice = ""; render(); if (["conversations", "contacts", "requests", "devices", "privacy"].includes(state.view)) loadViewData(state.view); return; }
  if (action === "home") { event.preventDefault(); state.view = "dashboard"; state.selectedConversation = null; render(); return; }
  if (action === "logout") { await logout(); return; }
  if (action === "open-conversation") { await openConversation(target.dataset.id); return; }
  if (action === "close-conversation") { state.selectedConversation = null; state.view = "conversations"; render(); return; }
  if (action === "reload-view") { await loadViewData(); return; }
  if (action === "reload-messages") { await openConversation(state.selectedConversation); return; }
  if (action === "load-more") { const result = await api.conversations(state.nextCursor); state.conversations.push(...listFrom(result, "conversations")); state.nextCursor = result?.nextCursor || null; render(); return; }
  if (action === "load-notifications") { try { state.notifications = listFrom(await api.notifications(), "notifications"); state.notice = "Notifications refreshed."; render(); } catch (error) { state.notice = error.message; render(); } return; }
  if (action === "accept-request" || action === "decline-request") { try { await (action === "accept-request" ? api.acceptRequest : api.declineRequest)(target.dataset.id); state.requests = state.requests.filter((item) => idOf(item) !== target.dataset.id); render(); } catch (error) { state.viewError = error.message; render(); } return; }
  if (action === "remove-device") { try { await api.removeDevice(target.dataset.id); state.devices = state.devices.filter((item) => idOf(item) !== target.dataset.id); render(); } catch (error) { state.viewError = error.message; render(); } return; }
  if (action === "start-conversation") { showNewConversationDialog(); return; }
  if (action === "show-add-contact") { showAddContactDialog(); }
});

document.addEventListener("submit", (event) => { event.preventDefault(); const form = event.target; if (form.dataset.form === "login" || form.dataset.form === "register" || form.dataset.form === "recovery") submitAuth(form); else submitAppForm(form); });
document.querySelector("#theme-toggle").addEventListener("click", cycleTheme);
window.addEventListener("online", () => checkBackend());
window.addEventListener("offline", () => setConnection(false));

function showAddContactDialog() {
  const dialog = document.createElement("dialog"); dialog.className = "modal"; dialog.innerHTML = `<div class="modal__content"><button class="icon-button modal__close" type="button" aria-label="Close">×</button><p class="eyebrow">People</p><h2>Add a contact</h2><form data-form="add-contact"><div class="field"><label for="contact-email">Email address</label><input id="contact-email" name="email" type="email" required autocomplete="email"></div><button class="button button--primary button--full" type="submit">Send request</button><p class="form-status" data-form-status role="status"></p></form></div>`;
  document.body.append(dialog); if (dialog.showModal) dialog.showModal(); else dialog.setAttribute("open", "");
  dialog.addEventListener("click", (event) => { if (event.target === dialog || event.target.closest(".modal__close")) { dialog.close?.(); dialog.remove(); } });
  dialog.addEventListener("submit", async (event) => { event.preventDefault(); const form = event.target; try { await api.addContact(formData(form)); formStatus(form, "Contact request sent.", "success"); setTimeout(() => { dialog.close?.(); dialog.remove(); }, 800); } catch (error) { formStatus(form, error.message); } });
}

function showNewConversationDialog() {
  const dialog = document.createElement("dialog");
  dialog.className = "modal";
  dialog.innerHTML = `<div class="modal__content"><button class="icon-button modal__close" type="button" aria-label="Close">×</button><p class="eyebrow">Messages</p><h2>Start a conversation</h2><form data-form="new-conversation"><div class="field"><label for="conversation-email">Contact email</label><input id="conversation-email" name="email" type="email" required autocomplete="email"></div><button class="button button--primary button--full" type="submit">Open conversation</button><p class="form-status" data-form-status role="status"></p></form></div>`;
  document.body.append(dialog);
  if (dialog.showModal) dialog.showModal(); else dialog.setAttribute("open", "");
  dialog.addEventListener("click", (event) => { if (event.target === dialog || event.target.closest(".modal__close")) { dialog.close?.(); dialog.remove(); } });
  dialog.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.target;
    try {
      const contacts = listFrom(await api.contacts(), "contacts");
      const email = new FormData(form).get("email")?.toString().trim().toLowerCase();
      const contact = contacts.find((item) => (item.contactId?.email || item.email || "").toLowerCase() === email);
      if (!contact) throw new Error("Add this person as a contact first, then start a conversation.");
      const participantId = idOf(contact.contactId || contact);
      const result = await api.createConversation({ type: "direct", participantId });
      dialog.close?.(); dialog.remove();
      await openConversation(result?.conversation?.id || result?.conversation?._id);
    } catch (error) { formStatus(form, error.message); }
  });
}

document.querySelector("#current-year").textContent = new Date().getFullYear();
applyTheme(); setConnection(navigator.onLine); checkBackend();
if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("./service-worker.js").catch(() => {}));
loadSession();