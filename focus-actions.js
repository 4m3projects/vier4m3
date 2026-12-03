(() => {
  "use strict";
  const root = document.documentElement;
  const slot = document.getElementById("focus-actions");
  const dock = slot.closest(".dock");
  const history = dock.querySelector(".focus-history");
  const actions = [...document.querySelectorAll("[data-focus-action],.dock .history-button")].map(node => {
    const home = document.createComment("Spielaktion");
    node.before(home);
    return {node, home, target: node.classList.contains("history-button") ? history : slot};
  });

  function measure() {
    if (root.classList.contains("focus-mode")) {
      root.style.setProperty("--focus-dock-space", `${Math.ceil(dock.getBoundingClientRect().height) + 10}px`);
    } else {
      root.style.removeProperty("--focus-dock-space");
    }
  }

  globalThis.VierFocusActions = enabled => {
    root.classList.toggle("focus-mode", enabled);
    for (const {node, home, target} of actions) {
      if (enabled && node.parentElement !== target) target.append(node);
      if (!enabled && node.parentElement === target) home.after(node);
    }
    measure();
  };

  if (typeof ResizeObserver === "function") new ResizeObserver(measure).observe(dock);
})();
