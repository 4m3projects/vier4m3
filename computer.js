"use strict";
importScripts("rules.js?v=2");
self.onmessage = event => {
  const state = event.data;
  const maxDepth = Math.min(state.rows*state.columns-state.moves, state.variant==="rotate"?6:12);
  for (let depth = Math.min(state.variant==="rotate"?2:4, maxDepth); depth <= maxDepth; depth++) {
    const col = VierRules.deepComputer(state, depth);
    self.postMessage({ col, done: depth===maxDepth || (!state.moves && state.variant!=="rotate") });
    if (!state.moves && state.variant!=="rotate") break;
  }
};