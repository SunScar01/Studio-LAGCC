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
