(() => {
  "use strict";
  const key = "vier4m3.sound.v1";
  const control = document.getElementById("sound-control");
  const button = document.getElementById("sound-toggle");
  const panel = document.getElementById("sound-panel");
  const slider = document.getElementById("sound-volume");
  const value = document.getElementById("sound-value");
  const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
  let context, resuming, hold = 0, pointer = null, suppressPointerClick = false;

  function read() {
    try {
      const data = JSON.parse(localStorage.getItem(key));
      if (typeof data?.enabled === "boolean" && Number.isInteger(data.volume) && data.volume >= 0 && data.volume <= 100) {
        const previous = Number.isInteger(data.previous) && data.previous >= 1 && data.previous <= 100 ? data.previous : 45;
        return {enabled: data.enabled && data.volume > 0, volume: data.volume, previous};
      }
    } catch {}
    return {enabled: true, volume: 45, previous: 45};
  }
  let prefs = read();

  function render() {
    button.setAttribute("aria-pressed", String(prefs.enabled));
    slider.value = prefs.volume;
    slider.setAttribute("aria-valuetext", `${prefs.volume} ${globalThis.VierLanguage.t("Prozent","percent")}`);
    value.textContent = `${prefs.volume} %`;
  }
  function save() {
    try { localStorage.setItem(key, JSON.stringify(prefs)); } catch {}
    render();
  }

  // Create or resume audio only after the person interacts with the page.
  function unlock() {
    if (!Audio || !prefs.enabled) return;
    try {
      context ||= new Audio();
      if (context.state !== "running" && !resuming) {
        resuming = Promise.resolve(context.resume()).catch(() => {}).finally(() => { resuming = null; });
      }
    } catch {}
  }
  document.addEventListener("click", event => { if (event.isTrusted) unlock(); }, {capture: true});
  document.addEventListener("keydown", event => { if (event.isTrusted && !event.repeat) unlock(); }, {capture: true});

  function play() {
    if (!prefs.enabled || context?.state !== "running") return;
    try {
      const now = context.currentTime;
      const tone = context.createOscillator(), envelope = context.createGain();
      tone.type = "sine";
      tone.frequency.setValueAtTime(420, now);
      tone.frequency.exponentialRampToValueAtTime(155, now + .085);
      envelope.gain.setValueAtTime(.0001, now);
      envelope.gain.exponentialRampToValueAtTime(.25 * prefs.volume / 100, now + .006);
      envelope.gain.exponentialRampToValueAtTime(.0001, now + .113);
      tone.connect(envelope);
      envelope.connect(context.destination);
      tone.onended = () => { tone.disconnect(); envelope.disconnect(); };
      tone.start(now);
      tone.stop(now + .12);
    } catch {}
  }
  function drop() {
    if (!prefs.enabled) return;
    if (context?.state === "running") { play(); return; }
    const start = performance.now();
    resuming?.then(() => { if (performance.now() - start < 250) play(); });
  }
  globalThis.VierSound = {drop};

  function openVolume() {
    panel.hidden = false;
    button.setAttribute("aria-expanded", "true");
    slider.focus({preventScroll: true});
  }
  function closeVolume(returnFocus = false) {
    if (panel.hidden) return;
    panel.hidden = true;
    button.setAttribute("aria-expanded", "false");
    if (returnFocus) button.focus({preventScroll: true});
  }
  function cancelHold() {
    clearTimeout(hold);
    hold = 0;
    pointer = null;
  }

  button.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    cancelHold();
    suppressPointerClick = false;
    pointer = {id: event.pointerId, x: event.clientX, y: event.clientY};
    try { button.setPointerCapture(event.pointerId); } catch {}
    hold = setTimeout(() => {
      if (!pointer) return;
      suppressPointerClick = true;
      openVolume();
    }, 500);
  });
  button.addEventListener("pointermove", event => {
    if (event.pointerId === pointer?.id && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > 12) cancelHold();
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    button.addEventListener(type, event => { if (event.pointerId === pointer?.id) cancelHold(); });
  }
  window.addEventListener("blur", cancelHold);
  button.addEventListener("contextmenu", event => event.preventDefault());
  button.addEventListener("click", event => {
    if (suppressPointerClick && (event.detail > 0 || event.pointerType)) {
      suppressPointerClick = false;
      if (!panel.hidden) slider.focus({preventScroll: true});
      return;
    }
    prefs.enabled = !prefs.enabled;
    if (prefs.enabled && !prefs.volume) prefs.volume = prefs.previous;
    save();
    if (event.isTrusted) unlock();
  });
  button.addEventListener("keydown", event => {
    if (event.key !== "ArrowDown") return;
    event.preventDefault();
    openVolume();
  });
  control.addEventListener("keydown", event => {
    if (event.key !== "Escape" || panel.hidden) return;
    event.preventDefault();
    event.stopPropagation();
    closeVolume(true);
  });
  control.addEventListener("focusout", event => {
    if (!pointer && !suppressPointerClick && !control.contains(event.relatedTarget)) closeVolume();
  });
  document.addEventListener("pointerdown", event => { if (!control.contains(event.target)) closeVolume(); });
  slider.addEventListener("input", () => {
    prefs.volume = Number(slider.value);
    prefs.enabled = prefs.volume > 0;
    if (prefs.volume) prefs.previous = prefs.volume;
    save();
  });
  slider.addEventListener("change", event => {
    if (event.isTrusted) unlock();
    drop();
  });
  window.addEventListener("storage", event => {
    if (event.key !== key && event.key !== null) return;
    prefs = read();
    render();
  });
  document.addEventListener("vier-language-change", render);
  render();
  if (!Audio) control.hidden = true;
})();
