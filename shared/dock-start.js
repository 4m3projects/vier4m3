/* Shared 4M3 setup shortcut. Only the original control starts a game. */
(() => {
  "use strict";
  for (const shortcut of document.querySelectorAll("[data-dock-start]")) {
    const source = document.querySelector(shortcut.dataset.dockStart || "[data-dock-source]");
    if (!source) continue;
    const available = () => source.getClientRects().length > 0 &&
      getComputedStyle(source).visibility === "visible" && !source.matches(":disabled");
    const sync = () => { shortcut.hidden = !available(); };
    const observer = new MutationObserver(sync);
    for (let node = source; node; node = node.parentElement) {
      observer.observe(node, {attributes:true, attributeFilter:["hidden","disabled","class","style","open"]});
    }
    shortcut.addEventListener("click", () => { if (available()) source.click(); });
    sync();
  }
})();
