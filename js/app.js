function showMessage(title, text, canRetry) {
  document.getElementById("gallery-message-title").textContent = title;
  document.getElementById("gallery-message-text").textContent = text;
  document.getElementById("gallery-retry").hidden = !canRetry;
  const hero = document.getElementById("hero");
  if (hero) hero.hidden = true;        // the message replaces the whole page
  document.getElementById("projects").hidden = true;
  document.getElementById("gallery-message").hidden = false;
}

function hideMessage() {
  document.getElementById("gallery-message").hidden = true;
  const heroBack = document.getElementById("hero");
  if (heroBack) heroBack.hidden = false;
  document.getElementById("projects").hidden = false;
}

let allProjects = [];
let currentCategory = "All";
let currentQuery = "";
let currentMajor = "";
let currentTool = "";
let currentSort = "likes";
const PAGE_SIZE = 8;                                             // first screen
const SCROLL_BATCH = 4;                                          // cards added each time the page end comes into view
const SCROLL_DELAY = 600;                                        // ms between batches, so the page fills slowly
let loadingMore = false;
let visibleCount = PAGE_SIZE;
let hasScrolledToResults = false;

// Loads a few more cards each time the end of the grid scrolls into view, with a pause between batches
function setupInfiniteScroll() {
  const wrap = document.getElementById("load-more-wrap");
  if (!("IntersectionObserver" in window)) return;               // the Load More button stays
  document.getElementById("load-more").hidden = true;
  const spinner = document.getElementById("scroll-loading");

  const observer = new IntersectionObserver(function (entries) {
    const pastIt = entries[0].boundingClientRect.top < 0;        // scrolled beyond the grid end: keep filling, slowly
    if (!(entries[0].isIntersecting || pastIt) || loadingMore || wrap.hidden) return;
    loadingMore = true;
    spinner.hidden = false;
    setTimeout(function () {
      visibleCount += SCROLL_BATCH;
      updateGallery(true);
      spinner.hidden = true;
      loadingMore = false;
      observer.unobserve(wrap);                                  // observe again: if the end is still on screen it loads the next batch
      if (!wrap.hidden) observer.observe(wrap);
    }, SCROLL_DELAY);
  }, { rootMargin: "0px 0px 500px 0px" });
  observer.observe(wrap);
}

// Fills the Tool and Major dropdowns from the projects, most used first, with how many projects use each
function fillSelect(select, values, current) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) || 0) + 1);
  const names = [...counts.keys()].sort(function (a, b) { return counts.get(b) - counts.get(a) || a.localeCompare(b); });
  select.length = 1;                                              // keep the "All ..." option
  for (const name of names) {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name + " (" + counts.get(name) + ")";
    select.appendChild(option);
  }
  const match = names.find(function (name) { return name.toLowerCase() === current.toLowerCase(); });
  select.value = match || "";
  return match || "";                                             // unknown value in the address: ignored
}

function fillFilterMenus(projects) {
  const toolSelect = document.getElementById("tool-select");
  const majorSelect = document.getElementById("major-select");
  if (!toolSelect || !majorSelect) return;
  currentTool = fillSelect(toolSelect, projects.flatMap(function (p) { return p.tools || []; }), currentTool);
  currentMajor = fillSelect(majorSelect, projects.map(function (p) { return p.major; }), currentMajor);
}

function updateFilterButton() {
  const count = document.getElementById("filter-count");
  if (!count) return;
  const active = (currentTool ? 1 : 0) + (currentMajor ? 1 : 0);
  count.textContent = active;
  count.hidden = active === 0;
}

