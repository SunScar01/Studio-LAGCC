// Project detail page: project.html?id=proj-001
// Needs auth.js, data.js, bookmarks.js and comments.js loaded first.
(function () {
  const MAX_COMMENT = 500;
  const $ = function (id) { return document.getElementById(id); };
  let project = null;
  let allProjects = [];
  let comments = [];
  let follows = { counts: {}, mine: new Set() };
  let commentLikes = { likeCounts: {}, mine: new Set() };

  function formatMonth(iso) {
    const date = new Date(iso + "T00:00:00");
    return isNaN(date) ? "" : date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  }

  function formatShort(iso) {
    const date = new Date(iso + "T00:00:00");
    return isNaN(date) ? "" : date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  }

  function ago(iso) {
    const date = new Date(iso + "T00:00:00");
    if (isNaN(date)) return "";
    const days = Math.floor((Date.now() - date.getTime()) / 86400000);
    if (days <= 0) return "today";
    if (days === 1) return "yesterday";
    if (days < 60) return days + " days ago";
    if (days < 730) return Math.floor(days / 30) + " months ago";
    return Math.floor(days / 365) + " years ago";
  }

  function say(message) {
    const status = $("project-status");
    status.textContent = "";
    setTimeout(function () { status.textContent = message; }, 50);   // a changed text is what gets announced
  }

  function dot(name) {
    const span = document.createElement("span");
    span.className = "avatar-dot";
    span.textContent = name.charAt(0).toUpperCase();
    span.appendChild(avatarImage(name));
    span.setAttribute("aria-hidden", "true");
    return span;
  }

  function renderHeader() {
    document.title = project.title + " | LAGCC STUDIO";
    $("crumb-title").textContent = project.title;
    $("project-major").textContent = project.major;
    $("project-title").textContent = project.title;
    $("views-count").textContent = (project.views || 0).toLocaleString("en-US");
    $("project-meta").textContent = formatMonth(project.date) + " \u00b7 " + (project.views || 0).toLocaleString("en-US") + " views";
    $("like-count").textContent = project.likes;
    const likeButton = $("like-pill");
    likeButton.setAttribute("aria-pressed", String(Boolean(project.liked)));
    likeButton.addEventListener("click", async function () {
      if (!requireLogin("like projects")) return;
      const on = !project.liked;
      function paint(state, delta) {
        project.liked = state;
        project.likes += delta;
        likeButton.setAttribute("aria-pressed", String(state));
        $("like-count").textContent = project.likes;
      }
      paint(on, on ? 1 : -1);                    // show it right away, undo it if saving fails
      if (!(await setLike(project, on))) {
        paint(!on, on ? -1 : 1);
        say("Couldn't save your like. Try again.");
      }
    });

    const team = project.team && project.team.length ? project.team : [{ name: project.creator, role: project.role || "" }];
    const creator = $("creator-link");
    creator.textContent = project.creator;
    creator.href = "profile.html?name=" + encodeURIComponent(project.creator);
    const others = team.length - 1;
    $("teammate-count").textContent = others > 0 ? " and " + others + (others === 1 ? " teammate" : " teammates") : "";
    team.slice(0, 3).forEach(function (member) { $("avatar-stack").appendChild(dot(member.name)); });

    $("view-project").href = project.projectUrl || "#";
    $("view-project").hidden = !project.projectUrl;

    $("fact-role").textContent = project.role || "Not listed";
    $("fact-duration").textContent = project.duration || "Not listed";
    $("fact-tools").textContent = project.tools && project.tools.length ? project.tools.join(", ") : "Not listed";
    $("fact-date").textContent = formatMonth(project.date);
    $("project-lede").textContent = project.description || "";
    $("project-lede").hidden = !project.description;
    if (project.about) {                                  // optional longer text: the section only shows when a project has one
      const box = $("project-about");                    // blank line = new paragraph, "## " at the start = small heading
      project.about.split(/\n\s*\n/).forEach(function (block) {
        const heading = block.startsWith("## ");
        const parts = heading ? block.split("\n") : [block];
        if (heading) {
          const h3 = document.createElement("h3");
          h3.textContent = parts[0].slice(3);
          box.appendChild(h3);
          if (parts.length > 1) {
            const p = document.createElement("p");
            p.textContent = parts.slice(1).join(" ").trim();
            box.appendChild(p);
          }
        } else {
          const p = document.createElement("p");
          p.textContent = block.trim();                  // textContent: never innerHTML
          box.appendChild(p);
        }
      });
      $("about-section").hidden = false;
    }

    $("team-count").textContent = team.length + (team.length === 1 ? " person made this project" : " people made this project");
    const list = $("team-list");
    team.forEach(function (member) {
      const item = document.createElement("li");
      item.className = "member-card";
      const top = document.createElement("div");
      top.className = "member-card__top";
      const text = document.createElement("div");
      const name = document.createElement("strong");
      const role = document.createElement("span");
      const school = document.createElement("span");
      name.textContent = member.name;
      role.textContent = member.role;
      school.textContent = "LaGuardia Community College";
      text.appendChild(name);
      text.appendChild(role);
      text.appendChild(school);
      top.appendChild(dot(member.name));
      top.appendChild(text);

      const actions = document.createElement("div");
      actions.className = "member-card__actions";
      const follow = document.createElement("button");
      follow.type = "button";
      follow.className = "button member-card__follow";
      function paintFollow() {
        const on = follows.mine.has(followKey(member.name));
        follow.setAttribute("aria-pressed", String(on));
        follow.textContent = on ? "Following" : "Follow";
      }
      paintFollow();
      follow.hidden = isMe(member.name);
      follow.addEventListener("click", async function () {
        if (!requireLogin("follow students")) return;
        const key = followKey(member.name);
        const on = !follows.mine.has(key);
        if (on) follows.mine.add(key); else follows.mine.delete(key);
        paintFollow();                                 // show it right away, undo it if saving fails
        if (await setFollow(member.name, on)) {
          say(on ? "Following " + member.name : "Unfollowed " + member.name);
        } else {
          if (on) follows.mine.delete(key); else follows.mine.add(key);
          paintFollow();
          say("Couldn't save that. Try again.");
        }
      });
      const view = document.createElement("a");
      view.className = "member-card__profile";
      view.href = "profile.html?name=" + encodeURIComponent(member.name);
      view.textContent = "View profile";
      actions.appendChild(follow);
      actions.appendChild(view);

      item.appendChild(top);
      item.appendChild(actions);
      list.appendChild(item);
    });
  }

  function renderImages() {
    const main = $("project-image");
    const all = [project.thumbnail].concat(project.images || []);
    main.onerror = function () { main.onerror = null; main.src = "assets/images/no-image.svg"; };
    main.addEventListener("load", function () {          // square or tall pictures are shown whole instead of cropped
      main.classList.toggle("is-tall", main.naturalWidth / main.naturalHeight < 1.5);
    });
    main.src = all[0];
    main.alt = project.title + " (image 1 of " + all.length + ")";
    if (all.length < 2) return;

    const strip = $("project-thumbs");
    strip.hidden = false;
    all.forEach(function (src, index) {
      const item = document.createElement("li");
      const button = document.createElement("button");
      const image = document.createElement("img");
      button.type = "button";
      button.setAttribute("aria-label", "Show image " + (index + 1) + " of " + all.length);
      button.setAttribute("aria-pressed", index === 0 ? "true" : "false");
      image.src = src;
      image.alt = "";
      image.onerror = function () {                  // missing file: drop this thumbnail instead of showing a blank one
        item.remove();
        if (strip.children.length < 2) strip.hidden = true;
      };
      button.appendChild(image);
      button.addEventListener("click", function () {
        main.src = src;
        main.alt = project.title + " (image " + (index + 1) + " of " + all.length + ")";
        strip.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", "false"); });
        button.setAttribute("aria-pressed", "true");
      });
      item.appendChild(button);
      strip.appendChild(item);
    });
  }

  function setupActions() {
    const save = $("save-button");
    function paintSave() {
      const saved = isBookmarked(project.id);
      save.setAttribute("aria-pressed", String(saved));
      save.textContent = saved ? "Saved" : "Save";
    }
    paintSave();
    save.addEventListener("click", function () {
      toggleBookmark(project.id);
      paintSave();
      say(isBookmarked(project.id) ? "Saved to your profile" : "Removed from saved");
    });

    $("share-button").addEventListener("click", async function () {
      const url = window.location.href;
      if (await copyText(url)) {
        say("Link copied");
        showToast("Link copied");
        const button = $("share-button");
        button.textContent = "Link copied";
        setTimeout(function () { button.textContent = "Share"; }, 2000);
      } else {
        window.prompt("Copy this link", url);       // clipboard blocked: let the person copy it by hand
      }
    });
  }

  function renderComments() {
    const list = $("comment-list");
    list.textContent = "";
    const me = getUser();
    const visible = me ? comments.filter(function (comment) { return !isBlockedName(comment.author); }) : comments;
    const hidden = comments.length - visible.length;
    $("comments-total").textContent = visible.length;
    $("comment-pill").textContent = visible.length + (visible.length === 1 ? " comment" : " comments");
    let note = $("comments-hidden");
    if (!note) {
      note = document.createElement("p");
      note.id = "comments-hidden";
      note.className = "comments-hidden";
      list.parentNode.insertBefore(note, list);
    }
    note.hidden = hidden === 0;
    note.textContent = hidden + (hidden === 1 ? " comment is" : " comments are") + " hidden because you blocked the people who wrote them. You can change this in Settings.";
    visible.forEach(function (comment) {
      const item = document.createElement("li");
      const body = document.createElement("div");
      const head = document.createElement("p");
      const name = document.createElement("strong");
      const when = document.createElement("span");
      const text = document.createElement("p");
      name.textContent = comment.author;
      when.textContent = ago(comment.date);
      when.title = formatShort(comment.date);
      text.textContent = comment.text;               // never innerHTML: comments are user text
      head.className = "comment-list__head";
      head.appendChild(name);
      head.appendChild(when);

      const actions = document.createElement("p");
      actions.className = "comment-list__actions";
      const key = commentKey(project.id, comment);
      const like = document.createElement("button");
      like.type = "button";
      const heart = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 20s-7-4.4-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.6-9 9-9 9z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
      function paintLike() {
        const count = commentLikes.likeCounts[key] || 0;
        like.setAttribute("aria-pressed", String(commentLikes.mine.has(key)));
        like.innerHTML = heart + "Like" + (count > 0 ? " \u00b7 " + count : "");
      }
      paintLike();
      like.addEventListener("click", async function () {
        if (!requireLogin("like comments")) return;
        const on = !commentLikes.mine.has(key);
        function change(state, delta) {
          if (state) commentLikes.mine.add(key); else commentLikes.mine.delete(key);
          commentLikes.likeCounts[key] = Math.max(0, (commentLikes.likeCounts[key] || 0) + delta);
          paintLike();
        }
        change(on, on ? 1 : -1);                 // show it right away, undo it if saving fails
        if (!(await setCommentLike(project.id, key, on))) {
          change(!on, on ? -1 : 1);
          say("Couldn't save your like. Try again.");
        }
      });
      const reply = document.createElement("button");
      reply.type = "button";
      reply.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 6 6v3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>Reply';
      reply.addEventListener("click", function () {
        if (!requireLogin("reply to comments")) return;
        const field = $("comment-text");
        field.value = "@" + comment.author + " ";
        field.dispatchEvent(new Event("input"));
        field.focus();
      });
      actions.appendChild(like);
      actions.appendChild(reply);
      if (me && !isMe(comment.author) && !(comment.shared && comment.uid && comment.uid === cloudUid())) {   // someone else's comment
        const block = document.createElement("button");
        block.type = "button";
        block.textContent = "Block";
        block.addEventListener("click", async function () {
          if (!(await confirmDialog("Block " + comment.author + "?", "You won't see their comments anymore. You can unblock them in Settings.", "Block"))) return;
          if (setBlockedName(comment.author, true)) {
            renderComments();
            say(comment.author + " is blocked");
          } else {
            say("Couldn't save that. Try again.");
          }
        });
        actions.appendChild(block);
      }
      if (comment.shared && comment.uid && comment.uid === cloudUid()) {       // your own shared comment
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Delete";
        remove.addEventListener("click", async function () {
          if (!(await confirmDialog("Delete this comment?", "It will be removed for everyone.", "Delete comment"))) return;
          if (await deleteComment(comment.id)) {
            comments = comments.filter(function (item) { return item !== comment; });
            renderComments();
            say("Comment deleted");
          } else {
            say("Couldn't delete the comment. Try again.");
          }
        });
        actions.appendChild(remove);
      }

      body.appendChild(head);
      body.appendChild(text);
      body.appendChild(actions);
      item.appendChild(dot(comment.author));
      item.appendChild(body);
      list.appendChild(item);
    });
  }

  function setupCommentForm() {
    const user = getUser();
    $("comment-login").hidden = Boolean(user);
    $("comment-form").hidden = !user;
    if (!user) return;

    const name = user.name || user.email.split("@")[0];
    $("comment-me").textContent = name.charAt(0).toUpperCase();
    const field = $("comment-text");
    const post = $("comment-post");
    field.placeholder = "Share feedback or ask " + project.creator + " a question\u2026";
    field.addEventListener("input", function () {
      $("comment-count").textContent = field.value.length + "/" + MAX_COMMENT;
      post.disabled = field.value.trim() === "";
    });
    $("comment-form").addEventListener("submit", async function (event) {
      event.preventDefault();
      const text = field.value.trim();
      if (!text) return;
      post.disabled = true;
      const saved = await addComment(project.id, name, text);
      if (!saved) { post.disabled = false; say("Could not save your comment"); return; }
      comments = [saved].concat(comments);
      field.value = "";
      $("comment-count").textContent = "0/" + MAX_COMMENT;
      post.disabled = true;
      renderComments();
      say("Comment posted");
    });
  }

  function renderRelated(all) {
    const others = all.filter(function (p) { return p.id !== project.id; });
    const byLikes = function (a, b) { return b.likes - a.likes; };
    const same = others.filter(function (p) { return p.category === project.category; }).sort(byLikes);
    const rest = others.filter(function (p) { return p.category !== project.category; }).sort(byLikes);
    const picks = same.concat(rest).slice(0, 4);       // same category first, then the most liked
    if (!picks.length) return;
    renderProjects(picks, $("related-grid"));
    const link = $("related-all");
    link.textContent = "View all " + project.category + " \u2192";
    link.href = "index.html?category=" + encodeURIComponent(project.category);
    $("related-section").hidden = false;
  }

  // Your own submitted project: Edit and Delete
  function setupOwner() {
    if (!isOwnProject(project, getUser())) return;
    $("project-owner").hidden = false;
    $("edit-project").href = "submit.html?edit=" + encodeURIComponent(project.id);
    $("delete-project").addEventListener("click", async function () {
      const sure = await confirmDialog("Delete this project?", "\u201c" + project.title + "\u201d will be removed from STUDIO. This can't be undone.", "Delete project");
      if (!sure) return;
      if (await removeSubmission(project.id)) window.location.href = "my-profile.html";
      else say("Couldn't delete the project. Reload the page and try again.");
    });
  }

  async function init() {
    const id = new URLSearchParams(window.location.search).get("id");
    try {
      const projects = await loadProjects();
      allProjects = projects;
      project = projects.find(function (p) { return p.id === id; });
    } catch (error) {
      console.error(error);
    }
    if (!project) {
      $("project-page").remove();                    // no placeholder, and the footer shows again
      $("project-missing").hidden = false;
      return;
    }
    follows = await loadFollows();
    const shared = await loadSharedComments(project.id);
    commentLikes = shared;
    comments = shared.comments.concat(getSavedComments(project.id).slice().reverse(), project.comments || []);   // newest first
    renderHeader();
    setupOwner();
    renderImages();
    setupActions();
    renderComments();
    setupCommentForm();
    renderRelated(allProjects);
    $("project-page").hidden = false;
    if (window.location.hash === "#comments") $("comments").scrollIntoView();
  }

  init();
})();
