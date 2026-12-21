// Accounts: real cloud accounts through Firebase Authentication once js/firebase-config.js has the project keys.
// Until then (keys still say PASTE...), this falls back to a demo login that only lives in this browser.
// Passwords are never saved by this site: Firebase checks them.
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
      button.classList.toggle("is-shown", show);
      button.setAttribute("aria-label", (show ? "Hide " : "Show ") + (button.dataset.showFor === "confirm" ? "confirm password" : "password"));
    });
  }
}

// ---------- Cloud accounts (Firebase) ----------
const FIREBASE_VERSION = "10.14.1";
let firebasePromise = null;

function loadScript(src) {
  return new Promise(function (resolve, reject) {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = function () { reject(new Error("Could not load " + src)); };
    document.head.appendChild(script);
  });
}

// Gives back the Firebase auth object, or null when cloud accounts are not set up yet (or could not load).
// The Firebase scripts are only downloaded when needed: on the login and sign-up pages, and when someone logs out.
function loadFirebase() {
  if (!firebasePromise) {
    firebasePromise = (async function () {
      try {
        await loadScript("js/firebase-config.js");
        const config = window.FIREBASE_CONFIG;
        if (!config || !config.apiKey || config.apiKey.indexOf("PASTE") === 0) return null;
        const base = "https://www.gstatic.com/firebasejs/" + FIREBASE_VERSION + "/";
        await loadScript(base + "firebase-app-compat.js");
        await loadScript(base + "firebase-auth-compat.js");
        if (!firebase.apps.length) firebase.initializeApp(config);
        return firebase.auth();
      } catch (error) {
        console.error(error);
        return null;
      }
    })();
  }
  return firebasePromise;
}

// Firestore (the shared database). Only downloaded when someone saves, edits or deletes a project.
let dbPromise = null;
function loadDb() {
  if (!dbPromise) {
    dbPromise = (async function () {
      const auth = await loadFirebase();
      if (!auth) return null;
      try {
        await loadScript("https://www.gstatic.com/firebasejs/" + FIREBASE_VERSION + "/firebase-firestore-compat.js");
        return firebase.firestore();
      } catch (error) {
        console.error(error);
        return null;
      }
    })();
  }
  return dbPromise;
}

// Turns a Firebase error into a message for the person
function authMessage(error) {
  switch (error && error.code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
    case "auth/invalid-login-credentials": return "Wrong email or password.";
    case "auth/email-already-in-use": return "An account with this email already exists. Try logging in.";
    case "auth/weak-password": return "Use at least 8 characters.";
    case "auth/invalid-email": return "Enter a valid email address.";
    case "auth/too-many-requests": return "Too many tries. Wait a few minutes and try again.";
    case "auth/network-request-failed": return "No connection. Check your internet and try again.";
    default: return "Something went wrong. Please try again.";
  }
}

// Saves who is signed in on this browser, so every page can show the header without waiting for Firebase
function cacheCloudUser(cloudUser, remember, fullName) {
  const old = getUser();
  saveUser(cloudUser.email, remember, fullName || cloudUser.displayName || undefined);
  const keep = { cloud: true, uid: cloudUser.uid };
  if (old && old.email === cloudUser.email && old.avatar) keep.avatar = old.avatar;   // keep a profile photo chosen here
  updateUser(keep);
}

function setBusy(form, busy) {
  const button = form.querySelector(".auth-submit");
  if (button) button.disabled = busy;
}

function setupLogin(form) {
  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    clearErrors(form);
    const email = form.email.value.trim();
    let ok = true;
    if (!isValidEmail(email)) { showError("email", "Enter a valid email address."); ok = false; }
    if (form.password.value === "") { showError("password", "Enter your password."); ok = false; }
    if (!ok) return;
    setBusy(form, true);
    const auth = await loadFirebase();
    if (!auth) {                                      // cloud accounts not set up: demo login
      saveUser(email, form.remember.checked);
      window.location.href = nextPage();
      return;
    }
    try {
      const remember = form.remember.checked;
      await auth.setPersistence(remember ? firebase.auth.Auth.Persistence.LOCAL : firebase.auth.Auth.Persistence.SESSION);
      const result = await auth.signInWithEmailAndPassword(email, form.password.value);
      cacheCloudUser(result.user, remember);
      window.location.href = nextPage();
    } catch (error) {
      showError("password", authMessage(error));
      setBusy(form, false);
    }
  });
}

