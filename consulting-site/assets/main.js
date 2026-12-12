// Footer year
document.getElementById("year").textContent = new Date().getFullYear();

// Mobile menu
const toggle = document.querySelector(".nav-toggle");
const links = document.querySelector(".nav-links");
toggle.addEventListener("click", () => {
  const open = links.classList.toggle("open");
  toggle.setAttribute("aria-expanded", open);
});
links.querySelectorAll("a").forEach((a) =>
  a.addEventListener("click", () => links.classList.remove("open"))
);

// Contact form: submit to Formspree without leaving the page
const form = document.querySelector(".form");
const status = form.querySelector(".form-status");
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (form.action.includes("YOUR_FORM_ID")) {
    status.textContent = "Form not connected yet. Please email me directly.";
    return;
  }
  status.textContent = "Sending…";
  try {
    const res = await fetch(form.action, {
      method: "POST",
      body: new FormData(form),
      headers: { Accept: "application/json" },
    });
    if (res.ok) {
      form.reset();
      status.textContent = "Thanks! I'll be in touch within one business day.";
    } else {
      status.textContent = "Something went wrong. Please email me directly.";
    }
  } catch {
    status.textContent = "Network error. Please email me directly.";
  }
});
