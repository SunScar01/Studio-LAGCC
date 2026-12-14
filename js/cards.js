// Draws project cards into a grid. Used by the gallery (app.js) and the profile pages.
// Needs bookmarks.js loaded first.
// 1234 -> "1.2k"
function formatCount(number) {
  return number >= 1000 ? (number / 1000).toFixed(1).replace(/\.0$/, "") + "k" : String(number);
}

// Copies text to the clipboard. Falls back to a hidden text box when the clipboard API is blocked. Returns true if it worked.
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    try {
      const box = document.createElement("textarea");
      box.value = text;
      box.setAttribute("readonly", "");
      box.style.position = "fixed";
      box.style.opacity = "0";
      document.body.appendChild(box);
      box.select();
      const ok = document.execCommand("copy");
      box.remove();
      return ok;
    } catch (fallbackError) {
      return false;
    }
  }
}

// A small message at the bottom of the screen that fades away
let toastTimer = 0;
function showToast(message) {
  let toast = document.getElementById("toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "toast";
    toast.className = "toast";
    toast.setAttribute("role", "status");
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { toast.classList.remove("is-visible"); }, 2200);
}

function renderProjects(projects, grid, append) {
  const template = document.getElementById("project-card-template");

  if (!append) grid.innerHTML = "";                     // clear the grid first (append = keep the cards already there)
  let delay = 0;

  for (const project of projects) {
    const card = template.content.cloneNode(true);      // copy the blueprint
    const url = "project.html?id=" + encodeURIComponent(project.id);

    card.querySelector(".project-card__media > a").href = url;
    card.firstElementChild.dataset.projectId = project.id;   // the hover preview looks the project up by this

    const saveButton = card.querySelector(".project-card__tools .icon-button[aria-pressed]");
    saveButton.setAttribute("aria-pressed", String(isBookmarked(project.id)));
    saveButton.addEventListener("click", function () {
      saveButton.setAttribute("aria-pressed", String(toggleBookmark(project.id)));
    });

    const shareButton = card.querySelectorAll(".project-card__tools .icon-button")[1];
    shareButton.addEventListener("click", async function () {
      const link = new URL(url, window.location.href).href;     // full address, not just project.html?id=...
      showToast((await copyText(link)) ? "Link copied" : "Could not copy the link");
    });

    // the picture link repeats the title link, so keyboard and screen reader users skip it
    const imageLink = card.querySelector(".project-card__media > a");
    imageLink.href = url;
    imageLink.tabIndex = -1;
    imageLink.setAttribute("aria-hidden", "true");

    const image = card.querySelector(".project-card__image");
    image.src = project.thumbnail;
    image.onerror = () => { image.src = "assets/images/no-image.svg"; };

    const title = card.querySelector(".project-card__title a");
    title.textContent = project.title;
    title.href = url;

    const creator = card.querySelector(".js-creator");
    creator.textContent = project.creator;
    creator.href = "profile.html?name=" + encodeURIComponent(project.creator);

    card.querySelector(".js-major").textContent = project.major;
    const tag = card.querySelector(".js-tag");
    tag.textContent = project.recommended ? "Featured" : project.category;
    tag.classList.toggle("project-card__tag--featured", Boolean(project.recommended));

    const views = card.querySelector(".js-views");
    if (views) views.textContent = formatCount(project.views || 0);
    const likes = card.querySelector(".js-likes");
    likes.textContent = project.likes;
    const likeButton = card.querySelector(".stat--like");
    likeButton.setAttribute("aria-pressed", String(Boolean(project.liked)));
    likeButton.addEventListener("click", async function () {
      if (!requireLogin("like projects")) return;
      const on = !project.liked;
      project.liked = on;                               // show the change right away, undo it if saving fails
      project.likes += on ? 1 : -1;
      likeButton.setAttribute("aria-pressed", String(on));
      likes.textContent = project.likes;
      if (await setLike(project, on)) return;
      project.liked = !on;
      project.likes += on ? -1 : 1;
      likeButton.setAttribute("aria-pressed", String(!on));
      likes.textContent = project.likes;
      if (typeof showToast === "function") showToast("Couldn't save your like. Try again.");
    });
    card.querySelector(".js-comments").textContent = commentCount(project);

    if (append) {                                       // new cards fade in one after another
      const root = card.firstElementChild;
      root.classList.add("is-new");
      root.style.animationDelay = delay + "ms";
      delay += 90;
    }
    grid.appendChild(card);                             // put it on the page
  }
}


// Profile banner color follows the student's major (hue on a color wheel, 0-360)
function majorHue(major) {
  const m = (major || "").toLowerCase();
  const groups = [
    [/computer|software|programming|cyber|new media/, 215],   // tech: blue
    [/photo|film|digital media/, 330],                        // media: pink
    [/\barts?\b|design|fine/, 275],                           // art and design: purple
    [/nurs|bio|health|therapy|vet|nutrition|culinary/, 150],  // health and food: green
    [/engineering/, 185],                                     // engineering: teal
    [/business|account|financ|hospitality|legal/, 35],        // business: amber
    [/education/, 15]                                         // education: orange
  ];
  for (const group of groups) if (group[0].test(m)) return group[1];
  return 350;                                                 // anything else: LAGCC red
}

function applyMajorColor(card, major) {
  if (card) card.style.setProperty("--hue", majorHue(major));
}


// A "Are you sure?" box. Resolves true when the person confirms, false for cancel or Esc.
function confirmDialog(title, text, confirmLabel) {
  return new Promise(function (resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "confirm-dialog";
    const heading = document.createElement("h2");
    heading.textContent = title;
    const body = document.createElement("p");
    body.textContent = text;
    const actions = document.createElement("div");
    actions.className = "confirm-dialog__actions";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "button button--secondary";
    cancel.textContent = "Cancel";
    const confirm = document.createElement("button");
    confirm.type = "button";
    confirm.className = "button confirm-dialog__danger";
    confirm.textContent = confirmLabel || "Delete";
    cancel.addEventListener("click", function () { dialog.close("cancel"); });
    confirm.addEventListener("click", function () { dialog.close("ok"); });
    dialog.addEventListener("close", function () {
      const confirmed = dialog.returnValue === "ok";
      dialog.remove();
      resolve(confirmed);
    });
    actions.appendChild(cancel);
    actions.appendChild(confirm);
    dialog.appendChild(heading);
    dialog.appendChild(body);
    dialog.appendChild(actions);
    document.body.appendChild(dialog);
    dialog.showModal();
    cancel.focus();                                  // the safe choice is the one under the cursor of a quick Enter
  });
}
