
(() => {
  if (window.__novaExtensionLoaded) return;
  window.__novaExtensionLoaded = true;

  const defaults = {
    hideFooter: true,
    compact: true,
    readable: true,
    dark: false,
    shortcuts: true,
    tablet: true,
    theme: "yellow"
  };

  let settings = { ...defaults };

  function applySettings() {
    const root = document.documentElement;

    root.classList.toggle("nova-hide-footer", settings.hideFooter);
    root.classList.toggle("nova-compact", settings.compact);
    root.classList.toggle("nova-readable", settings.readable);
    root.classList.toggle("nova-dark", settings.dark);
    root.classList.toggle("nova-tablet", settings.tablet);
    root.classList.toggle("nova-yellow", settings.theme === "yellow");
  }

  function findPageLink(label) {
    const elements = [...document.querySelectorAll("a, button")];

    return elements.find(element => {
      const text = (element.innerText || element.textContent || "")
        .trim()
        .toLowerCase();

      return text === label.toLowerCase();
    });
  }

  function openSection(label) {
    const target = findPageLink(label);

    if (target) {
      target.click();
    } else {
      alert("Rubrique introuvable sur cette page : " + label);
    }
  }

  function createToolbar() {
    if (!settings.shortcuts || document.getElementById("nova-toolbar")) {
      return;
    }

    const toolbar = document.createElement("div");
    toolbar.id = "nova-toolbar";

    const toggle = document.createElement("button");
    toggle.id = "nova-toolbar-toggle";
    toggle.textContent = "N";
    toggle.title = "Ouvrir ÉcoleDirecte Nova";

    const panel = document.createElement("div");
    panel.id = "nova-toolbar-panel";
    panel.hidden = true;

    const heading = document.createElement("div");
    heading.className = "nova-panel-heading";
    heading.textContent = "ÉcoleDirecte Nova";

    panel.appendChild(heading);

    const sections = [
      "Accueil",
      "Cahier de textes",
      "Cloud",
      "Notes",
      "Messagerie",
      "Emploi du temps",
      "Vie scolaire",
      "Manuels et ressources"
    ];

    sections.forEach(label => {
      const button = document.createElement("button");
      button.className = "nova-shortcut";
      button.textContent = label;
      button.addEventListener("click", () => openSection(label));
      panel.appendChild(button);
    });

    toggle.addEventListener("click", () => {
      panel.hidden = !panel.hidden;
    });

    toolbar.append(toggle, panel);
    document.body.appendChild(toolbar);
  }

  function updateToolbar() {
    document.getElementById("nova-toolbar")?.remove();
    createToolbar();
  }

  function loadSettings() {
    if (!globalThis.chrome?.storage?.local) {
      applySettings();
      createToolbar();
      return;
    }

    chrome.storage.local.get(defaults, result => {
      settings = { ...defaults, ...result };
      applySettings();
      createToolbar();
    });
  }

  loadSettings();

  if (globalThis.chrome?.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;

      Object.entries(changes).forEach(([key, change]) => {
        settings[key] = change.newValue;
      });

      applySettings();
      updateToolbar();
    });
  }
})();