// Students who match the search (people with an account, even before their first project) show above the projects
let peopleList = [];
function showPeople() {
  const grid = document.getElementById("project-grid");
  let strip = document.getElementById("people-strip");
  if (!strip) {
    strip = document.createElement("div");
    strip.id = "people-strip";
    strip.className = "people-strip";
    grid.parentNode.insertBefore(strip, grid);
  }
  const words = currentQuery.toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length === 0 ? [] : peopleList.filter(function (entry) {
    const text = ((entry.name || "") + " " + (entry.major || "")).toLowerCase();
    return words.every(function (word) { return text.includes(word); });
  }).slice(0, 6);
  strip.textContent = "";
  strip.hidden = found.length === 0;
  if (!found.length) return 0;
  const title = document.createElement("p");
  title.className = "people-strip__title";
  title.textContent = "Students";
  strip.appendChild(title);
  found.forEach(function (entry) {
    const link = document.createElement("a");
    link.className = "people-chip";
    link.href = "profile.html?name=" + encodeURIComponent(entry.name);
    const dot = document.createElement("span");
    dot.className = "people-chip__avatar";
    dot.textContent = entry.name.charAt(0).toUpperCase();
    dot.appendChild(avatarImage(entry.name, entry.avatar));
    const text = document.createElement("span");
    const name = document.createElement("strong");
    name.textContent = entry.name;
    const major = document.createElement("small");
    major.textContent = entry.major || "Student";
    text.appendChild(name);
    text.appendChild(major);
    link.appendChild(dot);
    link.appendChild(text);
    strip.appendChild(link);
  });
  return found.length;
}

function updateGallery(append) {
  const grid = document.getElementById("project-grid");
  const results = sortProjects(filterProjects(allProjects, currentCategory, currentQuery, currentMajor, currentTool), currentSort);
  const shown = results.slice(0, visibleCount);                  // scrolling to the end raises visibleCount
  const alreadyShown = append ? grid.children.length : 0;

  renderProjects(shown.slice(alreadyShown), grid, Boolean(append));
  grid.hidden = results.length === 0;
  document.getElementById("no-results").hidden = results.length > 0;
  document.getElementById("load-more-wrap").hidden = results.length === 0 || shown.length >= results.length;
  document.getElementById("result-count").textContent =
    "Showing " + shown.length + " of " + results.length + (results.length === 1 ? " project" : " projects");

  document.getElementById("major-filter").hidden = currentMajor === "";
  document.getElementById("major-name").textContent = currentMajor;

  if (results.length === 0) {
    const what = currentQuery ? "\u201c" + currentQuery + "\u201d" : (currentTool || currentMajor || currentCategory);
    document.getElementById("no-results-text").textContent = "No projects match " + what + ".";
  }

  const people = showPeople();
  if (results.length === 0 && people > 0) document.getElementById("no-results-text").textContent = "No projects match \u201c" + currentQuery + "\u201d, but the students above do.";
  updateFilterButton();
  const majorBox = document.getElementById("major-select");
  if (majorBox) majorBox.value = currentMajor;
  saveToUrl();
}

function saveToUrl() {
  const params = new URLSearchParams();
  if (currentCategory !== "All") params.set("category", currentCategory);
  if (currentQuery) params.set("q", currentQuery);
  if (currentMajor) params.set("major", currentMajor);
  if (currentTool) params.set("tool", currentTool);
  const text = params.toString();
  history.replaceState(null, "", text ? "?" + text : window.location.pathname);   // refresh keeps the filters
}

function setCategory(category) {
  currentCategory = category;
  visibleCount = PAGE_SIZE;                                      // a new filter starts from the first page
  for (const chip of document.querySelectorAll(".chip")) {
    chip.setAttribute("aria-pressed", chip.dataset.category === category ? "true" : "false");
  }
}

// On wide screens the header stays at the top while you scroll (see components.css), so the search box stays in view
function stickyHeader() {
  return window.matchMedia("(min-width: 900px)").matches;
}

// The search bar is in the header, so bring the results into view (only if they are further down)
function scrollToResults() {
  const section = document.getElementById("projects");
  if (!section || section.getBoundingClientRect().top < 120) return;
  section.scrollIntoView({ block: "start", behavior: "instant" });                    // instant: the grid changes with every key, so a smooth scroll keeps getting cut off
}

function currentToolFromUrl() { return new URLSearchParams(window.location.search).get("tool"); }
function currentMajorFromUrl() { return new URLSearchParams(window.location.search).get("major"); }

