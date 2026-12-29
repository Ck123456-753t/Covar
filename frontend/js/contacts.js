import { api } from "./api.js";
import { boot, esc, idOf, listFrom, nameOf, pageLayout, reportFatal, setFormStatus, stateCard } from "./page-shell.js";

const content = document.querySelector("#page-content");

function contactRows(contacts) {
  if (!contacts.length) return stateCard("No contacts yet", "Send a contact request to connect with someone you trust.", "empty");
  return `<div class="contact-list">${contacts.map((item) => { const contact = item.contactId || item; return `<div class="contact-row"><span class="avatar">${esc((nameOf(contact)[0] || "C").toUpperCase())}</span><div><strong>${esc(nameOf(contact))}</strong><small>${esc(contact.email || contact.phone || "COVARA contact")}</small></div><div class="row-actions"><a class="button button--quiet" href="./conversation.html?contact=${encodeURIComponent(idOf(contact))}">Message</a><button class="button button--quiet" data-block-contact="${esc(idOf(item))}" type="button">${item.blocked ? "Unblock" : "Block"}</button></div></div>`; }).join("")}</div>`;
}

async function main() {
  await boot({ page: "contacts" });
  content.innerHTML = pageLayout({ kicker: "People", title: "Contacts", copy: "Manage the people in your circle.", action: `<a class="button button--primary" href="./requests.html#add">Add contact</a>`, content: stateCard("Loading contacts", "Fetching your contacts…", "loading") });
  try {
    const result = await api.contacts();
    content.innerHTML = pageLayout({ kicker: "People", title: "Contacts", copy: "Manage the people in your circle.", action: `<a class="button button--primary" href="./requests.html#add">Add contact</a>`, content: `<section class="card list-panel"><div data-contact-list>${contactRows(listFrom(result, "contacts"))}</div></section>` });
    content.querySelectorAll("[data-block-contact]").forEach((button) => button.addEventListener("click", async () => {
      try { if (button.textContent === "Block") await api.blockContact(button.dataset.blockContact); else await api.unblockContact(button.dataset.blockContact); button.textContent = button.textContent === "Block" ? "Unblock" : "Block"; }
      catch (error) { button.title = error.message; }
    }));
  } catch (error) { content.innerHTML = pageLayout({ kicker: "People", title: "Contacts unavailable", content: stateCard("Could not load contacts", error.message, "error") }); }
}

main().catch((error) => reportFatal(error, "contacts"));