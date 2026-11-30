// "Spotlight of the month": projects marked "spotlight": true come first, then the most liked.
// Desktop shows 5 at a time and each arrow click slides the row by one project. On phones the whole list
// scrolls sideways with a swipe. Needs data.js loaded first.
(function () {
  const track = document.getElementById("spotlight-track");
  if (!track) return;
  const SHOWN = 5;
  const MAX_PROJECTS = 15;
  const prev = document.getElementById("spotlight-prev");
  const next = document.getElementById("spotlight-next");
  const narrow = window.matchMedia("(max-width: 800px)");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let pool = [];
  let start = 0;
  let busy = false;
  document.getElementById("spotlight-title").textContent = new Date().toLocaleString("en-US", { month: "long" });

  function show(project) {
    document.getElementById("spotlight-name").textContent = project.title;
    document.getElementById("spotlight-meta").textContent = project.creator + " · " + project.major;
    document.getElementById("spotlight-link").href = "project.html?id=" + encodeURIComponent(project.id);
    track.querySelectorAll("a").forEach(function (a) {
      a.classList.toggle("is-active", a.dataset.id === project.id);
    });
  }

  // fills the track with the shown projects (or all of them on a phone)
  function fill(list) {
    track.textContent = "";
    const middle = (list.length - 1) / 2;
    list.forEach(function (project, index) {
      const offset = index - middle;
      const item = document.createElement("li");
      const link = document.createElement("a");
      const image = document.createElement("img");
      item.style.setProperty("--o", offset);
      item.style.setProperty("--a", Math.abs(offset));
      link.href = "project.html?id=" + encodeURIComponent(project.id);
      link.dataset.id = project.id;
      link.setAttribute("aria-label", project.title + " by " + project.creator);
      image.src = project.thumbnail;
      image.alt = "";
      image.loading = "lazy";
      image.onerror = function () { image.onerror = null; image.src = "assets/images/no-image.svg"; };
      link.appendChild(image);
      item.appendChild(link);
      track.appendChild(item);
      link.addEventListener("mouseenter", function () { show(project); });
      link.addEventListener("focus", function () { show(project); });
    });
    show(list[Math.floor(middle)]);
  }

  function windowList() { return pool.slice(start, start + SHOWN); }

  function updateArrows() {
    if (!prev || !next) return;                    // index.html without the arrow buttons
    const hide = narrow.matches || pool.length <= SHOWN;
    prev.hidden = hide;
    next.hidden = hide;
    prev.disabled = start === 0;
    next.disabled = start + SHOWN >= pool.length;
  }

  function render() {
    fill(narrow.matches ? pool : windowList());
    track.scrollLeft = 0;
    updateArrows();
  }

  // direction: 1 = next (everything moves one place to the left), -1 = previous
  function go(direction) {
    const target = start + direction;
    if (busy || target < 0 || target + SHOWN > pool.length) return;
    start = target;
    const status = document.getElementById("spotlight-status");
    if (status) status.textContent = "Showing projects " + (start + 1) + " to " + (start + SHOWN);
    if (reduceMotion.matches) { render(); return; }
    busy = true;
    const old = track.querySelectorAll("li");
    const leaving = direction > 0 ? old[0] : old[old.length - 1];
    const fade = leaving.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: "forwards" });
    fade.onfinish = function () {
      const slot = old.length > 1 ? old[1].offsetLeft - old[0].offsetLeft : 0;
      render();
      const items = track.querySelectorAll("li");
      items.forEach(function (item) {
        item.animate([{ translate: direction * slot + "px" }, { translate: "0px" }], { duration: 320, easing: "ease" });
      });
      const arriving = direction > 0 ? items[items.length - 1] : items[0];
      arriving.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320 });
      setTimeout(function () { busy = false; }, 330);
    };
  }

  if (prev && next) {
    prev.addEventListener("click", function () { go(-1); });
    next.addEventListener("click", function () { go(1); });
  }
  narrow.addEventListener("change", render);

  // swipe left / right with a finger on a tablet
  let startX = 0;
  track.addEventListener("touchstart", function (event) { startX = event.touches[0].clientX; }, { passive: true });
  track.addEventListener("touchend", function (event) {
    if (narrow.matches) return;                    // phones scroll the row themselves
    const dx = event.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1);
  });

  async function init() {
    try {
      const all = await loadProjects();
      const picked = all.filter(function (p) { return p.spotlight; });
      const rest = all.filter(function (p) { return !p.spotlight; })
        .sort(function (a, b) { return b.likes - a.likes; });
      pool = picked.concat(rest).slice(0, MAX_PROJECTS);
    } catch (error) {
      console.error(error);
    }
    if (pool.length === 0) { track.closest(".spotlight").hidden = true; return; }
    render();
    document.getElementById("spotlight-caption").hidden = false;
  }
  init();
})();
