// Students page: one card per student, built from the projects (grouped by creator name).
// Needs data.js. The header search box also filters this page.
(function () {
  const ROWS = 2;                       // rows of cards to show at first, and to add on each "Load more"
  let students = [];
  let query = "";
  let major = "";
  let sort = "likes";
  let rows = ROWS;

  const $ = function (id) { return document.getElementById(id); };
  const grid = $("student-grid");
  const searchBoxes = [$("student-search"), $("site-search")].filter(Boolean);

  // how many cards fit in one row right now (the grid is auto-fill, so it changes with the window width)
  function columns() {
    const wasHidden = grid.hidden;
    grid.hidden = false;
    const tracks = getComputedStyle(grid).gridTemplateColumns.split(" ").filter(function (t) { return /px$/.test(t); }).length;
    grid.hidden = wasHidden;
    return Math.max(1, tracks);
  }

  function formatCount(number) {
    return number >= 1000 ? (number / 1000).toFixed(1).replace(/\.0$/, "") + "k" : String(number);
  }

  // one student per person: everyone who made a project, plus teammates (their major comes from the team list)
  function groupByStudent(projects) {
    const map = new Map();
    function person(name) {
      if (!map.has(name)) map.set(name, { name: name, majors: [], teamMajor: "", projects: [] });
      return map.get(name);
    }
    for (const project of projects) {
      if (!project.creator) continue;
      const owner = person(project.creator);
      owner.projects.push(project);
      owner.majors.push(project.major);
      for (const member of project.team || []) {
        if (!member.name || member.name === project.creator) continue;
        const mate = person(member.name);
        mate.projects.push(project);
        if (member.major) mate.teamMajor = member.major;
      }
    }
    return [...map.values()].map(function (student) {
      const counts = {};
      student.majors.forEach(function (m) { counts[m] = (counts[m] || 0) + 1; });
      const best = student.projects.slice().sort(function (a, b) { return b.likes - a.likes; });
      return {
        name: student.name,
        major: Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; })[0] || student.teamMajor,
        count: student.projects.length,
        likes: student.projects.reduce(function (sum, p) { return sum + p.likes; }, 0),
        views: student.projects.reduce(function (sum, p) { return sum + (p.views || 0); }, 0),
        thumbnails: best.slice(0, 3).map(function (p) { return p.thumbnail; })
      };
    }).filter(function (student) { return student.major; });
  }

  function matches(student) {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const text = (student.name + " " + student.major).toLowerCase();
    return words.every(function (word) { return text.includes(word); }) &&
      (!major || student.major.toLowerCase() === major.toLowerCase());
  }

  function sorted(list) {
    const copy = list.slice();
    if (sort === "views") copy.sort(function (a, b) { return b.views - a.views; });
    else if (sort === "projects") copy.sort(function (a, b) { return b.count - a.count || b.likes - a.likes; });
    else if (sort === "name") copy.sort(function (a, b) { return a.name.localeCompare(b.name); });
    else copy.sort(function (a, b) { return b.likes - a.likes; });
    return copy;
  }

  function initials(name) {
    return name.trim().charAt(0).toUpperCase();
  }

  function card(student) {
    const node = $("student-card-template").content.cloneNode(true);
    const url = "profile.html?name=" + encodeURIComponent(student.name);
    const work = node.querySelector(".student-card__work");
    const tiles = Math.max(1, student.thumbnails.length);      // 1 project = one wide picture, 2 = two, 3 = three
    work.style.setProperty("--tiles", tiles);
    for (let i = 0; i < tiles; i++) {
      const tile = document.createElement("span");
      tile.className = "student-card__tile";
      if (student.thumbnails[i]) {
        const image = document.createElement("img");
        image.src = student.thumbnails[i];
        image.alt = "";
        image.loading = "lazy";
        image.onerror = function () { image.remove(); };
        tile.appendChild(image);
      }
      work.appendChild(tile);
    }
    const avatar = node.querySelector(".student-card__avatar");
    avatar.textContent = initials(student.name);                // textContent keeps names safe
    avatar.appendChild(avatarImage(student.name, student.photo));
    const name = node.querySelector(".js-name");
    name.textContent = student.name;
    name.href = url;
    node.querySelector(".js-major").textContent = student.major;
    node.querySelector(".js-projects").textContent = student.count;
    node.querySelector(".js-likes").textContent = formatCount(student.likes);
    node.querySelector(".js-views").textContent = formatCount(student.views);
    node.querySelector(".js-link").href = url;
    node.querySelector(".js-link-name").textContent = student.name;
    return node;
  }

  function saveToUrl() {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (major) params.set("major", major);
    if (sort !== "likes") params.set("sort", sort);
    const text = params.toString();
    history.replaceState(null, "", text ? "?" + text : window.location.pathname);
  }

  function render() {
    const results = sorted(students.filter(matches));
    const shown = results.slice(0, rows * columns());          // always whole rows, so the last row is full
    grid.textContent = "";
    shown.forEach(function (student) { grid.appendChild(card(student)); });
    grid.hidden = results.length === 0;
    $("no-results").hidden = results.length > 0;
    $("load-more-wrap").hidden = shown.length >= results.length;
    $("result-count").textContent = "Showing " + shown.length + " of " + results.length + (results.length === 1 ? " student" : " students");
    if (results.length === 0) $("no-results-text").textContent = "No students match " + (query ? "“" + query + "”" : major) + ".";
    const active = major ? 1 : 0;
    $("filter-count").textContent = active;
    $("filter-count").hidden = active === 0;
    $("major-select").value = major;
    saveToUrl();
  }

  function fillMajors() {
    const counts = new Map();
    students.forEach(function (s) { counts.set(s.major, (counts.get(s.major) || 0) + 1); });
    const select = $("major-select");
    select.length = 1;
    [...counts.keys()].sort(function (a, b) { return counts.get(b) - counts.get(a) || a.localeCompare(b); }).forEach(function (name) {
      const option = document.createElement("option");
      option.value = name;
      option.textContent = name + " (" + counts.get(name) + ")";
      select.appendChild(option);
    });
    const known = [...counts.keys()].find(function (name) { return name.toLowerCase() === major.toLowerCase(); });
    major = known || "";                                        // unknown major in the address: ignored
  }

  function setQuery(text, source) {
    query = text.trim();
    rows = ROWS;
    searchBoxes.forEach(function (box) { if (box !== source) box.value = text; });   // keep both search boxes the same
    render();
  }

  function showMessage(title, text, canRetry) {
    $("students-message-title").textContent = title;
    $("students-message-text").textContent = text;
    $("students-retry").hidden = !canRetry;
    $("students-message").hidden = false;
    [grid, $("load-more-wrap"), $("no-results")].forEach(function (el) { el.hidden = true; });
  }

  async function init() {
    $("students-message").hidden = true;
    try {
      const loaded = await Promise.all([loadProjects(), loadDirectory()]);
      students = groupByStudent(loaded[0]);
      const known = new Set(students.map(function (student) { return student.name.toLowerCase(); }));
      const photos = new Map();
      loaded[1].forEach(function (entry) { if (entry.name && entry.avatar) photos.set(entry.name.toLowerCase(), entry.avatar); });
      loaded[1].forEach(function (entry) {                       // signed-up students with no project yet
        if (!entry.name || known.has(entry.name.toLowerCase())) return;
        known.add(entry.name.toLowerCase());
        students.push({ name: entry.name, major: entry.major || "Undeclared", count: 0, likes: 0, views: 0, thumbnails: [] });
      });
      students.forEach(function (student) { student.photo = photos.get(student.name.toLowerCase()) || ""; });
      if (students.length === 0) { showMessage("No students yet.", "Please check back soon.", false); return; }
      const majors = new Set(students.map(function (s) { return s.major; }));
      $("students-sub").textContent = "Meet the people behind the work. " + students.length + " students from " + majors.size + " majors at LaGuardia.";
      fillMajors();
      render();
    } catch (error) {
      console.error(error);
      showMessage("Something went wrong.", "We couldn't load the students right now.", true);
    }
  }

  // start from the address, e.g. people.html?q=aisha&major=Nursing&sort=name
  const params = new URLSearchParams(window.location.search);
  query = (params.get("q") || "").trim();
  major = (params.get("major") || "").trim();
  sort = ["likes", "views", "projects", "name"].includes(params.get("sort")) ? params.get("sort") : "likes";
  searchBoxes.forEach(function (box) { box.value = query; });
  $("sort-select").value = sort;

  searchBoxes.forEach(function (box) { box.addEventListener("input", function () { setQuery(box.value, box); }); });
  $("sort-select").addEventListener("change", function (event) { sort = event.target.value; rows = ROWS; render(); });
  $("major-select").addEventListener("change", function (event) { major = event.target.value; rows = ROWS; render(); });
  $("load-more").addEventListener("click", function () { rows += ROWS; render(); });
  $("filter-reset").addEventListener("click", function () { major = ""; rows = ROWS; render(); });
  $("clear-filters").addEventListener("click", function () { query = ""; major = ""; searchBoxes.forEach(function (b) { b.value = ""; }); rows = ROWS; render(); });
  $("students-retry").addEventListener("click", init);
  const toggle = $("filter-toggle");
  const panel = $("filter-panel");
  toggle.addEventListener("click", function () {
    panel.hidden = !panel.hidden;
    toggle.setAttribute("aria-expanded", String(!panel.hidden));
  });
  if (major) { panel.hidden = false; toggle.setAttribute("aria-expanded", "true"); }

  let resizeTimer = 0;
  window.addEventListener("resize", function () {              // a different number of columns means a different number of cards
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { if (students.length) render(); }, 150);
  });

  init();
})();
