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

async function loadProjects() {
  const response = await fetch("data/projects.json");

  if (!response.ok) {
    throw new Error("Could not load projects");
  }

  const projects = await response.json();
  return getSubmissions().concat(projects);      // newest submissions first
}
