const grid = document.querySelector("#project-grid");
const count = document.querySelector("#project-count");

fetch("http://localhost:8081/api/projects")
  .then((response) => {
    if (!response.ok) throw new Error("Project list is unavailable");
    return response.json();
  })
  .then((projects) => {
    count.textContent = `${projects.length} ${projects.length === 1 ? "project" : "projects"}`;
    if (!projects.length) {
      grid.innerHTML = '<p class="empty">Your projects will appear here.</p>';
      return;
    }
    for (const project of projects) {
      const card = document.createElement("a");
      card.className = "project-card";
      card.href = project.url;
      card.target = "_blank";
      card.rel = "noopener noreferrer";
      const top = document.createElement("div");
      top.className = "card-top";
      const mark = document.createElement("span");
      mark.className = "project-mark";
      mark.setAttribute("aria-hidden", "true");
      mark.textContent = project.name.slice(0, 1).toLowerCase();
      const category = document.createElement("span");
      category.className = "category";
      category.textContent = project.category || "Project";
      top.append(mark, category);
      const title = document.createElement("h3");
      title.textContent = project.name;
      const description = document.createElement("p");
      description.textContent = project.description || "Open this project.";
      const open = document.createElement("span");
      open.className = "open-link";
      open.innerHTML = '<span>Open project</span><span class="arrow" aria-hidden="true">→</span>';
      card.append(top, title, description, open);
      grid.append(card);
    }
  })
  .catch(() => {
    count.textContent = "";
    grid.innerHTML = '<p class="empty">Projects could not be loaded. Please refresh the page.</p>';
  });
