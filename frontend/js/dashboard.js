import { api } from "./api.js";
import { boot, dateLabel, esc, idOf, listFrom, nameOf, pageLayout, pageUrl, reportFatal, stateCard } from "./page-shell.js";

const content = document.querySelector("#page-content");

function conversationRows(conversations) {
  if (!conversations.length) return stateCard("No conversations yet", "Add a contact to start a private conversation.", "empty", `<a class="button button--primary" href="${pageUrl("contacts")}">Find a contact</a>`);
  return `<div class="conversation-list">${conversations.slice(0, 5).map((item) => `<a class="conversation-row" href="${pageUrl("conversation")}?id=${encodeURIComponent(idOf(item))}"><span class="avatar">${esc((nameOf(item)[0] || "C").toUpperCase())}</span><span class="conversation-row__body"><strong>${esc(item.title || nameOf(item))}</strong><small>${esc(item.lastMessagePreview || "No messages yet")}</small></span><span class="conversation-row__meta">${esc(dateLabel(item.lastMessageAt))}</span></a>`).join("")}</div>`;
}

async function main() {
  const session = await boot({ page: "dashboard" });
  if (!session) return;
  content.innerHTML = stateCard("Loading dashboard", "Fetching your circle…", "loading");
  try {
    const [conversationResult, contactsResult, notificationResult] = await Promise.all([api.conversations(), api.contacts(), api.notifications()]);
    const conversations = listFrom(conversationResult, "conversations");
    const contacts = listFrom(contactsResult, "contacts");
    const notifications = listFrom(notificationResult, "notifications");
    content.innerHTML = pageLayout({
      kicker: "Overview",
      title: `Welcome, ${nameOf(session.user).split(" ")[0]}.`,
      copy: "Your circle, conversations, and privacy controls in one place.",
      action: `<a class="button button--primary" href="${pageUrl("conversations")}">View conversations</a>`,
      content: `<div class="dashboard-grid"><div class="card stat-card"><span class="stat-card__icon">☷</span><strong>${conversations.length}</strong><span>Conversations</span><a class="text-button" href="${pageUrl("conversations")}">Open inbox</a></div><div class="card stat-card"><span class="stat-card__icon">♧</span><strong>${contacts.length}</strong><span>Contacts</span><a class="text-button" href="${pageUrl("contacts")}">Manage contacts</a></div><div class="card stat-card"><span class="stat-card__icon">✦</span><strong>${notifications.filter((item) => !item.readAt).length}</strong><span>Unread notifications</span><a class="text-button" href="${pageUrl("notifications")}">Review updates</a></div></div><section class="card dashboard-panel"><div class="section-heading"><div><p class="eyebrow">Recent conversations</p><h2>Stay close</h2></div><a class="text-button" href="${pageUrl("conversations")}">See all</a></div>${conversationRows(conversations)}</section>`
    });
  } catch (error) {
    content.innerHTML = pageLayout({ kicker: "Overview", title: "Dashboard unavailable", content: stateCard("Could not load your dashboard", error.message, "error", `<button class="button button--quiet" data-retry>Try again</button>`) });
    content.querySelector("[data-retry]")?.addEventListener("click", main);
  }
}

main().catch((error) => reportFatal(error, "dashboard"));