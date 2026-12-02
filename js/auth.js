// Demo login for the browser only. No server, and passwords are never saved or sent anywhere.
const USER_KEY = "lagccStudioUser";

// Where to go after logging in or signing up: ?next=submit.html or ?next=project.html%3Fid%3Dproj-005
// (only a page on this site, optionally with simple ?id=... style parameters)
const NEXT_PATTERN = /^[a-z-]+\.html(\?[\w=&.%-]*)?$/;

function nextPage() {
  const next = new URLSearchParams(window.location.search).get("next") || "";
  return NEXT_PATTERN.test(next) ? next : "index.html";
}

// Keep ?next= when moving between the login and sign-up pages
function keepNext() {
  const next = new URLSearchParams(window.location.search).get("next");
  if (!NEXT_PATTERN.test(next || "")) return;
  document.querySelectorAll('a[href="login.html"], a[href="signup.html"]').forEach(function (link) {
    if (link.closest(".site-header")) return;
    link.href = link.getAttribute("href") + "?next=" + encodeURIComponent(next);
  });
}

function getUser() {
  try {
    const text = localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY);
    return text ? JSON.parse(text) : null;
  } catch (error) {
    return null;
  }
}

function saveUser(email, remember, fullName) {
  const prefix = email.split("@")[0];
  const user = { email: email, name: fullName || prefix.charAt(0).toUpperCase() + prefix.slice(1) };   // jason@... -> Jason
  const store = remember ? localStorage : sessionStorage;   // "remember me" = keep after the tab closes
  localStorage.removeItem(USER_KEY);
  sessionStorage.removeItem(USER_KEY);
  store.setItem(USER_KEY, JSON.stringify(user));
}

function updateUser(changes) {
  const user = getUser();
  if (!user) return null;
  const merged = Object.assign({}, user, changes);
  const store = localStorage.getItem(USER_KEY) ? localStorage : sessionStorage;   // same place it was saved
  try {
    store.setItem(USER_KEY, JSON.stringify(merged));
  } catch (error) {
    console.error(error);                                                         // storage full or blocked
    return null;
  }
  return merged;
}

function clearUser() {
  localStorage.removeItem(USER_KEY);
  sessionStorage.removeItem(USER_KEY);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function showError(id, message) {
  const input = document.getElementById(id);
  const error = document.getElementById(id + "-error");
  error.textContent = message;
  error.hidden = false;
  input.setAttribute("aria-invalid", "true");
}

function clearErrors(form) {
  for (const error of form.querySelectorAll(".auth-error")) error.hidden = true;
  for (const input of form.querySelectorAll("input")) input.removeAttribute("aria-invalid");
}

function setupShowButtons() {
  for (const button of document.querySelectorAll("[data-show-for]")) {
    button.addEventListener("click", function () {
      const input = document.getElementById(button.dataset.showFor);
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      button.textContent = show ? "Hide" : "Show";
      button.setAttribute("aria-label", (show ? "Hide " : "Show ") + input.placeholder.toLowerCase());
    });
  }
}

function setupLogin(form) {
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    clearErrors(form);
    const email = form.email.value.trim();
    let ok = true;
    if (!isValidEmail(email)) { showError("email", "Enter a valid email address."); ok = false; }
    if (form.password.value === "") { showError("password", "Enter your password."); ok = false; }
    if (!ok) return;
    saveUser(email, form.remember.checked);
    window.location.href = nextPage();
  });
}

function passwordLevel(value) {
  let level = 0;
  if (value.length >= 8) level++;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) level++;
  if (/\d/.test(value)) level++;
  if (/[^A-Za-z0-9]/.test(value) || value.length >= 12) level++;
  return value === "" ? 0 : Math.max(1, level);
}

function setupSignup(form) {
  const bar = document.getElementById("strength");
  const text = document.getElementById("strength-text");
  const labels = ["Use at least 8 characters.", "Weak. Add more characters.", "Okay. Add a number or capital letter.", "Good.", "Strong."];
  form.password.addEventListener("input", function () {
    const level = passwordLevel(form.password.value);
    bar.dataset.level = String(level);
    text.textContent = labels[level];
  });
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    clearErrors(form);
    const email = form.email.value.trim();
    let ok = true;
    if (!isValidEmail(email)) { showError("email", "Enter a valid email address."); ok = false; }
    const name = form.name.value.trim();
    if (name === "") { showError("name", "Enter your full name."); ok = false; }
    if (form.password.value.length < 8) { showError("password", "Use at least 8 characters."); ok = false; }
    const terms = document.getElementById("terms");
    const termsError = document.getElementById("terms-error");
    termsError.hidden = terms.checked;
    if (!terms.checked) { termsError.textContent = "Agree to the terms to continue."; ok = false; }
    if (!ok) return;
    saveUser(email, form.remember.checked, name);
    window.location.href = nextPage();
  });
}

