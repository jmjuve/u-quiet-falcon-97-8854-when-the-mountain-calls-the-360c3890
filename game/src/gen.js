// gen.js — builds one seeded mountain pass: nine connected regions on a 3x3
// grid, a snake route 1..9 through them, the gear chain that opens each
// gate, the quest, and the plan for how the pass changes on the way back.
// Nothing here is random at run time: one seed, one pass, every time.
import {
  MAP_W, MAP_H, REGIONS, GEAR, QUESTS, QUEST_KEYS,
  T_WALL, T_FLOOR, T_SCREE, T_RAPIDS, T_GATE, T_RUBBLE, T_CRACK,
  T_PINE, T_SNOW, T_SHRINE, T_STONE, T_EXIT,
} from './config.js';
import { createRandom } from './random.js';

// Region number at grid position (gx, gy): the route snakes row by row.
const GRID = [[1, 2, 3], [6, 5, 4], [7, 8, 9]];
const POS = { 1: [0, 0], 2: [1, 0], 3: [2, 0], 4: [2, 1], 5: [1, 1], 6: [0, 1], 7: [0, 2], 8: [1, 2], 9: [2, 2] };
// Consecutive pairs on the route, and the grid-adjacent pairs it does not use.
const ROUTE = [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9]];
const SHORTCUTS = [[1, 6], [2, 5], [5, 8]];

function zone(gx, gy) { return { x0: gx * 22, y0: gy * 11, w: 21, h: 10 }; }