function setupFilters() {
  const search = document.getElementById("site-search");

  for (const chip of document.querySelectorAll(".chip")) {
    chip.addEventListener("click", function () {
      setCategory(chip.dataset.category);
      updateGallery();
    });
  }

  search.addEventListener("input", function () {
    currentQuery = search.value.trim();
    visibleCount = PAGE_SIZE;
    updateGallery();
    if (currentQuery && stickyHeader()) scrollToResults();      // phones: wait for Enter, or the page jumps back to the box
  });
  // phones: the header search is in the menu, so the Featured section has its own search box that drives the same one
  const phoneSearch = document.getElementById("featured-search");
  if (phoneSearch) {
    phoneSearch.addEventListener("input", function () {
      search.value = phoneSearch.value;
      search.dispatchEvent(new Event("input"));
    });
    search.addEventListener("input", function () { if (phoneSearch.value !== search.value) phoneSearch.value = search.value; });
  }
  search.addEventListener("keydown", function (event) {
    if (event.key !== "Enter" || !currentQuery) return;
    scrollToResults();
    if (!stickyHeader()) search.blur();                         // closes the phone keyboard so the results show
  });

  document.getElementById("sort-select").addEventListener("change", function (event) {
    currentSort = event.target.value;
    visibleCount = PAGE_SIZE;
    updateGallery();
  });

  // Fallback button (browsers without IntersectionObserver)
  document.getElementById("load-more").addEventListener("click", function () {
    visibleCount += PAGE_SIZE;
    updateGallery();
  });

  setupInfiniteScroll();

  const toolSelect = document.getElementById("tool-select");     // only on the collections page
  if (toolSelect) {
    toolSelect.addEventListener("change", function () {
      currentTool = toolSelect.value;
      visibleCount = PAGE_SIZE;
      updateGallery();
    });
  }

  const majorSelect = document.getElementById("major-select");
  const toggle = document.getElementById("filter-toggle");
  if (majorSelect && toggle) {
    const panel = document.getElementById("filter-panel");
    toggle.addEventListener("click", function () {
      const open = panel.hidden;
      panel.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
    });
    majorSelect.addEventListener("change", function () {
      currentMajor = majorSelect.value;
      visibleCount = PAGE_SIZE;
      updateGallery();
    });
    document.getElementById("filter-reset").addEventListener("click", function () {
      currentTool = "";
      currentMajor = "";
      toolSelect.value = "";
      visibleCount = PAGE_SIZE;
      updateGallery();
    });
    if (currentToolFromUrl() || currentMajorFromUrl()) { panel.hidden = false; toggle.setAttribute("aria-expanded", "true"); }
  }

  document.getElementById("major-clear").addEventListener("click", function () {
    currentMajor = "";
    visibleCount = PAGE_SIZE;
    updateGallery();
  });

  document.getElementById("clear-filters").addEventListener("click", function () {
    search.value = "";
    if (document.getElementById("featured-search")) document.getElementById("featured-search").value = "";
    currentQuery = "";
    currentMajor = "";
    currentTool = "";
    if (toolSelect) toolSelect.value = "";
    setCategory("All");
    updateGallery();
  });

  // start from the address, e.g. index.html?category=Finance&q=graph
  const params = new URLSearchParams(window.location.search);
  const wanted = params.get("category") || "All";
  const known = [...document.querySelectorAll(".chip")].some(function (chip) {
    return chip.dataset.category === wanted;
  });
  setCategory(known ? wanted : "All");
  currentQuery = (params.get("q") || "").trim();
  currentMajor = (params.get("major") || "").trim();
  currentTool = (params.get("tool") || "").trim();
  search.value = currentQuery;
  const phoneBox = document.getElementById("featured-search");
  if (phoneBox) phoneBox.value = currentQuery;
}

async function init() {
  hideMessage();

  try {
    const projects = await loadProjects();

    if (!Array.isArray(projects) || projects.length === 0) {
      showMessage("No projects found.", "Please check back soon.", false);
      return;
    }

    allProjects = projects;
    loadDirectory().then(function (list) { peopleList = list; updateGallery(); });     // accounts with no project yet
    fillFilterMenus(projects);
    updateGallery();

    if (window.location.search && !hasScrolledToResults) {       // arrived from the menu or a search: show the results, not the hero
      hasScrolledToResults = true;
      document.getElementById("projects").scrollIntoView();
    }
  } catch (error) {
    console.error(error);
    showMessage("Something went wrong.", "We couldn't load the projects right now.", true);
  }
}

document.getElementById("gallery-retry").addEventListener("click", init);

setupFilters();
init();
