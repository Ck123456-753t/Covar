import { api } from "./api.js";
import { boot, esc, idOf, listFrom, nameOf, pageLayout, reportFatal, setFormStatus, stateCard } from "./page-shell.js";

const content = document.querySelector("#page-content");
function requestRows(items, received) {
  if (!items.length) return stateCard(received ? "No incoming requests" : "No pending requests", received ? "New contact requests will appear here." : "Requests you send will appear here.");
  return `<div class="request-list">${items.map((item) => { const person = item.senderId || item.recipientId || {}; return `<div class="contact-row"><span class="avatar">${esc((nameOf(person)[0] || "C").toUpperCase())}</span><div><strong>${esc(nameOf(person))}</strong><small>${esc(person.email || "Pending contact request")}</small></div>${received ? `<div class="row-actions"><button class="button button--primary" data-request-action="accept" data-id="${esc(idOf(item))}" type="button">Accept</button><button class="button button--quiet" data-request-action="decline" data-id="${esc(idOf(item))}" type="button">Decline</button></div>` : "<span class=\"badge\">Pending</span>"}</div>`; }).join("")}</div>`;
}

async function main() {
  await boot({ page: "requests" });
  content.innerHTML = pageLayout({ kicker: "People", title: "Contact requests", copy: "Choose who joins your circle.", content: `<section id="add" class="card settings-panel"><p class="eyebrow">Connect</p><h2>Send a request</h2><form id="add-contact-form"><div class="field"><label for="contact-email">Email address</label><input id="contact-email" name="email" type="email" required></div><button class="button button--primary" type="submit">Send request</button><p class="form-status" data-form-status role="status"></p></form></section><div data-requests>${stateCard("Loading requests", "Fetching requests…", "loading")}</div>` });
  const form = content.querySelector("#add-contact-form");
  form.addEventListener("submit", async (event) => { event.preventDefault(); if (!form.checkValidity()) return form.reportValidity(); try { await api.addContact(Object.fromEntries(new FormData(form).entries())); form.reset(); setFormStatus(form, "Request sent.", "success"); } catch (error) { setFormStatus(form, error.message); } });
  try {
    const result = await api.requests();
    content.querySelector("[data-requests]").innerHTML = `<section class="card list-panel"><p class="eyebrow">Received</p>${requestRows(result?.received || listFrom(result, "requests"), true)}</section><section class="card list-panel"><p class="eyebrow">Sent</p>${requestRows(result?.sent || [], false)}</section>`;
    content.querySelectorAll("[data-request-action]").forEach((button) => button.addEventListener("click", async () => { try { await (button.dataset.requestAction === "accept" ? api.acceptRequest : api.declineRequest)(button.dataset.id); button.closest(".contact-row")?.remove(); } catch (error) { button.title = error.message; } }));
  } catch (error) { content.querySelector("[data-requests]").innerHTML = stateCard("Requests unavailable", error.message, "error"); }
}

main().catch((error) => reportFatal(error, "requests"));