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
  const btn = form.querySelector('button[type="submit"]');
  btn.disabled = true;
  status.className = "form-status";
  status.textContent = "Sending…";
  try {
    const res = await fetch(form.action, {
      method: "POST",
      body: new FormData(form),
      headers: { Accept: "application/json" },
    });
    if (res.ok) {
      form.reset();
      status.classList.add("ok");
      status.textContent = "Thanks! Your message was sent. I'll be in touch within one business day.";
    } else {
      status.classList.add("err");
      status.textContent = "Sorry, something went wrong. Please try again or email hello@shirazadvisory.ca.";
    }
  } catch {
    status.classList.add("err");
    status.textContent = "Network error. Please try again or email hello@shirazadvisory.ca.";
  } finally {
    btn.disabled = false;
  }
});
