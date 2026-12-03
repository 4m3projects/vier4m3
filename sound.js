(() => {
  "use strict";
  const key = "vier4m3.sound.v1";
  const control = document.getElementById("sound-control");
  const button = document.getElementById("sound-toggle");
  const status = document.getElementById("sound-status");
  const slider = document.getElementById("sound-volume");
  const value = document.getElementById("sound-value");
  const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
  let context, resuming;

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
    status.textContent = prefs.enabled ? globalThis.VierLanguage.t("An", "On") : globalThis.VierLanguage.t("Aus", "Off");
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

  button.addEventListener("click", event => {
    prefs.enabled = !prefs.enabled;
    if (prefs.enabled && !prefs.volume) prefs.volume = prefs.previous;
    save();
    if (event.isTrusted) unlock();
  });
  slider.addEventListener("input", () => {
    prefs.volume = Number(slider.value);
    if (!prefs.volume) prefs.enabled = false;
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
