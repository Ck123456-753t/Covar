import { api } from "./api.js";
import { boot, dateLabel, esc, idOf, listFrom, pageLayout, pageUrl, reportFatal, stateCard } from "./page-shell.js";

const content = document.querySelector("#page-content");
const searchForm = (action = "") => `<form class="search-form" data-search-form action="${action}"><label class="sr-only" for="conversation-search">Search conversations</label><input id="conversation-search" name="q" type="search" placeholder="Search conversations" autocomplete="off"><button class="button button--quiet" type="submit">Search</button></form>`;

function rows(conversations) {
  if (!conversations.length) return stateCard("No conversations yet", "When you start a conversation, it will appear here.", "empty", `<a class="button button--primary" href="${pageUrl("contacts")}">Find a contact</a>`);
  return `<div class="conversation-list">${conversations.map((item) => `<a class="conversation-row" href="${pageUrl("conversation")}?id=${encodeURIComponent(idOf(item))}"><span class="avatar">C</span><span class="conversation-row__body"><strong>${esc(item.title || "Conversation")}</strong><small>${esc(item.lastMessagePreview || "No messages yet")}</small></span><span class="conversation-row__meta">${esc(dateLabel(item.lastMessageAt))}</span></a>`).join("")}</div>`;
}

async function main() {
  await boot({ page: "conversations" });
  content.innerHTML = stateCard("Loading conversations", "Fetching your conversations…", "loading");
  try {
    const result = await api.conversations();
    content.innerHTML = pageLayout({ kicker: "Messages", title: "Conversations", copy: "Private one-to-one and group conversations.", action: `<a class="button button--primary" href="${pageUrl("contacts")}">New conversation</a>`, content: `<section class="card list-panel">${searchForm()}<div data-conversation-results>${rows(listFrom(result, "conversations"))}</div></section>` });
    content.querySelector("[data-search-form]").addEventListener("submit", async (event) => {
      event.preventDefault();
      const query = new FormData(event.currentTarget).get("q");
      if (!query) return;
      const output = content.querySelector("[data-conversation-results]");
      output.innerHTML = stateCard("Searching", "Looking across your conversations…", "loading");
      try { const searched = await api.searchConversations(query); output.innerHTML = rows(listFrom(searched, "conversations")); }
      catch (error) { output.innerHTML = stateCard("Search unavailable", error.message, "error"); }
    });
  } catch (error) { content.innerHTML = pageLayout({ kicker: "Messages", title: "Conversations unavailable", content: stateCard("Could not load conversations", error.message, "error") }); }
}

main().catch((error) => reportFatal(error, "conversations"));