(() => {
  "use strict";

  const byId = (id) => document.getElementById(id);
  const all = (selector) => Array.from(document.querySelectorAll(selector));
  const demo = JSON.parse(byId("suivi-app").dataset.demo);
  const format = (n) => n.toLocaleString("fr-FR");
  const label = (n, singular, plural) => format(n) + " " + (n > 1 ? plural : singular);

  const states = {
    live: ["En cours", "mint"],
    done: ["Terminée", "muted"],
    idle: ["En attente", "purple"],
    error: ["Erreur", "red"],
    stop: ["Interrompue", "amber"],
    quiet: ["Sans signal", "amber"],
  };
  const actions = {
    analysis: ["Analyse", "Brain"],
    command: ["Exécution de commandes", "Terminal"],
    file: ["Modification de fichiers", "FileCode2"],
    search: ["Recherche web", "Search"],
    tool: ["Utilisation d’un outil", "Wrench"],
    coordination: ["Coordination des agents", "Network"],
    image: ["Examen d’une image", "Image"],
    generate: ["Création d’une image", "Image"],
    response: ["Rédaction", "MessageCircle"],
    start: ["Démarrage", "Play"],
    compact: ["Synthèse du contexte", "Layers"],
    work: ["Traitement", "Box"],
  };
  const iconColors = ["mint", "purple", "blue", "peach", "purple", "blue"];
  const pageSize = 6;
  const maxFileBytes = 256 * 1024;
  const emptyMessages = {
    all: "Ce relevé ne contient aucune conversation.",
    live: "Aucune conversation en cours.",
    checks: "Aucune conversation à vérifier.",
  };

  let imported = null;
  let device = demo.devices[0];
  let masked = false;
  let hours = 24;
  let currentFilter = "all";
  let page = 0;
  let selectedIndex = 0;
  let filteredThreads = [];
  let fileJob = 0;

  function integerInRange(value, max) {
    return Number.isInteger(value) && value >= 0 && value <= max;
  }

  // Reject extra fields, even when all required fields are valid.
  function hasExactKeys(value, keys) {
    return (
      value !== null &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      Object.keys(value).length === keys.length &&
      keys.every((key) => Object.hasOwn(value, key))
    );
  }

  function isValidThread(thread) {
    return (
      hasExactKeys(thread, ["state", "action", "context", "agents", "age"]) &&
      typeof thread.state === "string" &&
      Object.hasOwn(states, thread.state) &&
      typeof thread.action === "string" &&
      Object.hasOwn(actions, thread.action) &&
      (thread.context === null || integerInRange(thread.context, 100)) &&
      integerInRange(thread.agents, 999) &&
      integerInRange(thread.age, 525_600)
    );
  }

  function isValidSummary(summary) {
    return (
      hasExactKeys(summary, ["version", "threads", "activity"]) &&
      summary.version === 1 &&
      Array.isArray(summary.threads) &&
      summary.threads.length <= 220 &&
      summary.threads.every(isValidThread) &&
      Array.isArray(summary.activity) &&
      summary.activity.length === 24 &&
      summary.activity.every((count) => integerInRange(count, 1_000_000))
    );
  }

  function tag(name, className, text) {
    const node = document.createElement(name);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function icon(id) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    const use = document.createElementNS(ns, "use");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    use.setAttribute("href", "#i-" + id);
    svg.append(use);
    return svg;
  }

  function press(button, on) {
    button.setAttribute("aria-pressed", String(on));
  }

  function announce(message) {
    byId("announce").textContent = message;
  }

  function total(nums) {
    return nums.reduce((sum, n) => sum + n, 0);
  }

  function age(minutes) {
    if (minutes === 0) return "Moins d’une minute";
    if (minutes < 60) return minutes + " min";
    if (minutes < 1440) return Math.floor(minutes / 60) + " h " + String(minutes % 60).padStart(2, "0");
    return label(Math.floor(minutes / 1440), "jour", "jours");
  }

  function title(index) {
    return "Conversation " + String(index + 1).padStart(2, "0");
  }

  function warningFor({ state, context }) {
    if (state === "error")
      return "Le dernier tour comporte une erreur. Consultez le fil dans Codex pour en comprendre la cause.";
    if (state === "quiet" || state === "stop")
      return "Le suivi de ce fil a été interrompu ou n’a plus de signal récent. Vérifiez son état dans Codex.";
    if (state === "live" && context >= 90)
      return "Le contexte estimé est presque plein. Pensez à résumer le fil avant de poursuivre.";
    if (state === "live" && context >= 80)
      return "Ce fil approche de sa limite de contexte. Gardez une trace des décisions importantes.";
    return "";
  }

  const visibleSource = () => imported || device;

  function clearDetails() {
    byId("detail-title").textContent = "Conversation";
    byId("detail-list").replaceChildren();
    byId("detail-note").textContent = "";
  }

  function showDetails(index) {
    const row = filteredThreads[index];
    if (!row) return;
    selectedIndex = index;
    const { thread, sourceIndex } = row;
    byId("detail-title").textContent = title(sourceIndex);
    const entries = [
      ["État au relevé", states[thread.state][0]],
      ["Dernière action", actions[thread.action][0]],
      ["Ancienneté du signal", age(thread.age)],
      ["Sous-agents (terminés inclus)", format(thread.agents)],
      ["Contexte estimé", thread.context === null ? "Indisponible" : thread.context + " %"],
    ];
    byId("detail-list").replaceChildren(
      ...entries.map(([key, value]) => {
        const line = tag("div");
        line.append(tag("dt", "", key), tag("dd", "", value));
        return line;
      }),
    );
    byId("detail-note").textContent =
      warningFor(thread) || "État au moment du relevé. Les messages, titres et commandes ne sont pas inclus.";
    byId("detail-prev").disabled = index === 0;
    byId("detail-next").disabled = index === filteredThreads.length - 1;
    const dialog = byId("detail-dialog");
    if (!dialog.open) dialog.showModal();
  }

  function threadButton({ thread, sourceIndex }, filteredIndex) {
    const [actionName, actionIcon] = actions[thread.action];
    const [stateName, stateColor] = states[thread.state];
    const warning = warningFor(thread);
    const name = title(sourceIndex);
    const button = tag("button", "grid thread");
    const identity = tag("span", "identity");
    const image = tag("span", "action-icon " + iconColors[sourceIndex % iconColors.length]);
    image.append(icon(actionIcon));
    const lines = tag("span", "descr");
    lines.append(tag("strong", "", name), tag("span", "sub", actionName));
    identity.append(image, lines);

    const state = tag("span", "state " + stateColor);
    state.append(tag("span", "dot"), stateName);
    const cell = tag("span", "state-cell");
    cell.append(state);

    const contextColor = warning ? "amber" : thread.state === "live" ? "mint" : "muted";
    const context = tag("span", "context " + contextColor);
    if (thread.context === null) {
      context.append(tag("span", "no-measure", "Indisponible"));
    } else {
      const track = tag("span", "track");
      const fill = tag("span");
      fill.style.width = thread.context + "%";
      track.append(fill);
      context.append(track, tag("span", "pct", thread.context + " %"));
    }

    const arrow = tag("span", "chevron");
    arrow.append(icon("ChevronRight"));
    button.append(identity, cell, context, arrow);
    button.onclick = () => showDetails(filteredIndex);
    const description =
      thread.context === null ? "Contexte indisponible" : "Contexte estimé à " + thread.context + " %";
    button.setAttribute(
      "aria-label",
      [name, stateName, actionName, description, warning ? "À vérifier" : ""]
        .filter(Boolean)
        .join(", "),
    );
    return button;
  }

  function matchesFilter({ thread }) {
    if (currentFilter === "all") return true;
    if (currentFilter === "checks") return warningFor(thread) !== "";
    return thread.state === "live";
  }

  function renderList() {
    // Keep conversation numbers stable across filters and pages.
    filteredThreads = visibleSource()
      .threads.map((thread, sourceIndex) => ({ thread, sourceIndex }))
      .filter(matchesFilter);
    all("#filters button").forEach((button) => press(button, button.dataset.filter === currentFilter));
    const count = filteredThreads.length;
    byId("count").textContent = format(count);
    const start = page * pageSize;
    const nodes = filteredThreads
      .slice(start, start + pageSize)
      .map((row, index) => threadButton(row, start + index));
    if (!nodes.length) nodes.push(tag("p", "empty", emptyMessages[currentFilter]));
    byId("threads").replaceChildren(...nodes);
    byId("pager").hidden = count <= pageSize;
    byId("page-count").textContent = page + 1 + " / " + Math.max(1, Math.ceil(count / pageSize));
    byId("prev").disabled = page === 0;
    byId("next").disabled = start + pageSize >= count;
  }

  function changePage(nextPage) {
    page = nextPage;
    renderList();
    byId("threads").firstElementChild.focus();
  }

  function renderChart() {
    const counts = visibleSource().activity.slice(-hours);
    const sum = total(counts);
    const peak = Math.max(0, ...counts);
    const chart = byId("chart");
    all("#ranges button").forEach((button) => press(button, Number(button.dataset.hours) === hours));
    byId("volume").textContent = format(sum);
    byId("unit").textContent = (sum > 1 ? "actions" : "action") + " sur " + hours + " h";
    byId("oldest").textContent = "−" + hours + " h";
    byId("middle").textContent = "−" + hours / 2 + " h";

    let selectedBar = counts.lastIndexOf(peak);
    function interval(index) {
      const start = hours - index;
      return start === 1 ? "Dernière heure" : "De −" + start + " h à −" + (start - 1) + " h";
    }

    // Hover previews a bar without moving the keyboard selection.
    function preview(index) {
      bars.forEach((bar, i) => bar.classList.toggle("highlight", i === index));
      const isPeak = counts[index] === peak && peak > 0;
      byId("interval").textContent = (isPeak ? "Pic · " : "") + interval(index);
      byId("amount").textContent = label(counts[index], "action", "actions");
    }

    function selectBar(index) {
      selectedBar = index;
      bars.forEach((bar, i) => {
        bar.tabIndex = i === index ? 0 : -1;
        press(bar, i === index);
      });
      preview(index);
    }

    const bars = counts.map((count, index) => {
      const bar = tag("button", "bar");
      bar.setAttribute("aria-label", interval(index) + ", " + label(count, "action", "actions"));
      const fill = tag("span");
      fill.style.height = (peak > 0 ? (100 * count) / peak : 0) + "%";
      fill.className = count === 0 ? "zero" : "";
      bar.append(fill);
      bar.onmouseenter = () => preview(index);
      bar.onfocus = () => selectBar(index);
      bar.onclick = () => selectBar(index);
      bar.onkeydown = (event) => {
        const nextIndex = {
          ArrowLeft: Math.max(index - 1, 0),
          ArrowRight: Math.min(index + 1, counts.length - 1),
          Home: 0,
          End: counts.length - 1,
        }[event.key];
        if (typeof nextIndex === "number") {
          event.preventDefault();
          bars[nextIndex].focus();
        }
      };
      return bar;
    });
    chart.replaceChildren(...bars);
    chart.onmouseleave = () => preview(selectedBar);
    selectBar(selectedBar);
  }

  function render() {
    byId("devices").hidden = !!imported;
    byId("reset-import").hidden = !imported;
    demo.devices.forEach((item) => press(byId(item.id), item === device));
    const offline = !imported && !device.active;
    byId("pause").hidden = offline;
    press(byId("pause"), masked);
    byId("pause").replaceChildren(icon(masked ? "Eye" : "EyeOff"), masked ? "Afficher" : "Masquer");
    const status = imported
      ? "Relevé local · Instantané"
      : offline
        ? "Démonstration · Portable hors ligne"
        : "Démonstration · Données fictives";
    byId("source-name").textContent = status;
    byId("content").hidden = offline || masked;
    byId("rest").hidden = !offline && !masked;
    byId("rest-icon").replaceChildren(icon(offline ? "MonitorOff" : "EyeOff"));
    byId("rest-title").textContent = offline ? "Portable hors ligne" : "Tableau masqué";
    byId("rest-note").textContent = offline
      ? "Cet appareil de démonstration n’a pas de relevé disponible."
      : "Les valeurs restent en mémoire sur cet appareil.";
    byId("resume").textContent = offline ? "Voir le PC bureau" : "Afficher le tableau";
    if (offline || masked) {
      announce(byId("rest-title").textContent);
      return;
    }

    const { threads, activity } = visibleSource();
    byId("metric-live").textContent = format(threads.filter((thread) => thread.state === "live").length);
    byId("metric-agents").textContent = format(total(threads.map((thread) => thread.agents)));
    byId("metric-checks").textContent = format(threads.filter(warningFor).length);
    byId("metric-actions").textContent = format(total(activity));
    byId("security-message").textContent = imported
      ? "Ce relevé reste dans la mémoire de cet onglet. Revenez à la démo pour le retirer."
      : "Les données de la démo sont fictives. Aucun relevé n’est envoyé automatiquement.";
    renderList();
    renderChart();
    announce(status);
  }

  function changeSource(nextDevice, data = null) {
    ++fileJob;
    device = nextDevice;
    imported = data;
    masked = false;
    hours = 24;
    currentFilter = "all";
    page = 0;
    clearDetails();
    render();
  }

  function openImport(help = false) {
    byId("import-error").hidden = true;
    byId("how").open = help;
    byId("import-dialog").showModal();
    if (help) byId("how").querySelector("summary").focus();
  }

  async function loadFile(file) {
    if (!file) return;
    // Ignore reads that finish after a new selection, a source change or a dialog close.
    const job = ++fileJob;
    const error = byId("import-error");
    error.hidden = true;
    try {
      if (file.size > maxFileBytes) throw Error("size");
      const data = JSON.parse(await file.text());
      if (job !== fileJob || !byId("import-dialog").open) return;
      if (!isValidSummary(data)) throw Error("format");
      byId("import-dialog").close();
      changeSource(demo.devices[0], data);
    } catch (e) {
      if (job !== fileJob) return;
      error.hidden = false;
      error.textContent =
        e.message === "size"
          ? "Le fichier dépasse la limite de 256 Kio."
          : "Fichier refusé. Sélectionnez un relevé Suivi Codex version 1 sans champ supplémentaire.";
    }
  }

  byId("theme").onclick = () => {
    const light = document.documentElement.dataset.theme === "dark";
    document.documentElement.dataset.theme = light ? "light" : "dark";
    byId("theme").replaceChildren(icon(light ? "Moon" : "Sun"));
    byId("theme").setAttribute("aria-label", "Passer au thème " + (light ? "sombre" : "clair"));
  };
  demo.devices.forEach((item) => {
    byId(item.id).onclick = () => changeSource(item);
  });
  byId("pause").onclick = () => {
    masked = !masked;
    render();
  };
  byId("resume").onclick = () => {
    if (!device.active) changeSource(demo.devices[0]);
    else {
      masked = false;
      render();
    }
    byId("pause").focus();
  };
  byId("privacy").onclick = byId("data-details").onclick = () => byId("privacy-dialog").showModal();
  byId("open-import").onclick = () => openImport();
  byId("guide").onclick = () => openImport(true);
  byId("detail-prev").onclick = () => showDetails(selectedIndex - 1);
  byId("detail-next").onclick = () => showDetails(selectedIndex + 1);
  byId("detail-dialog").onclose = clearDetails;
  byId("prev").onclick = () => changePage(page - 1);
  byId("next").onclick = () => changePage(page + 1);

  all("#filters button").forEach((button) => {
    button.onclick = () => {
      currentFilter = button.dataset.filter;
      page = 0;
      renderList();
      announce(label(filteredThreads.length, "conversation", "conversations"));
    };
  });
  all("#ranges button").forEach((button) => {
    button.onclick = () => {
      hours = Number(button.dataset.hours);
      renderChart();
      announce(byId("volume").textContent + " " + byId("unit").textContent);
    };
  });
  all("[data-close]").forEach((button) => {
    button.onclick = () => button.closest("dialog").close();
  });

  byId("reset-import").onclick = () => {
    changeSource(demo.devices[0]);
    byId("desktop").focus();
  };
  byId("choose").onclick = () => byId("upload").click();
  byId("upload").onchange = (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    loadFile(file);
  };
  const zone = byId("drop-zone");
  byId("import-dialog").onclose = () => {
    ++fileJob;
    zone.classList.remove("drag");
  };
  document.addEventListener("dragover", (e) => e.preventDefault());
  document.addEventListener("drop", (e) => e.preventDefault());
  zone.ondragover = (e) => {
    e.preventDefault();
    zone.classList.add("drag");
  };
  zone.ondragleave = () => zone.classList.remove("drag");
  zone.ondrop = (e) => {
    e.preventDefault();
    zone.classList.remove("drag");
    loadFile(e.dataTransfer.files[0]);
  };
  byId("example").onclick = () => {
    const { threads, activity } = demo.devices[0];
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ version: 1, threads, activity }, null, 2)], {
        type: "application/json",
      }),
    );
    const a = tag("a");
    a.href = url;
    a.download = "exemple.suivi.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  // Clear imports before the browser caches the page for history navigation.
  window.addEventListener("pagehide", () => {
    ++fileJob;
    all("dialog[open]").forEach((dialog) => dialog.close());
    if (imported) changeSource(demo.devices[0]);
  });
  render();
})();
