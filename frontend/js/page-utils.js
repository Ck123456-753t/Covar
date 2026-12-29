import { boot, esc, pageLayout, stateCard } from "./page-shell.js";

export async function loadPage(page) {
  try {
    return await boot({ page });
  } catch (error) {
    const content = document.querySelector("#page-content");
    if (content) content.innerHTML = pageLayout({
      kicker: "COVARA",
      title: "Unable to load this page",
      copy: error.message,
      content: stateCard("Connection required", esc(error.message), "error", "<a class=\"button button--quiet\" href=\"../index.html\">Return to sign in</a>")
    });
    return null;
  }
}

export function setLoading(title = "Loading") {
  const content = document.querySelector("#page-content");
  if (content) content.innerHTML = stateCard(title, "Please wait…", "loading");
  return content;
}

export function renderPage(markup) {
  const content = document.querySelector("#page-content");
  if (content) content.innerHTML = markup;
  return content;
}

export function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

export function setStatus(form, message, state = "error") {
  const target = form?.querySelector("[data-form-status]");
  if (target) {
    target.textContent = message;
    target.dataset.state = state;
  }
}

export function empty(title, copy, action = "") {
  return stateCard(title, copy, "empty", action);
}