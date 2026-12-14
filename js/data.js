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

// ---- Shared likes and comments (Firestore). Reading is public, so plain requests are enough.
function cloudUid() {
  const user = getUser();
  return user && user.cloud && user.uid ? user.uid : "";
}

async function fsFetch(path, options) {
  const config = await remoteConfig();
  if (!config) return null;
  const controller = new AbortController();
  const timer = setTimeout(function () { controller.abort(); }, 4000);
  try {
    const url = "https://firestore.googleapis.com/v1/projects/" + config.projectId + "/databases/(default)/documents" + path +
      (path.indexOf("?") >= 0 ? "&" : "?") + "key=" + encodeURIComponent(config.apiKey);
    const response = await fetch(url, Object.assign({ signal: controller.signal }, options || {}));
    return response.ok ? await response.json() : null;      // 403: rules not set yet. 404: no database yet.
  } catch (error) {
    console.error(error);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function fsDoc(doc) {
  return Object.assign(fsFields(doc.fields || {}), { id: doc.name.split("/").pop() });
}

// Every document of a collection (only the fields named in mask)
async function fsList(collection, mask) {
  const found = [];
  let token = "";
  for (let page = 0; page < 5; page++) {
    const path = "/" + collection + "?pageSize=300" + mask.map(function (name) { return "&mask.fieldPaths=" + name; }).join("") +
      (token ? "&pageToken=" + encodeURIComponent(token) : "");
    const data = await fsFetch(path);
    if (!data) break;
    (data.documents || []).forEach(function (doc) { found.push(fsDoc(doc)); });
    token = data.nextPageToken || "";
    if (!token) break;
  }
  return found;
}

// The documents of a collection where one field equals a value
async function fsWhere(collection, field, value, mask) {
  const query = { from: [{ collectionId: collection }], where: { fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: { stringValue: value } } }, limit: 500 };
  if (mask) query.select = { fields: mask.map(function (name) { return { fieldPath: name }; }) };
  const data = await fsFetch(":runQuery", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ structuredQuery: query }) });
  return (Array.isArray(data) ? data : []).filter(function (row) { return row.document; }).map(function (row) { return fsDoc(row.document); });
}

// Like and comment totals for every project, plus which projects you liked (cloud accounts)
let socialPromise = null;
function loadSocial() {
  if (!socialPromise) {
    socialPromise = (async function () {
      const social = { likes: {}, comments: {}, mine: new Set() };
      const uid = cloudUid();
      const results = await Promise.all([
        fsList("likes", ["projectId"]),
        fsList("comments", ["projectId"]),
        uid ? fsWhere("likes", "uid", uid, ["projectId"]) : Promise.resolve([])
      ]);
      results[0].forEach(function (doc) { social.likes[doc.projectId] = (social.likes[doc.projectId] || 0) + 1; });
      results[1].forEach(function (doc) { social.comments[doc.projectId] = (social.comments[doc.projectId] || 0) + 1; });
      results[2].forEach(function (doc) { social.mine.add(doc.projectId); });
      return social;
    })();
  }
  return socialPromise;
}

function commentCount(project) {
  return (project.comments || []).length + (project.remoteComments || 0);
}

// Likes in this browser (demo accounts, or when the database is not set up): only the ids you liked are stored.
const LIKES_KEY = "lagccStudioLikes";

function readKeyList(key) {
  try {
    const list = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(list) ? list : [];
  } catch (error) {
    return [];                                   // storage blocked or the saved text is broken
  }
}

function getLikes() {
  return readKeyList(LIKES_KEY);
}

function setLocalFlag(key, id, on) {
  const list = readKeyList(key).filter(function (item) { return item !== id; });
  try {
    localStorage.setItem(key, JSON.stringify(on ? list.concat(id) : list));
    return true;
  } catch (error) {
    console.error(error);
    return false;                                // could not save, so nothing changed
  }
}

// Writes one like document (cloud accounts). The id is "<thing>_<uid>", so nobody can like twice.
async function setRemoteLike(collection, fields, key, on) {
  try {
    const link = await getRemoteDb();
    if (!link) return false;
    const ref = link.db.collection(collection).doc(key + "_" + link.uid);
    if (on) await ref.set(Object.assign({ uid: link.uid, date: new Date().toISOString() }, fields));
    else await ref.delete();
    socialPromise = null;
    return true;
  } catch (error) {
    console.error(error);                        // for example the Firestore rules are not set up yet
    return false;
  }
}

