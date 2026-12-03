"use strict";
importScripts("rules.js?v=1");
self.onmessage = event => {
  const state = event.data;
  const maxDepth = Math.min(42-state.moves, 12);
  for (let depth = Math.min(4, maxDepth); depth <= maxDepth; depth++) {
    const col = VierRules.deepComputer(state, depth);
    self.postMessage({ col, done: depth===maxDepth || !state.moves });
    if (!state.moves) break;
  }
};