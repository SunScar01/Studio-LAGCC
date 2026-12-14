// Projects come from data/projects.json plus the ones submitted in this browser.
// Submitted projects are saved in localStorage only (a demo, there is no server),
// so nobody else can see them.
const SUBMISSIONS_KEY = "lagccStudioSubmissions";

function getSubmissions() {
  try {
    const list = JSON.parse(localStorage.getItem(SUBMISSIONS_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch (error) {
    return [];                                   // storage blocked or the saved text is broken
  }
}

// Returns true if saved, false if the browser refused (for example, storage is full)
function addSubmission(project) {
  try {
    localStorage.setItem(SUBMISSIONS_KEY, JSON.stringify([project].concat(getSubmissions())));
    return true;
  } catch (error) {
    console.error(error);
    return false;
  }
}

function saveSubmissions(list) {
  try {
    localStorage.setItem(SUBMISSIONS_KEY, JSON.stringify(list));
    return true;
  } catch (error) {
    console.error(error);
    return false;
  }
}

// Changes some fields of one submitted project. Returns false if it isn't there or the browser refused.
function updateSubmission(id, changes) {
  const list = getSubmissions();
  const index = list.findIndex(function (project) { return project.id === id; });
  if (index === -1) return false;
  list[index] = Object.assign({}, list[index], changes);
  return saveSubmissions(list);
}

// Deletes one submitted project (and your save of it). Only submitted ones can go: the sample projects are part of the site.
function removeSubmission(id) {
  const list = getSubmissions();
  const next = list.filter(function (project) { return project.id !== id; });
  if (next.length === list.length) return false;
  try {
    const saved = JSON.parse(localStorage.getItem("lagccStudioBookmarks") || "[]");
    if (Array.isArray(saved)) localStorage.setItem("lagccStudioBookmarks", JSON.stringify(saved.filter(function (item) { return item !== id; })));
  } catch (error) {
    console.error(error);                        // the project is still deleted, only the old save is left behind
  }
  return saveSubmissions(next);
}

// You can edit or delete only projects you submitted with your own account
function isOwnProject(project, user) {
  if (!project || !project.submitted || !user || !project.creatorEmail || !user.email) return false;
  return project.creatorEmail.toLowerCase() === user.email.toLowerCase();
}

// Likes. Only the ids you liked are stored, in this browser. Your own like adds 1 to the count.
const LIKES_KEY = "lagccStudioLikes";

function getLikes() {
  try {
    const list = JSON.parse(localStorage.getItem(LIKES_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch (error) {
    return [];                                   // storage blocked or the saved text is broken
  }
}

function isLiked(id) {
  return getLikes().includes(id);
}

// Likes or unlikes, and returns the new state (true = liked)
function toggleLike(id) {
  const list = getLikes();
  const wasLiked = list.includes(id);
  const next = wasLiked ? list.filter(function (item) { return item !== id; }) : list.concat(id);
  try {
    localStorage.setItem(LIKES_KEY, JSON.stringify(next));
  } catch (error) {
    console.error(error);
    return wasLiked;                             // could not save, so nothing changed
  }
  return !wasLiked;
}

async function loadProjects() {
  const response = await fetch("data/projects.json");

  if (!response.ok) {
    throw new Error("Could not load projects");
  }

  const projects = await response.json();
  const liked = getLikes();
  for (const project of projects) {
    if (liked.includes(project.id)) project.likes += 1;      // your own like
  }
  return getSubmissions().concat(projects);      // newest submissions first
}
