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

function saveLocal(project) {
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

// ---- Shared projects. Signed-in (cloud) accounts publish to Firestore so everyone can see their projects.
// Everyone else, or when Firestore is not set up, keeps projects in this browser only.
let remotePromise = null;

async function remoteConfig() {
  if (!window.FIREBASE_CONFIG && typeof loadScript === "function") {
    try { await loadScript("js/firebase-config.js"); } catch (error) { return null; }
  }
  const config = window.FIREBASE_CONFIG;
  return config && config.apiKey && config.apiKey.indexOf("PASTE") !== 0 && config.projectId ? config : null;
}

// Firestore sends every value tagged with its type, for example { stringValue: "hi" }
function fsValue(value) {
  if ("stringValue" in value) return value.stringValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return value.doubleValue;
  if ("booleanValue" in value) return value.booleanValue;
  if ("timestampValue" in value) return value.timestampValue;
  if ("arrayValue" in value) return (value.arrayValue.values || []).map(fsValue);
  if ("mapValue" in value) return fsFields(value.mapValue.fields || {});
  return null;
}

function fsFields(fields) {
  const result = {};
  Object.keys(fields).forEach(function (key) { result[key] = fsValue(fields[key]); });
  return result;
}

// Reading is public, so a plain request is enough (no Firebase scripts to download)
function loadRemoteProjects() {
  if (!remotePromise) {
    remotePromise = (async function () {
      const found = [];
      try {
        const config = await remoteConfig();
        if (!config) return found;
        let token = "";
        for (let page = 0; page < 3; page++) {
          const url = "https://firestore.googleapis.com/v1/projects/" + config.projectId + "/databases/(default)/documents/projects?pageSize=100&key=" +
            encodeURIComponent(config.apiKey) + (token ? "&pageToken=" + encodeURIComponent(token) : "");
          const controller = new AbortController();
          const timer = setTimeout(function () { controller.abort(); }, 4000);
          const response = await fetch(url, { signal: controller.signal });
          clearTimeout(timer);
          if (!response.ok) return found;                 // 403: rules not set yet. 404: no database yet.
          const data = await response.json();
          (data.documents || []).forEach(function (doc) { found.push(fsFields(doc.fields || {})); });
          token = data.nextPageToken || "";
          if (!token) break;
        }
      } catch (error) {
        console.error(error);                             // offline or blocked: the site still works with local projects
      }
      return found;
    })();
  }
  return remotePromise;
}

// The database plus who is signed in, or null when cloud accounts are not available
async function getRemoteDb() {
  const db = await loadDb();
  if (!db) return null;
  const auth = firebase.auth();
  const current = await new Promise(function (resolve) {
    const stop = auth.onAuthStateChanged(function (person) { stop(); resolve(person); });
  });
  return current ? { db: db, uid: current.uid } : null;
}

// Saves a new project. Gives back "remote" (shared), "local" (this browser only) or false (could not save).
async function addSubmission(project) {
  const user = getUser();
  if (user && user.cloud) {
    try {
      const link = await getRemoteDb();
      if (link) {
        const doc = Object.assign({}, project, { ownerUid: link.uid });
        delete doc.creatorEmail;                          // other people can read shared projects, so no email goes with them
        await link.db.collection("projects").doc(project.id).set(doc);
        remotePromise = null;
        return "remote";
      }
    } catch (error) {
      console.error(error);                               // for example the Firestore rules are not set up yet
    }
  }
  return saveLocal(project) ? "local" : false;
}

// Changes some fields of one of your projects. Returns true or false.
async function updateSubmission(id, changes) {
  const list = getSubmissions();
  const index = list.findIndex(function (project) { return project.id === id; });
  if (index >= 0) {
    list[index] = Object.assign({}, list[index], changes);
    return saveSubmissions(list);
  }
  try {
    const link = await getRemoteDb();
    if (!link) return false;
    await link.db.collection("projects").doc(id).update(changes);
    remotePromise = null;
    return true;
  } catch (error) {
    console.error(error);
    return false;
  }
}

function forgetSave(id) {
  try {
    const saved = JSON.parse(localStorage.getItem("lagccStudioBookmarks") || "[]");
    if (Array.isArray(saved)) localStorage.setItem("lagccStudioBookmarks", JSON.stringify(saved.filter(function (item) { return item !== id; })));
  } catch (error) {
    console.error(error);                                 // the project is still deleted, only the old save is left behind
  }
}

// Deletes one of your projects (and your save of it). The sample projects are part of the site, so they can't go.
async function removeSubmission(id) {
  const list = getSubmissions();
  const next = list.filter(function (project) { return project.id !== id; });
  if (next.length !== list.length) {
    forgetSave(id);
    return saveSubmissions(next);
  }
  try {
    const link = await getRemoteDb();
    if (!link) return false;
    await link.db.collection("projects").doc(id).delete();
    remotePromise = null;
    forgetSave(id);
    return true;
  } catch (error) {
    console.error(error);
    return false;
  }
}

// You can edit or delete only your own projects
function isOwnProject(project, user) {
  if (!project || !project.submitted || !user) return false;
  if (project.ownerUid) return Boolean(user.uid) && project.ownerUid === user.uid;
  if (!project.creatorEmail || !user.email) return false;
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
  const remote = (await loadRemoteProjects()).map(function (project) { return Object.assign({ likes: 0, views: 0, comments: [], images: [] }, project, { submitted: true }); });
  remote.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || String(b.id).localeCompare(String(a.id)); });
  const remoteIds = new Set(remote.map(function (project) { return project.id; }));
  const local = getSubmissions().filter(function (project) { return !remoteIds.has(project.id); });
  const liked = getLikes();
  for (const project of projects.concat(remote)) {
    if (liked.includes(project.id)) project.likes += 1;      // your own like
  }
  return local.concat(remote, projects);         // newest submissions first
}
