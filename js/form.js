// Saves the submitted project in this browser (localStorage) only. Needs auth.js, data.js, bookmarks.js and cards.js.
// Demo only: nothing is uploaded, saved or sent. Needs auth.js, bookmarks.js and cards.js.
(async function () {
  const $ = function (id) { return document.getElementById(id); };
  const form = $("submit-form");
  const MAX_IMAGE = 5 * 1024 * 1024;
  const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
  let step = 1;
  let thumbUrl = "";

  // only signed-in students can submit; everyone else sees a log in / sign up message
  const user = getUser();
  if (!user) {
    $("submit-flow").hidden = true;
    $("submit-gate").hidden = false;
    return;
  }
  if (user.name) $("f-name").value = user.name;

  // submit.html?edit=ID opens one of your own projects for editing
  const editId = new URLSearchParams(window.location.search).get("edit");
  let existing = null;
  if (editId) {
    try { existing = (await loadProjects()).find(function (item) { return item.id === editId; }) || null; } catch (error) { console.error(error); }
  }
  if (editId && !isOwnProject(existing, user)) {
    $("submit-flow").hidden = true;
    $("edit-missing").hidden = false;
    return;
  }
  const editing = Boolean(existing);

  function setError(id, message) {
    const input = $("f-" + id);
    $("e-" + id).textContent = message;
    input.setAttribute("aria-invalid", message ? "true" : "false");
    return !message;
  }

  function validateStep(n) {
    let ok = true;
    let first = null;
    function check(id, message) {
      const good = setError(id, message);
      if (!good && !first) first = $("f-" + id);
      ok = ok && good;
    }
    if (n === 1) {
      check("title", $("f-title").value.trim() ? "" : "Enter a project title.");
      check("name", $("f-name").value.trim() ? "" : "Enter your name.");
      check("major", $("f-major").value.trim() ? "" : "Enter your major or program.");
      check("category", $("f-category").value ? "" : "Choose a category.");
      const len = $("f-desc").value.trim().length;
      check("desc", len >= 20 ? "" : "Write at least 20 characters about your project.");
    }
    if (n === 2) {
      const file = $("f-thumb").files[0];
      let message = "";
      if (!file) message = editing ? "" : "Choose a thumbnail image.";      // editing: no new image means keep the old one
      else if (IMAGE_TYPES.indexOf(file.type) === -1) message = "Use a PNG, JPG or WebP image.";
      else if (file.size > MAX_IMAGE) message = "That image is over 5 MB. Choose a smaller one.";
      check("thumb", message);
      const link = $("f-link").value.trim();
      let linkMessage = "";
      if (link) {
        try {
          const u = new URL(link);
          if (u.protocol !== "https:" && u.protocol !== "http:") linkMessage = "Start the link with https://";
        } catch (error) {
          linkMessage = "Enter a full link, like https://example.com";
        }
      }
      check("link", linkMessage);
    }
    if (first) first.focus();
    return ok;
  }

  function addRow(list, label, value) {
    const wrap = document.createElement("div");
    const dt = document.createElement("dt");
    const dd = document.createElement("dd");
    dt.textContent = label;
    dd.textContent = value;                          // textContent only: this is user text
    wrap.appendChild(dt);
    wrap.appendChild(dd);
    list.appendChild(wrap);
  }

  function buildPreview() {
    const project = {
      id: "preview",
      title: $("f-title").value.trim(),
      creator: $("f-name").value.trim(),
      major: $("f-major").value.trim(),
      category: $("f-category").value,
      thumbnail: thumbUrl,
      likes: 0,
      comments: [],
      recommended: false
    };
    renderProjects([project], $("preview-grid"));
    $("preview-grid").querySelectorAll(".stat--like").forEach(function (button) { button.disabled = true; });   // just a preview
    const list = $("preview-list");
    list.textContent = "";
    addRow(list, "Description", $("f-desc").value.trim());
    addRow(list, "Project link", $("f-link").value.trim() || "None");
  }

  // Shrinks the chosen image so it fits in browser storage (800 px wide JPEG, about 60 KB)
  function shrinkImage(file) {
    return new Promise(function (resolve, reject) {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = function () {
        const scale = Math.min(1, 640 / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("Could not read the image")); };
      img.src = url;
    });
  }

  async function saveProject() {
    const button = $("btn-next");
    const error = $("save-error");
    error.textContent = "";
    button.disabled = true;
    try {
      const file = $("f-thumb").files[0];
      const thumbnail = file ? await shrinkImage(file) : existing.thumbnail;
      const name = $("f-name").value.trim();
      if (editing) {
        const team = (existing.team || []).map(function (member, index) { return index === 0 ? Object.assign({}, member, { name: name }) : member; });
        const saved = await updateSubmission(existing.id, {
          title: $("f-title").value.trim(),
          creator: name,
          major: $("f-major").value.trim(),
          category: $("f-category").value,
          description: $("f-desc").value.trim(),
          thumbnail: thumbnail,
          projectUrl: $("f-link").value.trim(),
          team: team
        });
        if (!saved) throw new Error("storage full");
        $("done-view").href = "project.html?id=" + encodeURIComponent(existing.id);
        showWhere(existing.ownerUid ? "remote" : "local");
        show(4);
        return;
      }
      const project = {
        id: "p-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
        title: $("f-title").value.trim(),
        creator: name,
        creatorEmail: user.email,
        major: $("f-major").value.trim(),
        category: $("f-category").value,
        tools: [],
        description: $("f-desc").value.trim(),
        thumbnail: thumbnail,
        projectUrl: $("f-link").value.trim(),
        date: new Date().toISOString().slice(0, 10),
        likes: 0,
        views: 0,
        recommended: false,
        images: [],
        comments: [],
        team: [{ name: name, role: "" }],
        submitted: true
      };
      const where = await addSubmission(project);
      if (!where) throw new Error("storage full");
      showWhere(where);
      $("done-view").href = "project.html?id=" + encodeURIComponent(project.id);
      show(4);
    } catch (problem) {
      console.error(problem);
      error.textContent = problem.message === "storage full"
        ? "Could not save your project in this browser. Try a smaller image, or free up space and try again."
        : "Something went wrong while saving (" + problem.message + "). Reload the page and try again.";
    } finally {
      button.disabled = false;
    }
  }

  // Tells the person whether everyone can see the project or only this browser
  function showWhere(where) {
    $("done-note").textContent = where === "remote"
      ? "Your project is live on STUDIO. Everyone can find it in the gallery."
      : "Saved in this browser only, so other people can\u2019t see it yet. Log in with a cloud account to publish projects for everyone.";
  }

  function show(n) {
    step = n;
    for (let i = 1; i <= 4; i++) $("panel-" + i).hidden = i !== n;
    document.querySelectorAll(".stepper__item").forEach(function (item) {
      const num = Number(item.dataset.step);
      const button = item.querySelector("button");
      item.classList.toggle("is-current", num === n);
      item.classList.toggle("is-done", num < n);
      if (num === n) button.setAttribute("aria-current", "step"); else button.removeAttribute("aria-current");
      if (num !== 4) button.disabled = n === 4 || num > n;   // go back to finished steps only
    });
    $("btn-back").hidden = n === 1 || n === 4;
    $("form-actions").hidden = n === 4;
    $("btn-next").textContent = n === 3 ? (editing ? "Save Changes" : "Submit Project") : "Next";
    $("btn-next").classList.toggle("submit-button--final", n === 3);
    if (n === 3) buildPreview();
    if (n === 4) {
      $("done-name").textContent = $("f-name").value.trim();
      $("done-title").textContent = $("f-title").value.trim();
    }
    const heading = $("legend-" + n);
    heading.focus();
    $("step-status").textContent = "Step " + n + " of 4";
    window.scrollTo({ top: 0 });
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (step === 3) { saveProject(); return; }
    if (!validateStep(step)) return;
    show(step + 1);
  });

  $("btn-back").addEventListener("click", function () { show(step - 1); });

  document.querySelectorAll(".stepper__button").forEach(function (button) {
    button.addEventListener("click", function () {
      const target = Number(button.parentElement.dataset.step);
      if (target < step) show(target);               // earlier steps only; Next checks the rest
    });
  });

  $("f-desc").addEventListener("input", function () { $("desc-count").textContent = $("f-desc").value.length; });

  $("f-thumb").addEventListener("change", function () {
    const file = $("f-thumb").files[0];
    const preview = $("thumb-preview");
    if (thumbUrl && thumbUrl.indexOf("blob:") === 0) URL.revokeObjectURL(thumbUrl);
    thumbUrl = "";
    preview.hidden = true;
    if (!file) {
      if (editing && existing.thumbnail) { thumbUrl = existing.thumbnail; preview.src = thumbUrl; preview.hidden = false; }   // back to the current image
      return;
    }
    if (IMAGE_TYPES.indexOf(file.type) === -1 || file.size > MAX_IMAGE) { validateStep(2); return; }
    thumbUrl = URL.createObjectURL(file);
    // a file can have the right extension but not be a real image
    preview.onerror = function () {
      URL.revokeObjectURL(thumbUrl);
      thumbUrl = editing && existing.thumbnail ? existing.thumbnail : "";
      preview.hidden = true;
      $("f-thumb").value = "";
      setError("thumb", "That file is not a readable image. Choose a PNG, JPG or WebP.");
    };
    preview.src = thumbUrl;
    preview.hidden = false;
    setError("thumb", "");
  });

  // clear an error as soon as the field is fixed
  ["title", "name", "major", "category", "desc", "link"].forEach(function (id) {
    $("f-" + id).addEventListener("input", function () { if ($("e-" + id).textContent) setError(id, ""); });
  });
  $("f-category").addEventListener("change", function () { setError("category", ""); });

  $("submit-another").addEventListener("click", function () {
    form.reset();
    if (user && user.name) $("f-name").value = user.name;
    $("desc-count").textContent = "0";
    if (thumbUrl) { URL.revokeObjectURL(thumbUrl); thumbUrl = ""; }
    $("thumb-preview").hidden = true;
    show(1);
  });

  if (editing) {
    $("page-title").textContent = "Edit your project";
    document.title = "Edit project | LAGCC STUDIO";
    $("f-title").value = existing.title || "";
    $("f-name").value = existing.creator || user.name || "";
    $("f-major").value = existing.major || "";
    $("f-category").value = existing.category || "";
    $("f-desc").value = existing.description || "";
    $("desc-count").textContent = $("f-desc").value.length;
    $("f-link").value = existing.projectUrl || "";
    $("f-thumb").required = false;
    $("d-thumb").textContent = "Leave this empty to keep your current image. PNG, JPG or WebP, up to 5 MB.";
    thumbUrl = existing.thumbnail || "";
    if (thumbUrl) { $("thumb-preview").src = thumbUrl; $("thumb-preview").hidden = false; }
    $("legend-4").firstChild.textContent = "Saved, ";
    $("done-text").lastChild.textContent = "\u201d is updated.";
    $("submit-another").hidden = true;
  }

  show(1);
  $("step-status").textContent = "";
  window.scrollTo({ top: 0 });
})();
