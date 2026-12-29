import { api } from "./api.js";
import { boot, esc, idOf, listFrom, nameOf, pageLayout, reportFatal, stateCard } from "./page-shell.js";
const content = document.querySelector("#page-content");
const groupId = new URLSearchParams(location.search).get("id");
async function main() {
  await boot({ page: "group-info" });
  if (!groupId) { location.replace("./groups.html"); return; }
  content.innerHTML = stateCard("Loading group", "Fetching group information…", "loading");
  try { const result = await api.group(groupId); const group = result.group || {}; const members = listFrom(result, "members"); content.innerHTML = pageLayout({ kicker: "Group information", title: group.name || "Group", copy: "Manage members and group access.", action: `<a class="button button--quiet" href="./groups.html">Back to groups</a>`, content: `<section class="card list-panel"><p class="eyebrow">Members</p><div class="contact-list">${members.map((item) => `<div class="contact-row"><span class="avatar">${esc((nameOf(item.userId || item)[0] || "C").toUpperCase())}</span><div><strong>${esc(nameOf(item.userId || item))}</strong><small>${esc(item.role || "Member")}</small></div></div>`).join("") || stateCard("No members", "This group has no active members.")}</div></section>` }); } catch (error) { content.innerHTML = stateCard("Group unavailable", error.message, "error"); }
}
main().catch((error) => reportFatal(error, "group-info"));