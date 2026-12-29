import { api } from "./api.js";
import { boot, dateLabel, decodeMessage, encodeMessage, esc, pageLayout, pageUrl, randomNonce, reportFatal, stateCard, formData, setFormStatus } from "./page-shell.js";

const content = document.querySelector("#page-content");
const query = new URLSearchParams(location.search);
let conversationId = query.get("id");
const contactId = query.get("contact");

function renderMessages(messages, userId) {
  if (!messages.length) return stateCard("No messages yet", "Send the first encrypted message in this conversation.");
  return messages.map((message) => `<article class="message ${message.senderId === userId ? "message--mine" : ""}"><div class="message__bubble">${esc(message.deletedAt ? "Message deleted" : decodeMessage(message.ciphertext))}</div><time datetime="${esc(message.createdAt)}">${esc(dateLabel(message.createdAt))}</time></article>`).join("");
}

async function main() {
  const session = await boot({ page: "conversation" });
  if (!session) return;
  if (!conversationId && contactId) {
    try {
      const result = await api.createConversation({ type: "direct", participantId: contactId });
      conversationId = result?.conversation?.id || result?.conversation?._id;
    } catch (error) {
      content.innerHTML = stateCard("Conversation unavailable", error.message, "error", `<a class="button button--quiet" href="${pageUrl("contacts")}">Back to contacts</a>`);
      return;
    }
  }
  if (!conversationId) { location.replace(pageUrl("conversations")); return; }
  content.innerHTML = stateCard("Loading conversation", "Fetching encrypted messages…", "loading");
  try {
    const result = await api.messages(conversationId);
    content.innerHTML = pageLayout({ kicker: "Private conversation", title: "Conversation", action: `<a class="button button--quiet" href="${pageUrl("conversations")}">Back to conversations</a>`, content: `<section class="message-panel"><div class="message-list" aria-live="polite" data-message-list>${renderMessages(result.messages || [], session.user.id)}</div><form class="message-composer" data-message-form><label class="sr-only" for="message-text">Write a message</label><textarea id="message-text" name="message" rows="1" placeholder="Write a message…" required></textarea><button class="button button--primary" type="submit" aria-label="Send message">↑</button><p class="form-status" data-form-status role="status"></p></form></section>` });
    content.querySelector("[data-message-form]").addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = formData(form);
      if (!data.message?.trim()) return;
      try {
        await api.sendMessage(conversationId, { ciphertext: encodeMessage(data.message.trim()), nonce: randomNonce(), protocolMetadata: { version: 1, encoding: "base64", client: "covara-web" } });
        form.reset();
        const updated = await api.messages(conversationId);
        content.querySelector("[data-message-list]").innerHTML = renderMessages(updated.messages || [], session.user.id);
      } catch (error) { setFormStatus(form, error.message); }
    });
  } catch (error) { content.innerHTML = pageLayout({ kicker: "Private conversation", title: "Conversation unavailable", content: stateCard("Could not load messages", error.message, "error") }); }
}

main().catch((error) => reportFatal(error, "conversation"));