import { api } from "./api.js";
import { boot, esc, formData, pageLayout, reportFatal, setFormStatus, stateCard } from "./page-shell.js";
const content = document.querySelector("#page-content");
async function main() {
  const session = await boot({ page: "profile" });
  if (!session) return;
  const user = session.user;
  content.innerHTML = pageLayout({ kicker: "Your account", title: "Profile", copy: "Keep your identity details up to date.", content: `<section class="card settings-panel"><form id="profile-form"><div class="field"><label for="profile-first">First name</label><input id="profile-first" name="firstName" value="${esc(user.firstName)}" required></div><div class="field"><label for="profile-last">Last name</label><input id="profile-last" name="lastName" value="${esc(user.lastName)}" required></div><div class="field"><label for="profile-avatar">Avatar URL</label><input id="profile-avatar" name="avatarUrl" type="url" value="${esc(user.avatarUrl || "")}" placeholder="https://…"></div><div class="security-note"><strong>Email</strong><span>${esc(user.email)}</span></div><div class="security-note"><strong>Phone</strong><span>${esc(user.phone)}</span></div><button class="button button--primary" type="submit">Save profile</button><p class="form-status" data-form-status role="status"></p></form></section>` });
  content.querySelector("#profile-form").addEventListener("submit", async (event) => { event.preventDefault(); const form = event.currentTarget; try { await api.updateUser(formData(form)); setFormStatus(form, "Profile saved.", "success"); } catch (error) { setFormStatus(form, error.message); } });
}
main().catch((error) => reportFatal(error, "profile"));