export function createPass(seed) {
  const rng = createRandom(seed);
  const questKey = rng.pick(QUEST_KEYS);
  const quest = QUESTS[questKey];
  const grid = Array.from({ length: MAP_H }, () => Array(MAP_W).fill(T_WALL));
  const regionOf = Array.from({ length: MAP_H }, () => Array(MAP_W).fill(0));
  const rooms = {};
  const gates = [];
  const corridors = []; // {a, b, cells: [[x,y]...]} route corridors, for the avalanche

  const at = (x, y) => grid[y][x];
  const set = (x, y, t, region = 0) => { grid[y][x] = t; if (region) regionOf[y][x] = region; };

  // --- rooms: one per region, random inset inside its zone ---
  for (let n = 1; n <= 9; n += 1) {
    const [gx, gy] = POS[n];
    const z = zone(gx, gy);
    const ix = rng.int(1, 2);
    const iy = rng.int(1, 2);
    const room = {
      x0: z.x0 + ix, y0: z.y0 + iy,
      x1: z.x0 + z.w - 1 - ix, y1: z.y0 + z.h - 1 - iy,
    };
    rooms[n] = room;
    for (let y = room.y0; y <= room.y1; y += 1) {
      for (let x = room.x0; x <= room.x1; x += 1) set(x, y, T_FLOOR, n);
    }
  }

  // --- corridors along the route, one gate each guarding the far region ---
  function carveCorridor(a, b) {
    const [agx, agy] = POS[a];
    const [bgx, bgy] = POS[b];
    const ra = rooms[a];
    const rb = rooms[b];
    const cells = [];
    if (agy === bgy) {
      // Horizontal: west room's east edge to east room's west edge.
      const west = agx < bgx ? a : b;
      const east = agx < bgx ? b : a;
      const rw = rooms[west];
      const re = rooms[east];
      const y = rng.int(Math.max(rw.y0, re.y0), Math.min(rw.y1, re.y1));
      for (let x = rw.x1; x <= re.x0; x += 1) {
        cells.push([x, y]);
        set(x, y, T_FLOOR, east);
      }
      const gx = rw.x1 + 1; // the single gap column between the zones
      set(gx, y, T_GATE, east);
      gates.push({ x: gx, y, region: east, gear: REGIONS[east - 1].gate });
    } else {
      // Vertical: north room's south edge to south room's north edge.
      const north = agy < bgy ? a : b;
      const south = agy < bgy ? b : a;
      const rn = rooms[north];
      const rs = rooms[south];
      const x = rng.int(Math.max(rn.x0, rs.x0), Math.min(rn.x1, rs.x1));
      for (let y = rn.y1; y <= rs.y0; y += 1) {
        cells.push([x, y]);
        set(x, y, T_FLOOR, south);
      }
      const gy = rn.y1 + 1; // the single gap row between the zones
      set(x, gy, T_GATE, south);
      gates.push({ x, y: gy, region: south, gear: REGIONS[south - 1].gate });
    }
    corridors.push({ a, b, cells });
  }
  for (const [a, b] of ROUTE) carveCorridor(a, b);

  // --- region flavour: terrain sprinkled on bare floor ---
  function floorCells(n) {
    const out = [];
    const r = rooms[n];
    for (let y = r.y0; y <= r.y1; y += 1) {
      for (let x = r.x0; x <= r.x1; x += 1) {
        if (at(x, y) === T_FLOOR) out.push([x, y]);
      }
    }
    return out;
  }
  function sprinkle(n, glyph, count) {
    const cells = floorCells(n);
    for (let i = 0; i < count && cells.length > 0; i += 1) {
      const [x, y] = cells.splice(rng.int(0, cells.length - 1), 1)[0];
      set(x, y, glyph, n);
    }
  }
  sprinkle(2, T_PINE, 6);
  sprinkle(5, T_SNOW, 10);
  sprinkle(9, T_SNOW, 8);
  sprinkle(7, T_SCREE, 6);
  sprinkle(8, T_SCREE, 8);
  sprinkle(1, T_PINE, 3);
  // The Crossing: a band of rapids across the room, east-west.
  {
    const r = rooms[3];
    const y = Math.floor((r.y0 + r.y1) / 2);
    for (let x = r.x0; x <= r.x1; x += 1) {
      if (at(x, y) === T_FLOOR) set(x, y, T_RAPIDS, 3);
      if (at(x, y + 1) === T_FLOOR) set(x, y + 1, T_RAPIDS, 3);
    }
  }

  // --- fixed points: start, exit, clue stone, shrines ---
  const r1 = rooms[1];
  const start = { x: r1.x0 + 1, y: Math.floor((r1.y0 + r1.y1) / 2) };
  const exit = { x: r1.x0, y: start.y };
  set(exit.x, exit.y, T_EXIT, 1);
  const r9 = rooms[9];
  const shrine = { x: r9.x1 - 1, y: Math.floor((r9.y0 + r9.y1) / 2) };
  set(shrine.x, shrine.y, T_SHRINE, 9);
  const stone = { x: r1.x1 - 2, y: r1.y0 + 1 };
  set(stone.x, stone.y, T_STONE, 1);

  // --- gear, one piece per region on its floor, far from the entrance ---
  const gearItems = [];
  function placeOnFloor(n, glyph) {
    const cells = floorCells(n).filter(([x, y]) => {
      // Keep gear off the room's west edge (the way in) so it is found by exploring.
      const r = rooms[n];
      return x > r.x0 + 2;
    });
    const [x, y] = cells.length > 0
      ? cells[rng.int(0, cells.length - 1)]
      : [rooms[n].x1 - 1, rooms[n].y1 - 1];
    return { x, y };
  }
  for (const [key, g] of Object.entries(GEAR)) {
    const p = placeOnFloor(g.foundIn, g.glyph);
    gearItems.push({ kind: 'gear', key, x: p.x, y: p.y, taken: false });
  }

  // --- pickups: rations and spare throwing stones ---
  const pickups = [];
  function addPickup(kind, n, amount) {
    const cells = floorCells(n);
    if (cells.length === 0) return;
    const [x, y] = cells[rng.int(0, cells.length - 1)];
    pickups.push({ kind, x, y, amount });
  }
  addPickup('ration', 1, 1);
  addPickup('ration', 3, 1);
  addPickup('ration', 5, 1);
  addPickup('ration', 7, 1);
  addPickup('ration', 8, 1);
  addPickup('stones', 2, 3);
  addPickup('stones', 4, 3);
  addPickup('stones', 7, 3);

  // --- foes, seeded per region ---
  const foes = [];
  function addFoe(kind, n) {
    const cells = floorCells(n).filter(([x, y]) => {
      const d = Math.abs(x - start.x) + Math.abs(y - start.y);
      return d > 4 && !(x === shrine.x && y === shrine.y);
    });
    if (cells.length === 0) return;
    const [x, y] = cells[rng.int(0, cells.length - 1)];
    foes.push({ kind, x, y, hp: 0, alive: true }); // hp filled by world.js
  }
  for (let i = 0; i < 3; i += 1) addFoe('wolf', 2);
  for (let i = 0; i < 2; i += 1) addFoe('wolf', 3);
  for (let i = 0; i < 4; i += 1) addFoe('bat', 4);
  for (let i = 0; i < 2; i += 1) addFoe('wolf', 5);
  for (let i = 0; i < 3; i += 1) addFoe('wraith', 6);
  for (let i = 0; i < 3; i += 1) addFoe('wolf', 7);
  addFoe('golem', 7);
  for (let i = 0; i < 2; i += 1) addFoe('golem', 8);
  if (questKey === 'beast') {
    foes.push({ kind: 'beast', x: shrine.x - 2, y: shrine.y, hp: 0, alive: true });
  } else {
    addFoe('golem', 9);
  }

  // --- the true clue: names the summit, the quest and the gear it needs ---
  const clue = questKey === 'relic'
    ? 'THE RELIC SLEEPS AT THE SUMMIT SHRINE, PAST THE DEN. EACH GATE ASKS FOR ONE THING: ROPE, LANTERN, CLOAK, WARD, BLADE.'
    : questKey === 'curse'
      ? 'THE CURSE BREAKS ONLY AT THE SUMMIT SHRINE, AND ONLY WITH THE WARD CHARM IN HAND. THE WARD WAITS IN THE SHRINE OF ECHOES.'
      : 'THE BEAST NESTS AT THE SUMMIT. NO EDGE BUT SILVER WOUNDS IT — THE BLADE WAITS IN THE SHRINE OF ECHOES.';

  // --- the return-journey change, planned now, applied when the quest ends ---
  // Collapse two middle route corridors and open shortcut cracks; the pair is
  // chosen by search so the summit always stays connected to the trailhead.
  function connected(blocked, cracks) {
    const edges = new Map();
    for (let n = 1; n <= 9; n += 1) edges.set(n, new Set());
    for (const [a, b] of ROUTE) {
      if (blocked.has(`${a}-${b}`)) continue;
      edges.get(a).add(b);
      edges.get(b).add(a);
    }
    for (const [a, b] of cracks) {
      edges.get(a).add(b);
      edges.get(b).add(a);
    }
    const seen = new Set([9]);
    const stack = [9];
    while (stack.length > 0) {
      const n = stack.pop();
      for (const m of edges.get(n)) {
        if (!seen.has(m)) { seen.add(m); stack.push(m); }
      }
    }
    return seen.has(1);
  }
  let collapse = [];
  let cracks = [];
  const middle = ['3-4', '4-5', '5-6', '6-7'];
  outer: for (let i = 0; i < middle.length; i += 1) {
    for (let j = i + 1; j < middle.length; j += 1) {
      const blocked = new Set([middle[i], middle[j]]);
      for (let k = 0; k < SHORTCUTS.length; k += 1) {
        for (let l = k + 1; l < SHORTCUTS.length; l += 1) {
          const pair = [SHORTCUTS[k], SHORTCUTS[l]];
          if (connected(blocked, pair)) {
            collapse = [middle[i], middle[j]];
            cracks = pair;
            break outer;
          }
        }
      }
    }
  }
  // Crack corridors, carved only when the mountain answers.
  function crackCells(a, b) {
    const [agx, agy] = POS[a];
    const [bgx, bgy] = POS[b];
    const ra = rooms[a];
    const rb = rooms[b];
    const cells = [];
    if (agy === bgy) {
      const west = agx < bgx ? a : b;
      const east = agx < bgx ? b : a;
      const rw = rooms[west];
      const re = rooms[east];
      const y = Math.floor((Math.max(rw.y0, re.y0) + Math.min(rw.y1, re.y1)) / 2);
      for (let x = rw.x1; x <= re.x0; x += 1) cells.push([x, y]);
    } else {
      const north = agy < bgy ? a : b;
      const south = agy < bgy ? b : a;
      const rn = rooms[north];
      const rs = rooms[south];
      const x = Math.floor((Math.max(rn.x0, rs.x0) + Math.min(rn.x1, rs.x1)) / 2);
      for (let y = rn.y1; y <= rs.y0; y += 1) cells.push([x, y]);
    }
    return cells;
  }
  const crackPlan = cracks.map(([a, b]) => ({ a, b, cells: crackCells(a, b) }));

  return {
    seed, questKey, quest, clue,
    grid, regionOf, rooms, gates, corridors, gearItems, pickups, foes,
    start, exit, stone, shrine,
    relic: questKey === 'relic' ? { x: shrine.x, y: shrine.y, taken: false } : null,
    collapse, crackPlan,
  };
}
