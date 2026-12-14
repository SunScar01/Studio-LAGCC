// Comments. Signed-in (cloud) accounts post to Firestore so everyone sees them.
// Demo accounts, or a site without the database set up, keep comments in this browser only.
// Needs data.js (cloudUid, fsWhere, setRemoteLike, setLocalFlag) loaded first.
const COMMENTS_KEY = "lagccStudioComments";
const COMMENT_LIKES_KEY = "lagccStudioCommentLikes";

function readAllComments() {
  try {
    const parsed = JSON.parse(localStorage.getItem(COMMENTS_KEY) || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    return {};                                   // storage blocked or the saved text is broken
  }
}

function getSavedComments(projectId) {
  const list = readAllComments()[projectId];
  return Array.isArray(list) ? list : [];
}

// One key per comment (comment ids repeat between projects, this does not)
function commentKey(projectId, comment) {
  return projectId + "~" + comment.id;
}

// The shared comments of one project, and how many likes each comment has
async function loadSharedComments(projectId) {
  const uid = cloudUid();
  const results = await Promise.all([
    fsWhere("comments", "projectId", projectId),
    fsWhere("commentLikes", "projectId", projectId, ["commentId", "uid"])
  ]);
  const shared = { comments: [], likeCounts: {}, mine: new Set() };
  shared.comments = results[0].map(function (doc) {
    return { id: doc.id, author: doc.author || "Student", text: doc.text || "", date: doc.date || "", createdAt: doc.createdAt || "", uid: doc.uid || "", shared: true };
  }).sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });   // newest first
  results[1].forEach(function (doc) {
    shared.likeCounts[doc.commentId] = (shared.likeCounts[doc.commentId] || 0) + 1;
    if (uid && doc.uid === uid) shared.mine.add(doc.commentId);
  });
  if (!uid) {                                    // likes made in this browser
    readKeyList(COMMENT_LIKES_KEY).forEach(function (key) {
      shared.mine.add(key);
      shared.likeCounts[key] = (shared.likeCounts[key] || 0) + 1;
    });
  }
  return shared;
}

async function setCommentLike(projectId, key, on) {
  if (!cloudUid()) return setLocalFlag(COMMENT_LIKES_KEY, key, on);
  return setRemoteLike("commentLikes", { commentId: key, projectId: projectId }, key, on);
}

// Returns the new comment, or null if it could not be saved
async function addComment(projectId, author, text) {
  const now = new Date().toISOString();
  if (cloudUid()) {
    try {
      const link = await getRemoteDb();
      if (link) {
        const data = { projectId: projectId, uid: link.uid, author: author, text: text, date: now.slice(0, 10), createdAt: now };
        const ref = await link.db.collection("comments").add(data);
        socialPromise = null;
        return { id: ref.id, author: author, text: text, date: data.date, createdAt: now, uid: link.uid, shared: true };
      }
    } catch (error) {
      console.error(error);                      // for example the Firestore rules are not set up yet
    }
  }
  const all = readAllComments();
  const comment = { id: "local-" + Date.now(), author: author, text: text, date: now.slice(0, 10) };
  all[projectId] = getSavedComments(projectId).concat(comment);
  try {
    localStorage.setItem(COMMENTS_KEY, JSON.stringify(all));
  } catch (error) {
    console.error(error);
    return null;
  }
  return comment;
}

// Deletes one of your own shared comments
async function deleteComment(id) {
  try {
    const link = await getRemoteDb();
    if (!link) return false;
    await link.db.collection("comments").doc(id).delete();
    socialPromise = null;
    return true;
  } catch (error) {
    console.error(error);
    return false;
  }
}
