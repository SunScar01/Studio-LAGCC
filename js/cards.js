// Draws project cards into a grid. Used by the gallery (app.js) and the profile pages.
// Needs bookmarks.js loaded first.
// 1234 -> "1.2k"
function formatCount(number) {
  return number >= 1000 ? (number / 1000).toFixed(1).replace(/\.0$/, "") + "k" : String(number);
}

function renderProjects(projects, grid, append) {
  const template = document.getElementById("project-card-template");

  if (!append) grid.innerHTML = "";                     // clear the grid first (append = keep the cards already there)
  let delay = 0;

  for (const project of projects) {
    const card = template.content.cloneNode(true);      // copy the blueprint
    const url = "project.html?id=" + encodeURIComponent(project.id);

    card.querySelector(".project-card__media > a").href = url;
    card.firstElementChild.dataset.projectId = project.id;   // the hover preview looks the project up by this

    const saveButton = card.querySelector(".project-card__tools .icon-button[aria-pressed]");
    saveButton.setAttribute("aria-pressed", String(isBookmarked(project.id)));
    saveButton.addEventListener("click", function () {
      saveButton.setAttribute("aria-pressed", String(toggleBookmark(project.id)));
    });

    // the picture link repeats the title link, so keyboard and screen reader users skip it
    const imageLink = card.querySelector(".project-card__media > a");
    imageLink.href = url;
    imageLink.tabIndex = -1;
    imageLink.setAttribute("aria-hidden", "true");

    const image = card.querySelector(".project-card__image");
    image.src = project.thumbnail;
    image.onerror = () => { image.src = "assets/images/no-image.svg"; };

    const title = card.querySelector(".project-card__title a");
    title.textContent = project.title;
    title.href = url;

    const creator = card.querySelector(".js-creator");
    creator.textContent = project.creator;
    creator.href = "profile.html?name=" + encodeURIComponent(project.creator);

    card.querySelector(".js-major").textContent = project.major;
    const tag = card.querySelector(".js-tag");
    tag.textContent = project.recommended ? "Featured" : project.category;
    tag.classList.toggle("project-card__tag--featured", Boolean(project.recommended));

    const views = card.querySelector(".js-views");
    if (views) views.textContent = formatCount(project.views || 0);
    const likes = card.querySelector(".js-likes");
    likes.textContent = project.likes;
    const likeButton = card.querySelector(".stat--like");
    likeButton.setAttribute("aria-pressed", String(isLiked(project.id)));
    likeButton.addEventListener("click", function () {
      if (!requireLogin("like projects")) return;
      const liked = toggleLike(project.id);
      if (liked !== (likeButton.getAttribute("aria-pressed") === "true")) project.likes += liked ? 1 : -1;
      likeButton.setAttribute("aria-pressed", String(liked));
      likes.textContent = project.likes;
    });
    card.querySelector(".js-comments").textContent = (project.comments || []).length;

    if (append) {                                       // new cards fade in one after another
      const root = card.firstElementChild;
      root.classList.add("is-new");
      root.style.animationDelay = delay + "ms";
      delay += 90;
    }
    grid.appendChild(card);                             // put it on the page
  }
}
