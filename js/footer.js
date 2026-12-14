// Footer newsletter box. Saves the email to the Firestore "newsletter" collection (write only: nobody can read the list from the site).
(function () {
  const form = document.getElementById("news-form");
  if (!form) return;
  const email = document.getElementById("news-email");
  const status = document.getElementById("news-status");
  const button = form.querySelector("button[type=submit], button");

  function tell(message, isError) {
    status.classList.toggle("is-error", Boolean(isError));
    status.textContent = message;
  }

  // The Firebase keys, loaded when someone first subscribes
  function loadConfig() {
    return new Promise(function (resolve) {
      if (window.FIREBASE_CONFIG) return resolve(window.FIREBASE_CONFIG);
      const script = document.createElement("script");
      script.src = "js/firebase-config.js";
      script.onload = function () { resolve(window.FIREBASE_CONFIG || null); };
      script.onerror = function () { resolve(null); };
      document.head.appendChild(script);
    });
  }

  // Returns "saved", "already" or "failed"
  async function subscribe(address) {
    const config = await loadConfig();
    if (!config || !config.apiKey || config.apiKey.indexOf("PASTE") === 0 || !config.projectId) return "failed";
    const id = address.toLowerCase();
    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, 6000);
    try {
      const response = await fetch(
        "https://firestore.googleapis.com/v1/projects/" + config.projectId + "/databases/(default)/documents/newsletter?documentId=" +
          encodeURIComponent(id) + "&key=" + encodeURIComponent(config.apiKey),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fields: { email: { stringValue: id }, date: { stringValue: new Date().toISOString() }, page: { stringValue: location.pathname } } }),
          signal: controller.signal
        }
      );
      if (response.ok) return "saved";
      if (response.status === 409) return "already";      // this email is already on the list
      return "failed";                                      // for example the Firestore rules are not set up yet
    } catch (error) {
      console.error(error);
      return "failed";
    } finally {
      clearTimeout(timer);
    }
  }

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    const address = email.value.trim();
    const ok = /^[^\s@\/]+@[^\s@\/]+\.[^\s@\/]+$/.test(address) && address.length <= 254;
    email.setAttribute("aria-invalid", String(!ok));
    if (!ok) { tell("Enter a valid email address, like name@example.com.", true); return; }
    if (button) button.disabled = true;
    tell("Signing you up…", false);
    const result = await subscribe(address);
    if (button) button.disabled = false;
    if (result === "saved") { tell("Thanks! You're on the list for monthly highlights.", false); email.value = ""; }
    else if (result === "already") { tell("You're already on the list. Thanks!", false); email.value = ""; }
    else tell("Couldn't sign you up right now. Please try again later.", true);
  });
})();
