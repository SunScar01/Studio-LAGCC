function getStudentName() {
  return new URLSearchParams(window.location.search).get("name");
}

function showProfileMessage(title, text, canRetry) {
  document.getElementById("profile-message-title").textContent = title;
  document.getElementById("profile-message-text").textContent = text;
  document.getElementById("profile-retry").hidden = !canRetry;
  document.getElementById("profile").hidden = true;       // the message replaces the page content
  document.getElementById("profile-message").hidden = false;
}

function hideProfileMessage() {
  document.getElementById("profile-message").hidden = true;
  document.getElementById("profile").hidden = false;
}

// Projects / views / likes totals for the stats row
function fillStats(prefix, projects) {
  const sum = function (key) { return projects.reduce(function (total, project) { return total + (project[key] || 0); }, 0); };
  document.getElementById(prefix + "-stat-projects").textContent = projects.length;
  document.getElementById(prefix + "-stat-views").textContent = formatCount(sum("views"));
  document.getElementById(prefix + "-stat-likes").textContent = formatCount(sum("likes"));
}

// Follow button and the followers count
async function setupFollow(name) {
  const follows = await loadFollows();
  const key = followKey(name);
  const button = document.getElementById("profile-follow");
  const total = document.getElementById("profile-stat-followers");
  function paint() {
    const on = follows.mine.has(key);
    button.setAttribute("aria-pressed", String(on));
    button.textContent = on ? "Following" : "Follow";
    total.textContent = formatCount(follows.counts[key] || 0);
  }
  paint();
  button.hidden = isMe(name);
  button.addEventListener("click", async function () {
    if (!requireLogin("follow students")) return;
    const on = !follows.mine.has(key);
    function change(state) {
      if (state) { follows.mine.add(key); follows.counts[key] = (follows.counts[key] || 0) + 1; }
      else { follows.mine.delete(key); follows.counts[key] = Math.max(0, (follows.counts[key] || 0) - 1); }
      paint();
    }
    change(on);                                    // show it right away, undo it if saving fails
    if (!(await setFollow(name, on))) {
      change(!on);
      showToast("Couldn't save that. Try again.");
    }
  });
}

async function initProfile() {
  hideProfileMessage();

  const name = getStudentName();
  if (!name) {
    showProfileMessage("Student not found.", "That profile link is not valid.", false);
    return;
  }

  try {
    const allProjects = await loadProjects();
    // projects this student made, then projects they were a teammate on
    const owned = allProjects.filter(function (project) { return project.creator === name; });
    const joined = allProjects.filter(function (project) {
      return project.creator !== name && (project.team || []).some(function (member) { return member.name === name; });
    });
    const projects = owned.concat(joined);

    const directory = await loadDirectory();
    const account = directory.find(function (entry) { return entry.name && entry.name.toLowerCase() === name.toLowerCase(); }) || null;
    let listed = null;                                    // a signed-up student with no project yet
    if (projects.length === 0) {
      listed = account;
      if (!listed) {
        showProfileMessage("Student not found.", "We couldn't find a student with that name.", false);
        return;
      }
    }

    const isCreator = owned.length > 0;
    const me = isCreator || listed ? null : joined[0].team.find(function (member) { return member.name === name; });
    const major = listed ? (listed.major || "Undeclared") : isCreator ? owned[0].major : (me && me.major) || "";
    const email = listed ? "" : isCreator ? owned[0].creatorEmail : me && me.email;

    document.title = name + " | LAGCC STUDIO";
    document.getElementById("crumb-name").textContent = name;
    const avatar = document.getElementById("profile-avatar");
    avatar.textContent = name.charAt(0).toUpperCase();
    avatar.appendChild(avatarImage(name, account && account.avatar));
    document.getElementById("profile-name").textContent = name;
    document.getElementById("profile-major").textContent = major;
    document.getElementById("profile-count").textContent = projects.length;

    const contact = document.getElementById("profile-contact");
    if (email) {
      contact.href = "mailto:" + email;
    } else {
      contact.hidden = true;                              // no email on file (teammates have none)
    }

    applyMajorColor(document.querySelector(".profile-card"), major);
    fillStats("profile", projects);
    setupFollow(name);
    document.getElementById("profile-share").addEventListener("click", function () {
      copyText(window.location.href);
      showToast("Profile link copied");
    });

    if (projects.length) {
      renderProjects(projects, document.getElementById("project-grid"));
    } else {
      const empty = document.createElement("p");
      empty.className = "profile-empty";
      empty.textContent = "No projects yet.";
      document.getElementById("project-grid").appendChild(empty);
    }
  } catch (error) {
    console.error(error);
    showProfileMessage("Something went wrong.", "We couldn't load this profile right now.", true);
  }
}

document.getElementById("profile-retry").addEventListener("click", initProfile);

initProfile();

// The search bar is on every page: here, pressing Enter sends the search to the gallery
document.getElementById("site-search").addEventListener("keydown", function (event) {
  if (event.key === "Enter" && event.target.value.trim() !== "") {
    window.location.href = "collections.html?q=" + encodeURIComponent(event.target.value.trim());
  }
});
