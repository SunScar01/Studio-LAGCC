// Hover popup: rest the mouse on a project card for a moment and a popup with more details
// opens in the middle of the screen. Esc, the X or a click outside closes it, and focus goes
// back to where it was. Needs data.js and bookmarks.js. Mouse only, touch screens skip it.
(function () {
  const grid = document.getElementById("project-grid");
  if (!grid || !window.matchMedia("(hover: hover)").matches || typeof HTMLDialogElement === "undefined") return;

  const DELAY = 700;           // how long to rest on a card before the popup opens (ms)
  let projects = null;
  let timer = 0;
  let pendingCard = null;

  const dialog = document.createElement("dialog");
  dialog.className = "popup";
  dialog.setAttribute("aria-label", "Project details");
  document.body.appendChild(dialog);

  function load() {
    if (!projects) projects = loadProjects().catch(function () { return []; });
    return projects;
  }

  function add(parent, tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;       // textContent keeps user text safe
    parent.appendChild(element);
    return element;
  }

  function fill(project) {
    dialog.textContent = "";
    const box = add(dialog, "div", "popup__box");
    const close = add(box, "button", "popup__close");
    close.type = "button";
    close.setAttribute("aria-label", "Close");
    close.textContent = "\u00d7";
    close.addEventListener("click", function () { dialog.close(); });

    const image = add(box, "img", "popup__image");
    image.src = project.thumbnail;
    image.alt = "";
    image.onerror = function () { image.onerror = null; image.src = "assets/images/no-image.svg"; };

    const body = add(box, "div", "popup__body");
    add(body, "p", "popup__category", project.category);
    add(body, "h2", "popup__title", project.title);
    add(body, "p", "popup__meta", project.creator + ", " + project.major);
    add(body, "p", "popup__text", project.description);
    if (project.tools && project.tools.length) {
      const tools = add(body, "ul", "popup__tools");
      project.tools.slice(0, 6).forEach(function (tool) { add(tools, "li", "", tool); });
    }

    const foot = add(body, "div", "popup__foot");
    add(foot, "span", "popup__stats", project.likes + " likes \u00b7 " + (project.comments || []).length + " comments");
    const actions = add(foot, "div", "popup__actions");
    const save = add(actions, "button", "button button--secondary");
    save.type = "button";
    const refresh = function () { save.textContent = isBookmarked(project.id) ? "Saved" : "Save"; };
    refresh();
    save.addEventListener("click", function () { toggleBookmark(project.id); refresh(); });
    const view = add(actions, "a", "popup__view", "View full project");
    view.href = "project.html?id=" + encodeURIComponent(project.id);
  }

  async function open(card) {
    const list = await load();
    const project = list.find(function (item) { return item.id === card.dataset.projectId; });
    if (!project || card !== pendingCard || dialog.open) return;     // mouse already moved on
    fill(project);
    dialog.showModal();
  }

  function cancel() {
    clearTimeout(timer);
    pendingCard = null;
  }

  grid.addEventListener("mouseover", function (event) {
    const card = event.target.closest(".project-card");
    if (!card || card === pendingCard) return;
    cancel();
    pendingCard = card;
    timer = setTimeout(function () { open(card); }, DELAY);
  });
  grid.addEventListener("mouseout", function (event) {
    const card = event.target.closest(".project-card");
    if (card && !card.contains(event.relatedTarget)) cancel();
  });
  grid.addEventListener("click", cancel);

  dialog.addEventListener("click", function (event) {
    if (event.target === dialog) dialog.close();                    // click on the dark area
  });
  dialog.addEventListener("close", function () { pendingCard = null; });
})();
