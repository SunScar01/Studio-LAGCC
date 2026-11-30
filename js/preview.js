// Hover preview: rest the mouse on a project card for a moment and a small card with more
// details appears next to it. Needs data.js loaded first. Mouse only, touch screens skip it.
(function () {
  const grid = document.getElementById("project-grid");
  if (!grid || !window.matchMedia("(hover: hover)").matches) return;

  const DELAY = 600;           // how long to rest on a card before the preview opens (ms)
  const WIDTH = 320;
  let projects = null;
  let showTimer = 0;
  let hideTimer = 0;
  let currentCard = null;

  const box = document.createElement("div");
  box.className = "preview";
  box.hidden = true;
  box.setAttribute("role", "region");
  box.setAttribute("aria-label", "Project preview");
  document.body.appendChild(box);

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
    box.textContent = "";
    const image = add(box, "img", "preview__image");
    image.src = project.thumbnail;
    image.alt = "";
    image.onerror = function () { image.onerror = null; image.src = "assets/images/no-image.svg"; };
    const body = add(box, "div", "preview__body");
    add(body, "p", "preview__category", project.category);
    add(body, "h3", "preview__title", project.title);
    add(body, "p", "preview__meta", project.creator + ", " + project.major);
    add(body, "p", "preview__text", project.description);
    if (project.tools && project.tools.length) {
      const tools = add(body, "ul", "preview__tools");
      project.tools.slice(0, 5).forEach(function (tool) { add(tools, "li", "", tool); });
    }
    const foot = add(body, "div", "preview__foot");
    add(foot, "span", "preview__stats", project.likes + " likes · " + (project.comments || []).length + " comments");
    const link = add(foot, "a", "preview__link", "View full project");
    link.href = "project.html?id=" + encodeURIComponent(project.id);
  }

  function place(card) {
    const rect = card.getBoundingClientRect();
    const gap = 12;
    let left = rect.right + gap;
    if (left + WIDTH > window.innerWidth - 8) left = rect.left - gap - WIDTH;     // no room on the right
    left = Math.max(8, Math.min(left, window.innerWidth - WIDTH - 8));
    box.style.left = left + "px";
    box.style.top = "0px";
    const height = box.offsetHeight;
    const header = document.querySelector(".site-header");
    const floor = header ? Math.max(8, header.getBoundingClientRect().bottom + 8) : 8;   // stay under a sticky header
    const top = Math.max(floor, Math.min(rect.top, window.innerHeight - height - 8));
    box.style.top = top + "px";
  }

  async function open(card) {
    const list = await load();
    const project = list.find(function (item) { return item.id === card.dataset.projectId; });
    if (!project || card !== currentCard) return;             // mouse already moved on
    fill(project);
    box.hidden = false;
    place(card);
  }

  function close() {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    currentCard = null;
    box.hidden = true;
  }

  function scheduleClose() {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    hideTimer = setTimeout(close, 200);
  }

  function start(card) {
    clearTimeout(hideTimer);
    if (card === currentCard) return;
    clearTimeout(showTimer);
    box.hidden = true;
    currentCard = card;
    showTimer = setTimeout(function () { open(card); }, DELAY);
  }

  grid.addEventListener("mouseover", function (event) {
    const card = event.target.closest(".project-card");
    if (card) start(card);
  });
  grid.addEventListener("mouseout", function (event) {
    const card = event.target.closest(".project-card");
    if (card && !card.contains(event.relatedTarget)) scheduleClose();
  });
  box.addEventListener("mouseenter", function () { clearTimeout(hideTimer); });
  box.addEventListener("mouseleave", scheduleClose);
  document.addEventListener("keydown", function (event) { if (event.key === "Escape") close(); });
  window.addEventListener("scroll", close, { passive: true });
})();
