// About page: the "Projects by field" donut. Counts come from the real project list, grouped into six fields.
const FIELDS = [
  { name: "Arts, Design & Media", color: "#D1488B" },
  { name: "Technology", color: "#4A83D4" },
  { name: "Health & Science", color: "#4AD38D" },
  { name: "Business & Law", color: "#D39A4A" },
  { name: "Engineering", color: "#49C6D4" },
  { name: "Education", color: "#D06C4A" }
];

const MAJOR_FIELD = {
  "Fine Arts": 0, "Fine Arts, Design Studies": 0, "Industrial Design": 0, "Photography": 0, "Digital Media": 0, "Film & Television": 0, "Arts": 0,
  "Computer Science": 1, "Cybersecurity": 1, "New Media Technology": 1, "Computer Technology": 1, "Programming and Software": 1, "Software Development": 1,
  "Nursing": 2, "Biology": 2, "Nutrition & Culinary": 2, "Occupational Therapy asst.": 2, "Public and Community Health": 2, "Veterinary Technology": 2,
  "Business Administration": 3, "Hospitality & Events": 3, "Accounting": 3, "Paralegal Studies": 3, "Finance": 3,
  "Engineering Civil": 4, "Mechanical Engineering": 4,
  "Education": 5
};

const CATEGORY_FIELD = { "Art & Design": 0, "Interactive Media": 0, "Game Design": 0, "Technology": 1, "Healthcare": 2, "Science": 2, "Business": 3, "Finance": 3, "Engineering": 4, "Education": 5 };

function fieldOf(project) {
  if (project.major in MAJOR_FIELD) return MAJOR_FIELD[project.major];
  return project.category in CATEGORY_FIELD ? CATEGORY_FIELD[project.category] : 1;
}

function drawFieldChart(projects) {
  const counts = FIELDS.map(function () { return 0; });
  projects.forEach(function (project) { counts[fieldOf(project)] += 1; });
  const total = projects.length || 1;
  const order = FIELDS.map(function (field, index) { return index; }).sort(function (a, b) { return counts[b] - counts[a]; });

  const ring = document.getElementById("field-ring");
  const legend = document.getElementById("field-legend");
  ring.textContent = "";
  legend.textContent = "";
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  order.forEach(function (index) {
    const share = counts[index] / total;
    const percent = Math.round(share * 100);
    if (share > 0) {
      const slice = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      slice.setAttribute("cx", "70");
      slice.setAttribute("cy", "70");
      slice.setAttribute("r", String(radius));
      slice.setAttribute("fill", "none");
      slice.setAttribute("stroke", FIELDS[index].color);
      slice.setAttribute("stroke-width", "32");
      slice.setAttribute("stroke-dasharray", (share * circumference) + " " + circumference);
      slice.setAttribute("stroke-dashoffset", String(-offset * circumference));
      ring.appendChild(slice);
      offset += share;
    }
    const row = document.createElement("li");
    const dot = document.createElement("span");
    dot.className = "field-dot";
    dot.style.background = FIELDS[index].color;
    const name = document.createElement("span");
    name.textContent = FIELDS[index].name;
    const value = document.createElement("strong");
    value.textContent = percent + "%";
    row.append(dot, name, value);
    legend.appendChild(row);
  });
}

loadProjects().then(drawFieldChart).catch(function (error) { console.error(error); });
