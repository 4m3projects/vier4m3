"use strict";

importScripts("rules.js?v=9", "cube-rules.js?v=4", "fourme-rules.js?v=2");

self.onmessage=event=>self.postMessage(VierFourMe.chooseComputer(event.data));
