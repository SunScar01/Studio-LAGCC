// "Spotlight of the month": projects marked "spotlight": true come first, then the most liked.
// The cards sit on the inside of a curved wall that slowly turns. Each card is cut into thin slices,
// and every slice is turned a little, so the picture itself bends. You can drag or swipe it, use the
// left and right arrow keys, or pause it. Needs data.js loaded first.
(function () {
  const track = document.getElementById("spotlight-track");
  const stage = document.getElementById("spotlight-stage");
  if (!track || !stage) return;

  const MAX_PROJECTS = 15;
  const SLICES = 12;          // thin strips per card
  const AUTO_TURN = false;     // set to true to make it turn by itself again
  const SPEED = 7;            // degrees per second while it turns by itself
  const VISIBLE = 60;         // cards further round than this (degrees) are hidden
  const FADE = 12;            // ... and fade out over the last bit before that
  const SPACING = 1.07;       // card width plus a gap, as a multiple of the card width

  const pause = document.getElementById("spotlight-pause");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const toDeg = function (radians) { return radians * 180 / Math.PI; };

  let pool = [];
  let list = [];               // the projects on the wall (repeated if there are only a few)
  let nodes = [];              // one <li> per entry in list
  let psi = [];                // where each card sits on the wall (degrees)
  let shown = [];              // last opacity written for each card
  let angle = 0;               // how far the wall has turned
  let target = null;           // angle we are easing towards (null = none)
  let step = 24;
  let period = 360;
  let cardW = 250;
  let cardH = 325;
  let radius = 700;
  let lastWidth = 0;
  let activeIndex = -1;
  let locked = false;          // true while the mouse is on a card, so the caption follows the mouse
  let hovering = false;
  let focusInside = false;
  let dragging = false;
  let userPaused = false;
  let onScreen = true;
  let resumeAt = 0;
  let lastTime = 0;
  let suppressClick = false;
  let flat = false;            // phones: a plain row you swipe sideways, no curved wall
  const phone = window.matchMedia("(max-width: 700px)");

  document.getElementById("spotlight-title").textContent = new Date().toLocaleString("en-US", { month: "long" });

  function show(project) {
    document.getElementById("spotlight-name").textContent = project.title;
    document.getElementById("spotlight-meta").textContent = project.creator + " · " + project.major;
    document.getElementById("spotlight-link").href = "project.html?id=" + encodeURIComponent(project.id);
  }

  function wrap(value) {
    // brings an angle into the range -period/2 .. period/2
    return value - period * Math.round(value / period);
  }

  function layout() {
    const width = stage.clientWidth || 1000;
    const narrow = width < 800;
    cardW = Math.round(Math.min(270, Math.max(150, width * (narrow ? 0.5 : 0.2))));
    cardH = Math.round(cardW * 1.3);
    radius = Math.round(width * 0.55);
    step = toDeg(cardW * SPACING / radius);
    const height = Math.round(cardH * 1.5);
    stage.style.height = height + "px";
    stage.style.perspective = radius * 2 + "px";
    stage.style.setProperty("--R", radius);
    stage.style.setProperty("--ch", cardH);
    stage.style.setProperty("--sw", cardW / SLICES);
    track.style.setProperty("--top", Math.round((height - cardH) / 2) + "px");
    lastWidth = width;
  }

  function buildCard(project, index) {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.className = "spotlight__card";
    link.href = "project.html?id=" + encodeURIComponent(project.id);
    link.dataset.id = project.id;
    link.setAttribute("aria-label", project.title + " by " + project.creator);
    link.draggable = false;
    const cardDegrees = toDeg(cardW / radius);
    const sliceWidth = cardW / SLICES;
    for (let j = 0; j < SLICES; j++) {
      const slice = document.createElement("span");
      slice.className = "spotlight__slice";
      slice.style.setProperty("--d", ((j - (SLICES - 1) / 2) * cardDegrees / SLICES).toFixed(3));
      const image = document.createElement("img");
      image.src = project.thumbnail;
      image.alt = "";
      image.draggable = false;
      image.style.width = cardW + "px";
      image.style.height = cardH + "px";
      image.style.left = -(j * sliceWidth).toFixed(2) + "px";
      image.onerror = function () { image.onerror = null; image.src = "assets/images/no-image.svg"; };
      slice.appendChild(image);
      link.appendChild(slice);
    }
    link.addEventListener("mouseenter", function () { locked = true; show(project); });
    link.addEventListener("mouseleave", function () { locked = false; if (activeIndex >= 0) show(list[activeIndex]); });
    link.addEventListener("focus", function () { bringToFront(index); });
    item.appendChild(link);
    return item;
  }

  function buildFlat() {
    flat = true;
    stage.classList.add("is-flat");
    stage.style.height = "";
    stage.style.perspective = "";
    track.removeAttribute("style");
    track.textContent = "";
    nodes = [];
    pool.forEach(function (project) {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.className = "spotlight__flat";
      link.href = "project.html?id=" + encodeURIComponent(project.id);
      const image = document.createElement("img");
      image.src = project.thumbnail;
      image.alt = "";
      image.loading = "lazy";
      image.onerror = function () { image.onerror = null; image.src = "assets/images/no-image.svg"; };
      const title = document.createElement("strong");
      title.textContent = project.title;
      const meta = document.createElement("span");
      meta.textContent = project.creator + ", " + project.major;
      link.append(image, title, meta);
      item.appendChild(link);
      track.appendChild(item);
    });
    lastWidth = stage.clientWidth;
  }

  function build() {
    if (phone.matches) { buildFlat(); return; }
    flat = false;
    stage.classList.remove("is-flat");
    layout();
    list = pool.slice();
    while (list.length * step < 300) list = list.concat(pool);       // very few projects: repeat them to fill the wall
    period = list.length * step;
    track.textContent = "";
    nodes = list.map(function (project, index) {
      const item = buildCard(project, index);
      track.appendChild(item);
      return item;
    });
    psi = list.map(function (project, index) { return wrap(index * step); });
    psi.forEach(function (value, index) { nodes[index].style.setProperty("--base", value.toFixed(3)); });
    shown = list.map(function () { return -1; });
    activeIndex = -1;
    apply();
  }

  // places the wall at the current angle, hides the cards that are too far round, and picks the middle card
  function apply() {
    if (flat) return;
    track.style.transform = "translateZ(" + radius + "px) rotateY(" + angle.toFixed(3) + "deg)";
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      let position = psi[i] - angle;
      while (position > period / 2) { psi[i] -= period; position -= period; nodes[i].style.setProperty("--base", psi[i].toFixed(3)); }
      while (position < -period / 2) { psi[i] += period; position += period; nodes[i].style.setProperty("--base", psi[i].toFixed(3)); }
      const distance = Math.abs(position);
      const opacity = Math.max(0, Math.min(1, (VISIBLE - distance) / FADE));
      if (Math.abs(opacity - shown[i]) > 0.01) {
        shown[i] = opacity;
        nodes[i].style.setProperty("--o", opacity.toFixed(2));   // faded on the slices, because opacity on a 3D parent flattens it
        nodes[i].style.visibility = opacity === 0 ? "hidden" : "visible";
      }
      if (distance < bestDistance) { bestDistance = distance; best = i; }
    }
    if (best !== activeIndex) {
      activeIndex = best;
      if (!locked) show(list[best]);
    }
  }

  function bringToFront(index) {
    target = angle + (psi[index] - angle);
    resumeAt = performance.now() + 2500;
    if (reduceMotion.matches) { angle = target; target = null; apply(); }
  }

  function canTurn(now) {
    return AUTO_TURN && !reduceMotion.matches && !hovering && !focusInside && !dragging && !userPaused &&
      onScreen && !document.hidden && now >= resumeAt && target === null;
  }

  function tick(now) {
    const dt = Math.min(0.05, (now - (lastTime || now)) / 1000);
    lastTime = now;
    if (target !== null && !dragging) {
      const difference = target - angle;
      angle += difference * (1 - Math.exp(-dt * 9));
      if (Math.abs(difference) < 0.02) { angle = target; target = null; }
      apply();
    } else if (canTurn(now)) {
      angle += SPEED * dt;
      apply();
    }
    requestAnimationFrame(tick);
  }

  // ----- dragging, swiping and keys -----
  const DEGREES_PER_PIXEL = function () { return step / (cardW * SPACING); };
  let startX = 0;
  let lastX = 0;
  let moved = 0;
  let captured = false;

  stage.addEventListener("pointerdown", function (event) {
    if (flat) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    dragging = true;
    captured = false;
    moved = 0;
    startX = lastX = event.clientX;
    target = null;
  });
  stage.addEventListener("pointermove", function (event) {
    if (!dragging) return;
    const dx = event.clientX - lastX;
    lastX = event.clientX;
    moved += Math.abs(dx);
    if (moved > 6 && !captured) {
      captured = true;
      stage.classList.add("is-dragging");
      try { stage.setPointerCapture(event.pointerId); } catch (error) { /* not important */ }
    }
    if (captured) { angle -= dx * DEGREES_PER_PIXEL(); apply(); }
  });
  function endDrag() {
    if (!dragging) return;
    dragging = false;
    stage.classList.remove("is-dragging");
    if (moved > 6) {
      suppressClick = true;
      setTimeout(function () { suppressClick = false; }, 60);
      target = Math.round(angle / step) * step;                      // settle with a card in the middle
      resumeAt = performance.now() + 1800;
    }
  }
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);
  stage.addEventListener("click", function (event) {
    if (suppressClick) { event.preventDefault(); event.stopPropagation(); }   // a drag is not a click
  }, true);

  // sideways trackpad swipes
  stage.addEventListener("wheel", function (event) {
    if (flat || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;           // up and down still scrolls the page
    event.preventDefault();
    angle += event.deltaX * DEGREES_PER_PIXEL();
    target = null;
    resumeAt = performance.now() + 1500;
    apply();
  }, { passive: false });

  stage.addEventListener("keydown", function (event) {
    if (flat || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
    event.preventDefault();
    const direction = event.key === "ArrowRight" ? 1 : -1;
    const base = target !== null ? target : Math.round(angle / step) * step;
    target = base + direction * step;
    resumeAt = performance.now() + 2500;
    if (reduceMotion.matches) { angle = target; target = null; apply(); }
  });

  // ----- pausing -----
  stage.addEventListener("pointerenter", function (event) { if (event.pointerType === "mouse") hovering = true; });
  stage.addEventListener("pointerleave", function (event) { if (event.pointerType === "mouse") hovering = false; });
  stage.addEventListener("focusin", function () { focusInside = true; });
  stage.addEventListener("focusout", function (event) { if (!stage.contains(event.relatedTarget)) focusInside = false; });
  if (pause) {
    pause.addEventListener("click", function () {
      userPaused = !userPaused;
      pause.setAttribute("aria-pressed", String(userPaused));
      pause.textContent = userPaused ? "Play motion" : "Pause motion";
    });
  }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) { onScreen = entries[0].isIntersecting; }).observe(stage);
  }
  reduceMotion.addEventListener("change", function () { if (pause) pause.hidden = reduceMotion.matches; });

  let resizeTimer = 0;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (!pool.length) return;
      if (phone.matches !== flat || Math.abs(stage.clientWidth - lastWidth) > 1) { const keep = angle; build(); if (!flat) { angle = keep % period; apply(); } }
    }, 150);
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
    if (pause) pause.hidden = reduceMotion.matches;
    build();
    document.getElementById("spotlight-caption").hidden = false;
    requestAnimationFrame(tick);
  }
  init();
})();