// Likes or unlikes a project. Returns true if it was saved.
async function setLike(project, on) {
  if (!cloudUid()) return setLocalFlag(LIKES_KEY, project.id, on);
  return setRemoteLike("likes", { projectId: project.id }, project.id, on);
}

// ---- Follow. Students are followed by name, because most students in the gallery do not have accounts.
const FOLLOW_KEY = "lagccStudioFollowing";

function followKey(name) {
  return String(name || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

// Follower totals for everyone, and who you follow
let followPromise = null;
function loadFollows() {
  if (!followPromise) {
    followPromise = (async function () {
      const follows = { counts: {}, mine: new Set() };
      const uid = cloudUid();
      const results = await Promise.all([
        fsList("follows", ["key"]),
        uid ? fsWhere("follows", "uid", uid, ["key"]) : Promise.resolve([])
      ]);
      results[0].forEach(function (doc) { follows.counts[doc.key] = (follows.counts[doc.key] || 0) + 1; });
      results[1].forEach(function (doc) { follows.mine.add(doc.key); });
      if (!uid) {                                  // follows made in this browser
        readKeyList(FOLLOW_KEY).forEach(function (name) {
          const key = followKey(name);
          follows.mine.add(key);
          follows.counts[key] = (follows.counts[key] || 0) + 1;
        });
      }
      return follows;
    })();
  }
  return followPromise;
}

// Follows or unfollows a student. Returns true if it was saved.
async function setFollow(name, on) {
  followPromise = null;
  if (!cloudUid()) return setLocalFlag(FOLLOW_KEY, name, on);
  return setRemoteLike("follows", { key: followKey(name), name: name }, followKey(name), on);
}

// True when this student is the signed-in person (you can't follow yourself)
function isMe(name) {
  const user = getUser();
  return Boolean(user && user.name && followKey(user.name) === followKey(name));
}

// The picture for a demo student (assets/avatars/<name>.svg). Gives back an <img> that removes itself when there is no picture,
// so the letter underneath shows instead.
// A few demo students have a real animal photo (assets/avatars/<name>.jpg) instead of a drawing.
const PHOTO_AVATARS = ["beth", "joy", "omar-k", "grace", "leo", "dev", "layla", "hassan", "priya", "tariq"];

function avatarImage(name, photo) {
  const image = document.createElement("img");
  image.className = "avatar-photo";
  image.alt = "";
  image.loading = "lazy";
  image.onerror = function () { image.remove(); };
  if (typeof photo === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(photo)) {   // a photo the student chose
    image.src = photo;
    return image;
  }
  const key = followKey(name);
  image.src = "assets/avatars/" + key + (PHOTO_AVATARS.indexOf(key) >= 0 ? ".jpg" : ".svg");
  return image;
}

// Everyone who has an account, so students without a project can be found too
let directoryPromise = null;
function loadDirectory() {
  if (!directoryPromise) directoryPromise = fsList("students", ["name", "major", "avatar"]);
  return directoryPromise;
}

async function loadProjects() {
  const response = await fetch("data/projects.json");

  if (!response.ok) {
    throw new Error("Could not load projects");
  }

  const projects = await response.json();
  const loaded = await Promise.all([loadRemoteProjects(), loadSocial()]);
  const social = loaded[1];
  const remote = loaded[0].map(function (project) { return Object.assign({ likes: 0, views: 0, comments: [], images: [] }, project, { submitted: true }); });
  remote.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || String(b.id).localeCompare(String(a.id)); });
  const remoteIds = new Set(remote.map(function (project) { return project.id; }));
  const local = getSubmissions().filter(function (project) { return !remoteIds.has(project.id); });
  const cloud = Boolean(cloudUid());
  const savedLikes = getLikes();
  const everything = local.concat(remote, projects);   // newest submissions first
  for (const project of everything) {
    project.likes = (project.likes || 0) + (social.likes[project.id] || 0);
    project.remoteComments = social.comments[project.id] || 0;
    project.liked = cloud ? social.mine.has(project.id) : savedLikes.includes(project.id);
    if (!cloud && project.liked) project.likes += 1;   // your own like in this browser
  }
  return everything;
}
