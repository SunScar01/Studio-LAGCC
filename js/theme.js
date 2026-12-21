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

// Phone menu: a menu button opens a full-screen drawer with the links, search and account buttons
document.addEventListener("DOMContentLoaded", function () {
  const header = document.querySelector(".site-header");
  const inner = header && header.querySelector(".site-header__inner");
  const logo = inner && inner.querySelector(".site-logo");
  if (!logo) return;
  const page = window.location.pathname.split("/").pop() || "index.html";

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "nav-toggle";
  toggle.setAttribute("aria-controls", "mobile-drawer");
  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-label", "Open menu");
  toggle.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  logo.after(toggle);

  const ICONS = {
    about: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.2v.3"/>',
    explore: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z"/>',
    collections: '<rect x="4" y="4" width="16" height="6" rx="1"/><rect x="4" y="13" width="6" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
    students: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.500-6s6.500 2.400 6.500 6M16 4.600a3.500 3.500 0 0 1 0 6.800M18 14.300c2 .8 3.500 2.700 3.500 5.700"/>'
  };
  const ROWS = [
    { key: "about", label: "About", note: "What STUDIO is and who it\u2019s for", href: "about.html", pages: ["about.html"] },
    { key: "explore", label: "Explore", note: "Browse the latest student work", href: "index.html#projects", pages: ["index.html", ""] },
    { key: "collections", label: "Collections", note: "Curated sets by major and theme", href: "collections.html", pages: ["collections.html"] },
    { key: "students", label: "Students", note: "Meet the makers behind", href: "people.html", pages: ["people.html"] }
  ];
  const ARROW = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true"><path d="M4 12h15m0 0-6-6m6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const drawer = document.createElement("div");
  drawer.className = "mobile-drawer";
  drawer.id = "mobile-drawer";
  drawer.hidden = true;
  drawer.setAttribute("role", "dialog");
  drawer.setAttribute("aria-modal", "true");
  drawer.setAttribute("aria-label", "Menu");

  const top = document.createElement("div");
  top.className = "mobile-drawer__top";
  const drawerLogo = document.createElement("a");
  drawerLogo.className = "site-logo";
  drawerLogo.href = "index.html";
  drawerLogo.innerHTML = logo.innerHTML;
  const close = document.createElement("button");
  close.type = "button";
  close.className = "mobile-drawer__close";
  close.setAttribute("aria-label", "Close menu");
  close.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  top.append(drawerLogo, close);

  const search = document.createElement("form");
  search.className = "mobile-drawer__search";
  search.setAttribute("role", "search");
  search.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="6.5" stroke="currentColor" stroke-width="2"/><path d="m16 16 4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><input type="search" placeholder="Search works, students" aria-label="Search works, students">';
  search.addEventListener("submit", function (event) {
    event.preventDefault();
    const term = search.querySelector("input").value.trim();
    window.location.href = "index.html" + (term ? "?q=" + encodeURIComponent(term) : "") + "#projects";
  });

  const list = document.createElement("ul");
  list.className = "mobile-drawer__list";
  ROWS.forEach(function (row) {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = row.href;
    if (row.pages.indexOf(page) !== -1) { link.className = "is-current"; link.setAttribute("aria-current", "page"); }
    link.innerHTML = '<span class="mobile-drawer__icon"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[row.key] + '</svg></span><span class="mobile-drawer__text"><strong>' + row.label + '</strong><span>' + row.note + '</span></span><span class="mobile-drawer__arrow">' + ARROW + '</span>';
    item.appendChild(link);
    list.appendChild(item);
  });

  const bottom = document.createElement("div");
  bottom.className = "mobile-drawer__bottom";
  const user = typeof getUser === "function" ? getUser() : null;
  const themeButton = document.getElementById("theme-toggle");
  if (themeButton) {
    const themeRow = document.createElement("button");
    themeRow.type = "button";
    themeRow.className = "mobile-drawer__theme";
    themeRow.addEventListener("click", function () { themeButton.click(); labelTheme(); });
    bottom.appendChild(themeRow);
    var labelTheme = function () { themeRow.textContent = document.documentElement.getAttribute("data-theme") === "dark" ? "Switch to light theme" : "Switch to dark theme"; };
    labelTheme();
  }
  function actionLink(text, href, kind) {
    const link = document.createElement("a");
    link.className = "mobile-drawer__button mobile-drawer__button--" + kind;
    link.href = href;
    link.textContent = text;
    return link;
  }
  if (user) {
    const out = document.createElement("button");
    out.type = "button";
    out.className = "mobile-drawer__button mobile-drawer__button--ghost";
    out.textContent = "Sign out";
    out.addEventListener("click", function () { if (typeof signOutUser === "function") signOutUser(user); });
    bottom.append(actionLink("My profile", "my-profile.html", "solid"), out);
  } else {
    bottom.append(actionLink("Create Account", "signup.html", "solid"), actionLink("Login", "login.html", "ghost"));
  }

  drawer.append(top, search, list, bottom);
  document.body.appendChild(drawer);

  function setOpen(open) {
    drawer.hidden = !open;
    document.body.classList.toggle("has-drawer", open);
    toggle.setAttribute("aria-expanded", String(open));
    if (open) close.focus(); else toggle.focus({ preventScroll: true });
  }
  toggle.addEventListener("click", function () { setOpen(true); });
  close.addEventListener("click", function () { setOpen(false); });
  list.addEventListener("click", function (event) { if (event.target.closest("a")) setOpen(false); });   // same-page links like #projects
  document.addEventListener("keydown", function (event) { if (event.key === "Escape" && !drawer.hidden) setOpen(false); });
  window.matchMedia("(min-width: 701px)").addEventListener("change", function (event) { if (event.matches && !drawer.hidden) setOpen(false); });
});
