// Light/dark theme. Loaded in <head> so the saved theme is applied before the page paints (no flash).
const THEME_KEY = "lagccStudioTheme";

function getSavedTheme() {
  try {
    return localStorage.getItem(THEME_KEY);
  } catch (error) {
    return null;                                  // storage blocked: just use the default
  }
}

function getStartTheme() {
  const saved = getSavedTheme();
  if (saved === "dark" || saved === "light") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const button = document.getElementById("theme-toggle");
  if (button) {
    const isDark = theme === "dark";
    button.setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
    button.querySelector(".icon-moon").toggleAttribute("hidden", isDark);   // SVGs need the attribute, not .hidden
    button.querySelector(".icon-sun").toggleAttribute("hidden", !isDark);
  }
}

applyTheme(getStartTheme());                      // runs immediately

document.addEventListener("DOMContentLoaded", function () {
  const button = document.getElementById("theme-toggle");
  applyTheme(getStartTheme());                    // now the button exists, so update its icon and label
  if (!button) return;                            // pages without a toggle (login, sign up)
  button.addEventListener("click", function () {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch (error) {
      console.error(error);
    }
    applyTheme(next);
  });
});

// Phone menu: the logo stays, and a menu button opens the links, search and account buttons
document.addEventListener("DOMContentLoaded", function () {
  const header = document.querySelector(".site-header");
  const inner = header && header.querySelector(".site-header__inner");
  const nav = inner && inner.querySelector(".site-nav");
  if (!nav) return;
  if (!nav.id) nav.id = "site-menu";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "nav-toggle";
  toggle.setAttribute("aria-controls", nav.id);
  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-label", "Open menu");
  toggle.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" aria-hidden="true"><path class="nav-toggle__bars" d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path class="nav-toggle__x" d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  inner.querySelector(".site-logo").after(toggle);
  function setOpen(open) {
    header.classList.toggle("is-menu-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  }
  toggle.addEventListener("click", function () { setOpen(!header.classList.contains("is-menu-open")); });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && header.classList.contains("is-menu-open")) { setOpen(false); toggle.focus(); }
  });
});
