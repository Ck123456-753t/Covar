import { api } from "./api.js";
import { boot, formData, pageUrl, reportFatal, setFormStatus } from "./page-shell.js";

const page = document.body.dataset.page;

async function submit(form, action) {
  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }
  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  try {
    const result = await action(formData(form));
    setFormStatus(form, result?.message || "Done.", "success");
    if (page !== "recovery") window.location.replace(pageUrl("dashboard"));
  } catch (error) {
    setFormStatus(form, error.message, "error");
  } finally {
    button.disabled = false;
    button.setAttribute("aria-busy", "false");
  }
}

document.querySelector("#login-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  submit(event.currentTarget, (body) => api.login(body));
});

document.querySelector("#register-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  submit(event.currentTarget, (body) => api.register(body));
});

document.querySelector("#recovery-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  submit(event.currentTarget, (body) => api.recovery(body));
});

boot({ auth: true, page }).catch((error) => reportFatal(error, `auth:${page}`));