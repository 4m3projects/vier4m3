"use strict";

(function(root) {
  // Positional ASCII schemas: v1 2D and legacy cube, v2 extended cube.
  // One stable board snapshot only, never UI/history, identity data, or code.
  const PREFIX = "#partie=";
  const MAX_TOKEN = 1450;
  const MAX_TURNS = 10_000_000;
  const PALETTES = ["mint", "sun", "mono"];
  const DRAWS = [null, "both", "full"];
  const REASONS = [null, "drop", "clear", "rotate", "rotate-clear", "points", "claim"];
  const TILTS = ["left", "right", "forward", "back", "over"];
  const fail = () => { throw new Error("Ungültige Spielposition"); };
  const requireThat = value => { if (!value) fail(); };
  const int = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
  const own = (value, key) => value != null && Object.hasOwn(value, key);
  const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const bit = value => value === 0 || value === 1;
  const flag = (value, optional = false) => {
    requireThat(typeof value === "boolean" || (optional && value === undefined));
    return value ? 1 : 0;
  };
  function code(value, choices) {
    const n = choices.indexOf(value);
    requireThat(n >= 0);
    return n;
  }
  function encode64(ascii) {
    return btoa(ascii).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function decode64(text) {
    const ascii = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    requireThat(encode64(ascii) === text);
    return ascii;
  }
  function flattenPositions(points, max, toIndex) {
    requireThat(Array.isArray(points) && points.length <= max);
    const indices = points.map(toIndex);
    requireThat(new Set(indices).size === indices.length);
    if (!indices.length) return "";
    const mask = Array(max).fill("0");
    for (const index of indices) mask[index] = "1";
    return mask.join("");
  }
  function readTiles(tiles, size) {
    requireThat(typeof tiles === "string" && tiles.length === size && /^[012]+$/.test(tiles));
    return Array.from(tiles, Number);
  }
  function readMask(mask, board, winner, both, toPoint) {
    requireThat(typeof mask === "string" && (mask === "" || (mask.length === board.length && /^[01]+$/.test(mask) && mask.includes("1"))));
    requireThat(mask === "" || winner > 0 || both);
    const winning = [];
    for (let i = 0; i < mask.length; i++) {
      if (mask[i] !== "1") continue;
      requireThat(winner ? board[i] === winner : board[i] !== 0);
      winning.push(toPoint(i));
    }
    return winning;
  }

  function verifyMarkedLines(mask, board, target, winner, dimensions) {
    if (!mask) return;
    // A coordinate and a color alone do not prove a win. Every highlighted
    // cell must be part of a complete marked line. No replay is required.
    const steps = dimensions.map((_, i) => dimensions.slice(0, i).reduce((a, b) => a * b, 1));
    let vectors = [[]];
    for (const _ of dimensions) vectors = vectors.flatMap(v => [-1, 0, 1].map(n => [...v, n]));
    vectors = vectors.filter(v => v.find(Boolean) === 1);
    const owners = new Set();
    for (let i = 0; i < mask.length; i++) {
      if (mask[i] !== "1") continue;
      const owner = board[i];
      owners.add(owner);
      const here = dimensions.map((d, j) => Math.floor(i / steps[j]) % d);
      requireThat(vectors.some(vector => {
        let run = 1;
        for (const sign of [-1, 1]) for (let n = 1; n < target; n++) {
          const point = here.map((v, j) => v + n * sign * vector[j]);
          if (point.some((v, j) => v < 0 || v >= dimensions[j])) break;
          const index = point.reduce((sum, v, j) => sum + v * steps[j], 0);
          if (board[index] !== owner || mask[index] !== "1") break;
          run++;
        }
        return run >= target;
      }));
    }
    requireThat(winner ? owners.size === 1 : owners.size === 2);
  }

  function pack2d(s) {
    const { rows, columns } = s;
    requireThat(int(rows, 3, 7) && int(columns, 3, 7) && Array.isArray(s.board) && s.board.length === rows);
    requireThat(s.board.every(row => Array.isArray(row) && row.length === columns && row.every(n => int(n, 0, 2))));
    const toIndex = p => {
      requireThat(Array.isArray(p) && p.length === 2 && int(p[0], 0, rows - 1) && int(p[1], 0, columns - 1));
      return p[0] * columns + p[1];
    };
    requireThat(Array.isArray(s.scores) && s.scores.length === 2);
    return [rows, columns, s.target, code(s.variant, ["classic", "rotate"]), s.orientation,
      code(s.angle, [180, 90]), code(s.rotationPolicy, ["required", "optional"]),
      flag(s.clearRows), s.pointLimit, ...s.scores, s.turn, s.moves, flag(s.manualVictory, true), s.actor ?? 0,
      s.winner, code(s.drawReason, DRAWS), code(s.finishReason, REASONS), flag(s.draws),
      s.last === null ? -1 : toIndex(s.last), s.board.flat().join(""),
      flattenPositions(s.winning, rows * columns, toIndex)];
  }
  function unpack2d(data) {
    requireThat(Array.isArray(data) && data.length === 22);
    const [rows, columns, target, variant, orientation, angle, policy, clear, pointLimit, s1, s2,
      turn, moves, manual, actor, winner, drawReason, finishReason, draws, last, tiles, mask] = data;
    requireThat(int(rows, 3, 7) && int(columns, 3, 7) && int(target, 3, Math.min(5, Math.max(rows, columns))));
    requireThat([variant, angle, policy, clear, manual, draws].every(bit) && int(turn, 1, 2) && int(actor, 0, 2));
    requireThat([0, 90, 180, 270].includes(orientation) && (variant || orientation === 0) && (angle || orientation % 180 === 0));
    requireThat(int(moves, 0, MAX_TURNS) && (moves > 0 || actor === 0) && int(winner, 0, 2));
    requireThat(int(drawReason, 0, DRAWS.length - 1) && int(finishReason, 0, REASONS.length - 1));
    requireThat((draws === 1) === (drawReason > 0) && !(draws && winner));
    requireThat(pointLimit === null || (clear && int(pointLimit, 1, 9999)));
    requireThat([s1, s2].every(n => int(n, 0, 100000)) && (pointLimit !== null || (s1 === 0 && s2 === 0)));
    requireThat(!winner || finishReason > 0);
    requireThat(!finishReason || winner || drawReason === 1);
    requireThat(finishReason !== 6 || (manual && winner === actor));
    requireThat(drawReason !== 1 || (!manual && finishReason > 0));
    requireThat(finishReason !== 5 || (pointLimit !== null && (winner === 1 ? s1 >= pointLimit && s1 > s2 : s2 >= pointLimit && s2 > s1)));
    const flat = readTiles(tiles, rows * columns);
    const stones = flat.filter(Boolean).length;
    requireThat(stones <= moves && (clear || variant && policy || stones === moves));
    requireThat(drawReason !== 2 || (stones === flat.length && (!manual || actor === 0)));
    requireThat(stones < flat.length || winner || draws);
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < columns; c++) {
      requireThat(!flat[r * columns + c] || flat[(r + 1) * columns + c]);
    }
    requireThat(int(last, -1, flat.length - 1) && (last < 0 || flat[last] !== 0));
    const at = i => [Math.floor(i / columns), i % columns];
    const winning = readMask(mask, flat, winner, drawReason === 1, at);
    verifyMarkedLines(mask, flat, target, winner, [columns, rows]);
    requireThat((winner ? (finishReason === 5 || winning.length >= target) : (drawReason === 1 ? winning.length >= 2 * target : true)) &&
      (finishReason !== 5 || !winning.length));
    return {
      rows, columns, target, variant: variant ? "rotate" : "classic", orientation, angle: angle ? 90 : 180,
      rotationPolicy: policy ? "optional" : "required", clearRows: Boolean(clear), pointLimit, scores: [s1, s2],
      turn, moves, manualVictory: Boolean(manual), actor, winner, winning, draws: Boolean(draws),
      drawReason: DRAWS[drawReason], finishReason: REASONS[finishReason], stones, last: last < 0 ? null : at(last),
      board: Array.from({ length: rows }, (_, r) => flat.slice(r * columns, (r + 1) * columns)),
    };
  }
  function cubeIndex(size, x, y, z) {
    requireThat([x, y, z].every(v => int(v, 0, size - 1)));
    return x + size * (y + size * z);
  }
  function cubePoint(n, i) {
    return { x: i % n, y: Math.floor(i / n) % n, z: Math.floor(i / n ** 2) };
  }
  function packCube(s) {
    const { size, last } = s;
    requireThat(s.stage === undefined || s.stage === "settled");
    requireThat(int(size, 3, 7) && Array.isArray(s.board) && s.board.length === size ** 3 && s.board.every(n => int(n, 0, 2)));
    let lastCode = -1;
    let lastPlayer = 0;
    if (last !== null) {
      requireThat(object(last));
      lastCode = last.type === "drop" ? cubeIndex(size, last.x, last.y, last.z) :
        (last.type === "tilt" ? size ** 3 + code(last.direction, TILTS) : fail());
      lastPlayer = last.player;
    }
    return [size, s.target, code(s.variant, ["classic", "tilt"]), flag(s.manualWin, true), s.turn, s.turns,
      s.winner, flag(s.draw), lastCode, lastPlayer, s.board.join(""),
      flattenPositions(s.winning, size ** 3, p => {
        requireThat(object(p));
        return cubeIndex(size, p.x, p.y, p.z);
      }),
      flag(s.clearPlanes, true), code(s.tiltAngle ?? 90, [90, 180]), code(s.tiltPolicy ?? "optional", ["optional", "required"]),
      s.actor ?? 0, code(s.drawReason === undefined ? (s.draw ? (s.winning.length ? "both" : "full") : null) : s.drawReason, DRAWS)];
  }
  function unpackCube(data, legacy) {
    requireThat(Array.isArray(data) && data.length === (legacy ? 12 : 17));
    const [size, target, tilt, manual, turn, turns, winner, draw, last, lastPlayer, tiles, mask,
      clear = 0, angle = 0, policy = 0, actor = (winner || draw ? lastPlayer : 0),
      drawReason = (draw ? (mask ? 1 : 2) : 0)] = data;
    requireThat(int(size, 3, 7) && int(target, 3, Math.min(5, size)) && [tilt, manual, draw, clear, angle, policy].every(bit));
    requireThat(int(turn, 1, 2) && int(turns, 0, MAX_TURNS) && int(winner, 0, 2) && !(winner && draw));
    requireThat(int(actor, 0, 2) && (turns || actor === 0) && int(drawReason, 0, DRAWS.length - 1));
    requireThat(Boolean(draw) === (drawReason > 0) && (drawReason !== 1 || !manual));
    const total = size ** 3;
    const board = readTiles(tiles, total);
    const stones = board.filter(Boolean).length;
    requireThat(stones <= turns && (tilt || clear || stones === turns));
    if (!tilt || policy) requireThat(clear ? (turns - stones) % size ** 2 === 0 : stones === turns);
    requireThat(stones < total || winner || draw);
    requireThat(int(last, -1, total + (tilt ? 4 : -1)));
    if (last >= total) requireThat(angle ? last === total + 4 : last < total + 4);
    if (clear && !winner && !draw) {
      // With gravity, any full layer also makes the base full. The base
      // must be cleared before sharing an ongoing game.
      let baseFull = true;
      for (let z = 0; z < size && baseFull; z++) for (let x = 0; x < size; x++) {
        if (!board[x + size ** 2 * z]) { baseFull = false; break; }
      }
      requireThat(!baseFull);
    }
    requireThat(last < 0 ? lastPlayer === 0 : (turns > 0 && int(lastPlayer, 1, 2)));
    requireThat(last < 0 || last >= total || board[last] === lastPlayer);
    for (let z = 0; z < size; z++) for (let y = 1; y < size; y++) for (let x = 0; x < size; x++) {
      const i = x + size * (y + size * z);
      requireThat(!board[i] || board[i - size]);
    }
    const winning = readMask(mask, board, winner, drawReason === 1, i => cubePoint(size, i));
    verifyMarkedLines(mask, board, target, winner, [size, size, size]);
    requireThat(!winner || winning.length >= target);
    requireThat(drawReason !== 1 || winning.length >= 2 * target);
    requireThat(drawReason !== 2 || (stones === total && !winning.length && !clear));
    let lastMove = null;
    if (last >= 0) lastMove = last >= total ? { type: "tilt", direction: TILTS[last - total], player: lastPlayer } :
      { type: "drop", ...cubePoint(size, last), player: lastPlayer };
    return {
      size, target, variant: tilt ? "tilt" : "classic", manualWin: Boolean(manual), turn, turns, winner, draw: Boolean(draw),
      winning, last: lastMove, board, stage: "settled", actor, drawReason: DRAWS[drawReason],
      clearPlanes: Boolean(clear), tiltAngle: angle ? 180 : 90, tiltPolicy: policy ? "required" : "optional",
    };
  }
  function unpack(value) {
    requireThat(Array.isArray(value) && value.length === 5);
    const [version, c, palette, starter, board] = value;
    requireThat((version === 1 || (version === 2 && c === 1)) && bit(c) && int(palette, 0, PALETTES.length - 1) && int(starter, 1, 2));
    return { kind: c ? "cube" : "2d", state: c ? unpackCube(board, version === 1) : unpack2d(board), settings: { palette: PALETTES[palette], starter } };
  }
  function encode(input) {
    try {
      requireThat(object(input) && own(input, "kind") && own(input, "state") && object(input.state));
      const kind = code(input.kind, ["2d", "cube"]);
      const settings = input.settings ?? {};
      requireThat(object(settings));
      const data = [kind ? 2 : 1, kind, code(settings.palette ?? "mint", PALETTES), settings.starter ?? 1, kind ? packCube(input.state) : pack2d(input.state)];
      unpack(data);
      const token = encode64(JSON.stringify(data));
      requireThat(token.length <= MAX_TOKEN);
      return PREFIX + token;
    } catch { return null; }
  }
  function decode(hash) {
    try {
      requireThat(typeof hash === "string" && hash.startsWith(PREFIX) && hash.length <= PREFIX.length + MAX_TOKEN);
      const token = hash.slice(PREFIX.length);
      requireThat(/^[A-Za-z0-9_-]+$/.test(token));
      return unpack(JSON.parse(decode64(token)));
    } catch { return null; }
  }
  function hasSharedState(hash) {
    return typeof hash === "string" && hash.startsWith(PREFIX);
  }

  const api = Object.freeze({ encode, decode, hasSharedState });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.VierShareState = api;
})(globalThis);