function setupSignup(form) {
  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    clearErrors(form);
    const email = form.email.value.trim();
    let ok = true;
    if (!isValidEmail(email)) { showError("email", "Enter a valid email address."); ok = false; }
    const name = form.name.value.trim();
    if (name === "") { showError("name", "Enter your full name."); ok = false; }
    if (form.password.value.length < 8) { showError("password", "Use at least 8 characters."); ok = false; }
    if (form.confirm.value !== form.password.value) { showError("confirm", "Passwords do not match."); ok = false; }
    const terms = document.getElementById("terms");
    const termsError = document.getElementById("terms-error");
    termsError.hidden = terms.checked;
    if (!terms.checked) { termsError.textContent = "Agree to the terms to continue."; ok = false; }
    if (!ok) return;
    setBusy(form, true);
    const auth = await loadFirebase();
    if (!auth) {                                      // cloud accounts not set up: demo sign-up
      saveUser(email, false, name);                   // signed in until the tab closes
      window.location.href = nextPage();
      return;
    }
    try {
      await auth.setPersistence(firebase.auth.Auth.Persistence.SESSION);   // signed in until the tab closes
      const result = await auth.createUserWithEmailAndPassword(email, form.password.value);
      await result.user.updateProfile({ displayName: name });
      cacheCloudUser(result.user, false, name);
      window.location.href = nextPage();
    } catch (error) {
      const field = error && (error.code === "auth/email-already-in-use" || error.code === "auth/invalid-email") ? "email" : "password";
      showError(field, authMessage(error));
      setBusy(form, false);
    }
  });
}

// A small round-ready copy of a picture (a data address), so the shared list stays light
function shrinkPicture(source, size) {
  return new Promise(function (resolve) {
    const image = new Image();
    image.onload = function () {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const side = Math.min(image.width, image.height);
      canvas.getContext("2d").drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, size, size);
      resolve(canvas.toDataURL("image/jpeg", 0.8));
    };
    image.onerror = function () { resolve(""); };
    image.src = source;
  });
}

// Puts the person in the shared student list (name, major and profile picture), so others can find them even before their first project
async function listStudent(user, uid) {
  const name = (user.name || (user.email || "").split("@")[0] || "").trim();
  if (!name) return;
  const major = (user.major || "").trim();
  const picture = user.avatar || "";
  const stamp = name + "|" + major + "|" + (picture ? picture.length + picture.slice(-16) : "");
  if (user.listed === stamp) return;                    // already up to date
  try {
    const db = await loadDb();
    if (!db) return;
    const small = picture ? await shrinkPicture(picture, 96) : "";
    await db.collection("students").doc(uid).set({ uid: uid, name: name, major: major, avatar: small, date: new Date().toISOString() });
    updateUser({ listed: stamp });
  } catch (error) {
    console.error(error);                               // for example the Firestore rules are not set up yet
  }
}

// A signed-in person whose cloud session has ended (for example, signed out in another tab) gets logged out here too
function verifyCloudSession() {
  const user = getUser();
  if (!user || !user.cloud) return;
  setTimeout(async function () {
    const auth = await loadFirebase();
    if (!auth) return;
    const stop = auth.onAuthStateChanged(function (current) {
      stop();
      if (!current) { clearUser(); window.location.reload(); return; }
      if (user.uid !== current.uid) updateUser({ uid: current.uid });     // accounts that logged in before uids were saved
      listStudent(getUser() || user, current.uid);
    });
  }, 1500);
}

// Ends the session (and the cloud session too, without ever getting stuck waiting), then reloads the page
async function signOutUser(user) {
  clearUser();
  if (user && user.cloud) {
    try {
      const auth = await Promise.race([loadFirebase(), new Promise(function (resolve) { setTimeout(resolve, 3000); })]);
      if (auth) await auth.signOut();
    } catch (error) {
      console.error(error);
    }
  }
  window.location.reload();
}