// Header: signed-in people get a profile icon (their photo if they set one)
function renderHeaderProfile(user) {
  const profileLink = document.getElementById("profile-link");
  if (!profileLink) return;
  profileLink.hidden = !user;
  if (!user) return;
  const image = document.getElementById("header-avatar-img");
  image.hidden = !user.avatar;
  if (user.avatar) image.src = user.avatar;
  profileLink.querySelector(".avatar-icon").hidden = Boolean(user.avatar);
}

// On every page: the header link says Log In, or Log Out when someone is signed in
function setupHeaderLink() {
  const link = document.getElementById("auth-link");
  if (!link) return;
  const user = getUser();
  renderHeaderProfile(user);
  if (user) {
    const cta = document.getElementById("header-cta");   // signed in, so Sign Up becomes Submit
    if (cta) {
      cta.textContent = "Submit";
      cta.href = "submit.html";
    }
    link.textContent = "Log out";
    link.title = "Signed in as " + user.email;
    link.addEventListener("click", function (event) {
      event.preventDefault();
      clearUser();
      window.location.reload();
    });
  }
}

// Used before actions that need an account (like a project). Returns true when someone is logged in.
// If not, opens a popup with Log in / Sign up links that come back to this page afterwards.
let loginPopup = null;

function requireLogin(action) {
  if (getUser()) return true;
  if (typeof HTMLDialogElement === "undefined") {
    window.location.href = "login.html?next=" + encodeURIComponent(window.location.pathname.split("/").pop() + window.location.search);
    return false;
  }
  if (!loginPopup) {
    loginPopup = document.createElement("dialog");
    loginPopup.className = "login-popup";
    loginPopup.setAttribute("aria-labelledby", "login-popup-title");
    loginPopup.addEventListener("click", function (event) { if (event.target === loginPopup) loginPopup.close(); });
    document.body.appendChild(loginPopup);
  }
  const page = window.location.pathname.split("/").pop() || "index.html";
  const next = NEXT_PATTERN.test(page + window.location.search) ? "?next=" + encodeURIComponent(page + window.location.search) : "";
  loginPopup.textContent = "";
  const box = document.createElement("div");
  box.className = "login-popup__box";
  const icon = document.createElement("div");
  icon.className = "login-popup__icon";
  icon.setAttribute("aria-hidden", "true");
  icon.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><path d="M12 21s-7.5-4.7-9.6-9.8C.9 7.7 3 4 6.6 4c2 0 3.7 1.1 5.4 3.1C13.7 5.1 15.4 4 17.4 4 21 4 23.1 7.7 21.6 11.2 19.500 16.300 12 21 12 21Z"/></svg>';   // fixed icon, no user data
  const title = document.createElement("h2");
  title.id = "login-popup-title";
  title.textContent = "Log in to " + action;
  const text = document.createElement("p");
  text.textContent = "You need a STUDIO account for this. It only takes a minute.";
  const actions = document.createElement("div");
  actions.className = "login-popup__actions";
  const login = document.createElement("a");
  login.className = "about-button";
  login.href = "login.html" + next;
  login.textContent = "Log in";
  const signup = document.createElement("a");
  signup.className = "button button--secondary";
  signup.href = "signup.html" + next;
  signup.textContent = "Sign up";
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.className = "login-popup__close";
  cancel.setAttribute("aria-label", "Close");
  cancel.textContent = "\u00d7";
  cancel.addEventListener("click", function () { loginPopup.close(); });
  actions.append(login, signup);
  box.append(cancel, icon, title, text, actions);
  loginPopup.appendChild(box);
  loginPopup.showModal();
  login.focus();
  return false;
}

// Left side of the login / sign-up pages: a mosaic of the most liked projects (6 tiles)
async function setupCollage() {
  const box = document.getElementById("auth-collage");
  if (!box) return;
  try {
    const response = await fetch("data/projects.json");
    const projects = await response.json();
    projects.sort(function (a, b) { return b.likes - a.likes; });
    const start = document.getElementById("signup-form") ? 6 : 0;   // sign-up shows the next six
    for (const project of projects.slice(start, start + 6)) {
      const image = document.createElement("img");
      image.src = project.thumbnail;
      image.alt = "";
      image.loading = "lazy";
      box.appendChild(image);
    }
  } catch (error) {
    console.error(error);                                  // no photos is fine, the panel stays plain
  }
}

setupShowButtons();
setupCollage();
setupHeaderLink();
const loginForm = document.getElementById("login-form");
const signupForm = document.getElementById("signup-form");
if (loginForm) setupLogin(loginForm);
if (signupForm) setupSignup(signupForm);
keepNext();
