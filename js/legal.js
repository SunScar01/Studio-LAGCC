// Privacy page: highlight the section you are reading in the "On this page" list.
const tocLinks = Array.from(document.querySelectorAll("#legal-toc a"));
const sections = tocLinks.map(function (link) { return document.querySelector(link.getAttribute("href")); });

function setActive(id) {
  tocLinks.forEach(function (link) {
    if (link.getAttribute("href") === "#" + id) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  });
}

setActive(sections[0].id);
const observer = new IntersectionObserver(function (entries) {
  entries.forEach(function (entry) {
    if (entry.isIntersecting) setActive(entry.target.id);
  });
}, { rootMargin: "-20% 0px -70% 0px" });
sections.forEach(function (section) { observer.observe(section); });
