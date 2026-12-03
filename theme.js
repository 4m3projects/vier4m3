"use strict";
(() => {
  const key = "4m3.theme.v1";
  const values = ["system", "light", "dark"];
  const apply = value => document.documentElement.dataset.theme = values.includes(value) ? value : "system";
  const get = () => { try { return localStorage.getItem(key); } catch { return null; } };
  window.VierTheme = {
    read: () => document.documentElement.dataset.theme,
    set(value) {
      if (!values.includes(value)) return;
      try { localStorage.setItem(key,value); } catch {}
      apply(value);
    }
  };
  apply(get());
  window.addEventListener("storage", event => { if (!event.key || event.key === key) apply(get()); });
})();