// Header: signed-in people get a profile icon (their photo if they set one) with a small menu on hover
function renderHeaderProfile(user) {
  const profileLink = document.getElementById("profile-link");
  if (!profileLink) return;
  profileLink.hidden = !user;
  if (!user) return;
  const image = document.getElementById("header-avatar-img");
  image.hidden = !user.avatar;
  if (user.avatar) image.src = user.avatar;
  profileLink.querySelector(".avatar-icon").hidden = Boolean(user.avatar);
  renderProfileMenu(profileLink, user);
  renderPhoneProfile(user);
}

// Phones: a profile button next to the menu button opens a full-screen profile panel
function renderPhoneProfile(user) {
  const header = document.querySelector(".site-header .site-header__inner");
  const logo = header && header.querySelector(".site-logo");
  if (!logo) return;
  const initials = (user.name || user.email || "?").trim().split(/\s+/).map(function (part) { return part.charAt(0); }).join("").slice(0, 2).toUpperCase();
  const face = function (cls) {
    return user.avatar ? '<span class="' + cls + '"><img src="' + user.avatar.replace(/"/g, "&quot;") + '" alt=""></span>' : '<span class="' + cls + '">' + initials.replace(/[<>&]/g, "") + "</span>";
  };
  let button = document.getElementById("phone-profile-button");
  if (!button) {
    button = document.createElement("button");
    button.type = "button";
    button.id = "phone-profile-button";
    button.className = "phone-profile";
    button.setAttribute("aria-label", "Open profile");
    button.setAttribute("aria-controls", "phone-profile-panel");
    logo.after(button);
  }
  button.innerHTML = face("phone-profile__face");
  let panel = document.getElementById("phone-profile-panel");
  if (panel) panel.remove();
  panel = document.createElement("div");
  panel.className = "phone-profile-panel";
  panel.id = "phone-profile-panel";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Your profile");
  const close = document.createElement("button");
  close.type = "button";
  close.className = "phone-profile-panel__close";
  close.setAttribute("aria-label", "Close profile");
  close.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const big = document.createElement("div");
  big.className = "phone-profile-panel__photo";
  big.innerHTML = face("phone-profile-panel__face");
  const name = document.createElement("p");
  name.className = "phone-profile-panel__name";
  name.textContent = user.name || "";
  const email = document.createElement("p");
  email.className = "phone-profile-panel__email";
  email.textContent = user.email || "";
  const list = document.createElement("ul");
  list.className = "phone-profile-panel__list";
  [["Projects", "my-profile.html"], ["Help", "privacy.html#contact"], ["Policy", "privacy.html"], ["Settings", "settings.html"]].forEach(function (item) {
    const row = document.createElement("li");
    const anchor = document.createElement("a");
    anchor.href = item[1];
    anchor.textContent = item[0];
    row.appendChild(anchor);
    list.appendChild(row);
  });
  const out = document.createElement("button");
  out.type = "button";
  out.className = "phone-profile-panel__signout";
  out.textContent = "Sign out";
  out.addEventListener("click", function () { signOutUser(getUser()); });
  panel.append(close, big, name, email, list, out);
  document.body.appendChild(panel);
  const setOpen = function (open) {
    panel.hidden = !open;
    document.body.classList.toggle("has-profile-panel", open);
    button.setAttribute("aria-expanded", String(open));
    if (open) close.focus(); else button.focus();
  };
  window.__setPhoneProfile = setOpen;     // always points at the newest panel, even after the header is redrawn
  if (!window.__phoneProfileWired) {
    window.__phoneProfileWired = true;
    document.addEventListener("click", function (event) {
      const target = event.target.closest ? event.target.closest("#phone-profile-button, .phone-profile-panel__close") : null;
      if (target) window.__setPhoneProfile(target.id === "phone-profile-button");
    });
    document.addEventListener("keydown", function (event) {
      const open = document.getElementById("phone-profile-panel");
      if (event.key === "Escape" && open && !open.hidden) window.__setPhoneProfile(false);
    });
  }
}

function renderProfileMenu(profileLink, user) {
  let wrap = profileLink.closest(".profile-menu");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.className = "profile-menu";
    profileLink.parentNode.insertBefore(wrap, profileLink);
    wrap.appendChild(profileLink);
    const panel = document.createElement("div");
    panel.className = "profile-menu__panel";
    panel.id = "profile-menu-panel";
    wrap.appendChild(panel);
    profileLink.setAttribute("aria-haspopup", "true");
    profileLink.setAttribute("aria-controls", "profile-menu-panel");
    profileLink.addEventListener("click", function (event) {
      if (window.matchMedia("(hover: none)").matches) {        // touch screens have no hover, so a tap opens the menu
        event.preventDefault();
        wrap.classList.toggle("is-open");
      }
    });
    document.addEventListener("click", function (event) { if (!wrap.contains(event.target)) wrap.classList.remove("is-open"); });
    document.addEventListener("keydown", function (event) { if (event.key === "Escape") wrap.classList.remove("is-open"); });
  }
  const panel = wrap.querySelector(".profile-menu__panel");
  panel.textContent = "";
  const picture = document.createElement("div");
  picture.className = "profile-menu__avatar";
  if (user.avatar) {
    const photo = document.createElement("img");
    photo.src = user.avatar;
    photo.alt = "";
    picture.appendChild(photo);
  } else {
    picture.textContent = (user.name || user.email || "?").trim().split(/\s+/).map(function (part) { return part.charAt(0); }).join("").slice(0, 2).toUpperCase();
  }
  const name = document.createElement("p");
  name.className = "profile-menu__name";
  name.textContent = user.name || "";
  const email = document.createElement("p");
  email.className = "profile-menu__email";
  email.textContent = user.email || "";
  const list = document.createElement("ul");
  list.className = "profile-menu__list";
  [["Projects", "my-profile.html"], ["Help", "privacy.html#contact"], ["Policy", "privacy.html"], ["Settings", "settings.html"]].forEach(function (item) {
    const row = document.createElement("li");
    const anchor = document.createElement("a");
    anchor.href = item[1];
    anchor.textContent = item[0];
    row.appendChild(anchor);
    list.appendChild(row);
  });
  const out = document.createElement("button");
  out.type = "button";
  out.className = "profile-menu__signout";
  out.textContent = "Sign out";
  out.addEventListener("click", function () { signOutUser(getUser()); });
  panel.append(picture, name, email, list, out);
}

