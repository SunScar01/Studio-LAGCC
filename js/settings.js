// Account settings: five tabs. Preferences are saved in this browser, the password is changed in Firebase.
const TABS = ["profile", "account", "notifications", "privacy", "password"];
const user = getUser();

if (!user) {
  window.location.href = "login.html?next=settings.html";
} else {
  initSettings();
}

function initSettings() {
  const KEY = "lagccStudioSettings:" + (user.email || "").toLowerCase();
  const DEFAULTS = {
    notifications: { comments: true, likes: true, mentions: true, events: true, digest: false, email: true },
    visibility: "public",
    blocked: [],
    studentId: "",
    institution: "LaGuardia Community College"
  };

  function readSettings() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (error) { saved = {}; }
    return Object.assign({}, DEFAULTS, saved, { notifications: Object.assign({}, DEFAULTS.notifications, saved.notifications) });
  }

  function writeSettings(changes) {
    const merged = Object.assign(readSettings(), changes);
    try {
      localStorage.setItem(KEY, JSON.stringify(merged));
      return true;
    } catch (error) {
      console.error(error);                          // storage full or blocked
      showToast("Couldn't save. Your browser's storage may be full or blocked.");
      return false;
    }
  }

  const settings = readSettings();
  const byId = function (id) { return document.getElementById(id); };
  const setError = function (id, message) { byId(id).textContent = message || ""; };

  // ---- tabs
  function showTab(name) {
    TABS.forEach(function (tab) {
      const selected = tab === name;
      const button = byId("tab-" + tab);
      button.setAttribute("aria-selected", selected);
      button.tabIndex = selected ? 0 : -1;
      byId("panel-" + tab).hidden = !selected;
    });
  }

  function tabFromHash() {
    const name = window.location.hash.slice(1);
    return TABS.indexOf(name) >= 0 ? name : "account";
  }

  document.querySelectorAll("[data-tab]").forEach(function (button) {
    button.addEventListener("click", function () {
      history.replaceState(null, "", "#" + button.dataset.tab);
      showTab(button.dataset.tab);
    });
    button.addEventListener("keydown", function (event) {
      const step = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0;
      if (!step) return;
      event.preventDefault();
      const next = TABS[(TABS.indexOf(button.dataset.tab) + step + TABS.length) % TABS.length];
      byId("tab-" + next).click();
      byId("tab-" + next).focus();
    });
  });
  window.addEventListener("hashchange", function () { showTab(tabFromHash()); });
  showTab(tabFromHash());

  // ---- profile
  byId("profile-major").value = user.major || "";
  byId("form-profile").addEventListener("submit", function (event) {
    event.preventDefault();
    if (updateUser({ major: byId("profile-major").value.trim() })) showToast("Profile saved");
  });

  // ---- account
  byId("acct-name").value = user.name || "";
  byId("acct-email").value = user.email || "";
  byId("acct-id").value = settings.studentId;
  byId("acct-school").value = settings.institution;
  byId("form-account").addEventListener("submit", async function (event) {
    event.preventDefault();
    const name = byId("acct-name").value.trim();
    const studentId = byId("acct-id").value.replace(/\s/g, "");
    setError("acct-name-error", "");
    if (name === "") { setError("acct-name-error", "Enter your name."); return; }
    if (studentId !== "" && !/^\d{5,10}$/.test(studentId)) { showToast("Student ID should be 5 to 10 digits."); return; }
    if (!updateUser({ name: name }) || !writeSettings({ studentId: studentId, institution: byId("acct-school").value.trim() })) return;
    if (user.cloud) {
      const auth = await loadFirebase();
      if (auth && auth.currentUser) auth.currentUser.updateProfile({ displayName: name }).catch(console.error);
    }
    showToast("Account details saved");
  });

  // ---- notifications
  document.querySelectorAll("#form-notifications .switch").forEach(function (box) {
    box.checked = !!settings.notifications[box.dataset.key];
  });
  byId("form-notifications").addEventListener("submit", function (event) {
    event.preventDefault();
    const notifications = {};
    document.querySelectorAll("#form-notifications .switch").forEach(function (box) { notifications[box.dataset.key] = box.checked; });
    if (writeSettings({ notifications: notifications })) showToast("Preferences saved");
  });

  // ---- privacy
  let blocked = settings.blocked.slice();
  const list = byId("blocked-list");

  function renderBlocked() {
    list.innerHTML = "";
    blocked.forEach(function (name) {
      const item = document.createElement("li");
      const label = document.createElement("span");
      label.textContent = name;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "settings__link";
      button.textContent = "Unblock";
      button.setAttribute("aria-label", "Unblock " + name);
      button.addEventListener("click", function () {
        blocked = blocked.filter(function (other) { return other !== name; });
        renderBlocked();
      });
      item.appendChild(label);
      item.appendChild(button);
      list.appendChild(item);
    });
  }

  function addBlocked() {
    const input = byId("block-name");
    const name = input.value.trim();
    if (name === "") return;
    const exists = blocked.some(function (other) { return other.toLowerCase() === name.toLowerCase(); });
    if (!exists) blocked.push(name);
    input.value = "";
    renderBlocked();
  }

  const radio = document.querySelector('input[name="visibility"][value="' + settings.visibility + '"]');
  if (radio) radio.checked = true;
  renderBlocked();
  byId("block-add").addEventListener("click", addBlocked);
  byId("block-name").addEventListener("keydown", function (event) {
    if (event.key === "Enter") { event.preventDefault(); addBlocked(); }
  });
  byId("form-privacy").addEventListener("submit", function (event) {
    event.preventDefault();
    const chosen = document.querySelector('input[name="visibility"]:checked');
    if (writeSettings({ visibility: chosen ? chosen.value : "public", blocked: blocked })) showToast("Privacy settings saved");
  });

  // ---- password
  const form = byId("form-password");
  const pwNew = byId("pw-new");

  document.querySelectorAll(".settings__eye").forEach(function (button) {
    const input = button.parentElement.querySelector("input");
    button.textContent = "Show";
    button.addEventListener("click", function () {
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      button.textContent = show ? "Hide" : "Show";
      button.setAttribute("aria-pressed", show);
      button.setAttribute("aria-label", show ? "Hide password" : "Show password");
    });
  });

  pwNew.addEventListener("input", function () {
    const value = pwNew.value;
    const bar = byId("pw-bar");
    const label = byId("pw-strength");
    if (value === "") { bar.style.width = "0"; label.textContent = ""; return; }
    let score = 0;
    if (value.length >= 8) score++;
    if (value.length >= 12) score++;
    if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score++;
    if (/\d/.test(value)) score++;
    if (/[^A-Za-z0-9]/.test(value)) score++;
    const level = score <= 2 ? "weak" : score === 3 ? "okay" : "strong";
    bar.style.width = Math.max(score, 1) * 20 + "%";
    bar.dataset.level = level;
    label.textContent = level.charAt(0).toUpperCase() + level.slice(1);
    label.dataset.level = level;
  });

  if (!user.cloud) {
    byId("password-demo").hidden = false;
    form.querySelectorAll("input, button").forEach(function (control) { control.disabled = true; });
  }

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    ["pw-current-error", "pw-new-error", "pw-confirm-error"].forEach(function (id) { setError(id, ""); });
    const current = byId("pw-current").value;
    const next = pwNew.value;
    const confirm = byId("pw-confirm").value;
    if (current === "") { setError("pw-current-error", "Enter your current password."); return; }
    if (next.length < 8) { setError("pw-new-error", "Use at least 8 characters."); return; }
    if (next === current) { setError("pw-new-error", "Pick a password you haven't used here."); return; }
    if (confirm !== next) { setError("pw-confirm-error", "The passwords don't match."); return; }

    const save = byId("pw-save");
    save.disabled = true;
    try {
      const auth = await loadFirebase();
      if (!auth || !auth.currentUser) throw { code: "app/no-session" };
      const credential = firebase.auth.EmailAuthProvider.credential(user.email, current);
      await auth.currentUser.reauthenticateWithCredential(credential);
      await auth.currentUser.updatePassword(next);
      form.reset();
      pwNew.dispatchEvent(new Event("input"));
      showToast("Password updated");
    } catch (error) {
      const code = error && error.code;
      if (code === "auth/wrong-password" || code === "auth/invalid-credential" || code === "auth/invalid-login-credentials") setError("pw-current-error", "That isn't your current password.");
      else if (code === "auth/weak-password") setError("pw-new-error", "That password is too weak. Try a longer one.");
      else if (code === "app/no-session") setError("pw-confirm-error", "Couldn't reach your account. Log in again and retry.");
      else setError("pw-confirm-error", typeof authMessage === "function" ? authMessage(error) : "Something went wrong. Try again.");
    } finally {
      save.disabled = false;
    }
  });

  byId("pw-forgot").addEventListener("click", async function () {
    if (!user.cloud) { showToast("Demo accounts don't have a password."); return; }
    try {
      const auth = await loadFirebase();
      if (!auth) throw new Error("no auth");
      await auth.sendPasswordResetEmail(user.email);
      showToast("Reset link sent to " + user.email);
    } catch (error) {
      console.error(error);
      showToast("Couldn't send the reset email. Try again in a minute.");
    }
  });
}