// On every page: the header link says Log In (signed-in people use the profile menu to sign out)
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
    link.hidden = Boolean(document.getElementById("profile-link"));   // the profile menu has Sign out, so the text link only stays on pages without that icon
    link.addEventListener("click", function (event) {
      event.preventDefault();
      signOutUser(user);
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

// Login / sign-up photo: a random project each visit (the HTML keeps a fixed one as a fallback)
async function setupRandomPhoto() {
  const image = document.querySelector(".auth-visual img");
  if (!image) return;
  try {
    const response = await fetch("data/projects.json");
    const projects = await response.json();
    const pick = projects[Math.floor(Math.random() * projects.length)];
    if (pick && pick.thumbnail) image.src = pick.thumbnail;
  } catch (error) {
    console.error(error);                                  // keep the fixed photo
  }
}

setupShowButtons();
setupRandomPhoto();
setupHeaderLink();
const loginForm = document.getElementById("login-form");
const signupForm = document.getElementById("signup-form");
if (loginForm) setupLogin(loginForm);
if (signupForm) setupSignup(signupForm);
if (loginForm || signupForm) loadFirebase();      // start downloading Firebase while the person types
verifyCloudSession();
keepNext();

// Phone login/sign-up screens have a back arrow instead of the header: go back if there is somewhere to go back to
document.addEventListener("DOMContentLoaded", function () {
  const back = document.querySelector(".auth-back");
  if (!back) return;
  back.addEventListener("click", function (event) {
    if (document.referrer && new URL(document.referrer).origin === window.location.origin && window.history.length > 1) {
      event.preventDefault();
      window.history.back();
    }
  });
});
