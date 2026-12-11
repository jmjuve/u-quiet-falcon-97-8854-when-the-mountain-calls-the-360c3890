// shots.js — the screenshot scenes behind ?shot=start|play|return|end. Each
// one plays the real rules forward from a fresh world, steered by a small
// autopilot that walks the seeded pass with breadth-first search, picks up
// gear, reads the clue stone, fights what blocks the path and eats when hurt,
// so every frame is what a real game looks like and the same seed always
// gives the same frame.
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const DIRS = [[0, -1], [-1, 0], [0, 1], [1, 0]];

function key(x, y) { return `${x},${y}`; }

// Breadth-first path from the player to the nearest tile matching `goal`,
// walking only where the player may step (gates answer to the gear held).
// `adjacent` stops one tile short of the goal, for approaching a foe.
// The search first routes around foes entirely — a foe is only walked
// through when it holds a chokepoint, so the autopilot fights by necessity
// and not out of habit.
function findPath(world, goal, adjacent = false) {
  return findPathAvoiding(world, goal, adjacent, true)
    ?? findPathAvoiding(world, goal, adjacent, false);
}

function findPathAvoiding(world, goal, adjacent, avoidFoes) {
  const s = world.state;
  const seen = new Set([key(s.x, s.y)]);
  const prev = new Map();
  const queue = [[s.x, s.y]];
  function passable(x, y) {
    const enter = world.canEnter(x, y);
    return enter.ok;
  }
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    if ((x !== s.x || y !== s.y) && goal(x, y)) {
      const path = [];
      let cur = key(x, y);
      while (cur !== key(s.x, s.y)) {
        const [cx, cy] = cur.split(',').map(Number);
        path.unshift([cx, cy]);
        cur = prev.get(cur);
      }
      if (adjacent && path.length > 0) path.pop();
      return path;
    }
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (seen.has(key(nx, ny))) continue;
      if (!passable(nx, ny)) continue;
      if (avoidFoes && world.foeAt(nx, ny)) continue;
      seen.add(key(nx, ny));
      prev.set(key(nx, ny), key(x, y));
      queue.push([nx, ny]);
    }
  }
  return null;
}

function stepToward(world, path) {
  if (!path || path.length === 0) return false;
  const s = world.state;
  const [nx, ny] = path[0];
  return world.step({ type: 'move', dx: nx - s.x, dy: ny - s.y });
}

function nearestFoe(world) {
  const s = world.state;
  let best = null;
  let bestDist = Infinity;
  for (const foe of s.foes) {
    if (!foe.alive) continue;
    const d = Math.abs(foe.x - s.x) + Math.abs(foe.y - s.y);
    if (d < bestDist) { bestDist = d; best = foe; }
  }
  return best;
}

// One autopilot turn. `objectives` is a list of goals, tried in order; the
// first reachable one is pursued. A goal is {goal(x,y), adjacent, done()}.
function autopilotTurn(world, objectives, fightMode = true) {
  const s = world.state;
  if (s.phase === 'dead' || s.phase === 'won') return false;
  // Eat before anything else when hurt and able.
  if (s.hp <= 12 && s.rations > 0) {
    if (world.step({ type: 'eat' })) return true;
  }
  // Snipe: a foe lined up two to four tiles away in a straight row or
  // column, with a clear throw, is worth a stone — it arrives hurt, or
  // never does. (Distance one is the bump's job, for full damage.)
  if (s.stones > 0) {
    for (const [dx, dy] of DIRS) {
      let x = s.x + dx;
      let y = s.y + dy;
      for (let i = 2; i <= 4; i += 1) {
        x += dx;
        y += dy;
        const foe = world.foeAt(x, y);
        if (foe) {
          world.step({ type: 'throw', dx, dy });
          return true;
        }
        if (!world.canEnter(x, y).ok) break;
      }
    }
  }
  // A foe beside the player gets fought: bump for full damage, and finish
  // the weakest one first, so the pack thins instead of surrounding.
  const adjacent = s.foes
    .filter((f) => f.alive && Math.abs(f.x - s.x) + Math.abs(f.y - s.y) === 1)
    .sort((a, b) => a.hp - b.hp);
  const adj = adjacent[0];
  if (adj && fightMode) {
    world.step({ type: 'move', dx: adj.x - s.x, dy: adj.y - s.y });
    return true;
  }
  for (const obj of objectives) {
    if (obj.done && obj.done()) continue;
    const path = findPath(world, obj.goal, obj.adjacent);
    if (path && path.length > 0) return stepToward(world, path);
    if (path && path.length === 0 && obj.adjacent) return true; // already there
  }
  // No road: wait a turn and let the mountain move.
  world.step({ type: 'wait' });
  return true;
}

function climbObjectives(world) {
  const s = world.state;
  const pass = world.pass;
  const list = [];
  list.push({
    // The goal tiles are already beside the stone: walk onto one of them.
    // (No `adjacent` flag here — that would stop the player one tile short,
    // where the stone cannot be read.)
    goal: (x, y) => Math.abs(x - pass.stone.x) + Math.abs(y - pass.stone.y) === 1,
    done: () => s.clueKnown,
  });
  for (const gear of ['torch', 'rope', 'lantern', 'cloak', 'ward', 'blade']) {
    const item = s.gearItems.find((g) => g.key === gear && !g.taken);
    if (!item) continue;
    list.push({
      goal: (x, y) => x === item.x && y === item.y,
      done: () => s.gear.has(gear),
    });
  }
  list.push({
    goal: (x, y) => x === pass.shrine.x && y === pass.shrine.y,
    // Done when the quest is complete, or when the player stands on the
    // shrine: the curse is worked from there by finishQuest. (For the
    // beast, standing on the shrine is not enough — the beast must die.)
    done: () => s.phase === 'return'
      || ((s.x === pass.shrine.x && s.y === pass.shrine.y) && s.questKey !== 'beast'),
  });
  return list;
}

function playClimb(world, maxTurns, stopWhen) {
  for (let i = 0; i < maxTurns; i += 1) {
    if (world.state.phase === 'dead' || world.state.phase === 'won') break;
    if (world.state.phase === 'return') break; // quest done; the climb is over
    if (stopWhen && stopWhen()) break;
    const objectives = climbObjectives(world);
    if (objectives.every((o) => !o.done || o.done())) break; // nothing left to climb for
    const before = world.state.turns;
    autopilotTurn(world, objectives);
    if (world.state.turns === before) break; // stuck fast; do not spin
  }
}

// Exported for the playtest harness to trace and to unit-check.
export { autopilotTurn, findPath };
function finishQuest(world) {
  const s = world.state;
  if (s.questKey === 'curse' && s.phase === 'climb') {
    world.step({ type: 'interact' });
  }
}

export function stageShot(name, world) {
  world.reset();
  const s = world.state;
  if (name === 'start') {
    return { screen: SCREEN_TITLE };
  }
  if (name === 'play') {
    // Read the clue, take the torch, and stop beside a wolf in Pinewood with
    // the choice still open: fight, throw, or wait it out.
    const pass = world.pass;
    playClimb(world, 500, () => {
      const adj = s.foes.find((f) => f.alive && f.kind === 'wolf'
        && Math.abs(f.x - s.x) + Math.abs(f.y - s.y) === 1 && s.region >= 2);
      return Boolean(adj);
    });
    // If no wolf stood beside the player, walk to the nearest one instead.
    const adj = s.foes.find((f) => f.alive
      && Math.abs(f.x - s.x) + Math.abs(f.y - s.y) === 1);
    if (!adj) {
      const wolf = s.foes.filter((f) => f.alive && f.kind === 'wolf')
        .sort((a, b) => (Math.abs(a.x - s.x) + Math.abs(a.y - s.y))
          - (Math.abs(b.x - s.x) + Math.abs(b.y - s.y)))[0];
      if (wolf) {
        for (let i = 0; i < 200; i += 1) {
          const near = Math.abs(wolf.x - s.x) + Math.abs(wolf.y - s.y) === 1;
          if (near) break;
          const path = findPath(world, (x, y) => x === wolf.x && y === wolf.y, true);
          if (!path || path.length === 0) break;
          stepToward(world, path);
        }
      }
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'return') {
    // Finish the quest, then take a few steps home through the changed pass
    // while the mountain's answer is still on the screen.
    playClimb(world, 3000);
    finishQuest(world);
    if (s.phase === 'climb') {
      // The curse needs the shrine worked by hand; try once more up close.
      const path = findPath(world, (x, y) => x === world.pass.shrine.x && y === world.pass.shrine.y);
      if (path) stepToward(world, path);
      finishQuest(world);
    }
    const exitGoal = {
      goal: (x, y) => x === world.pass.exit.x && y === world.pass.exit.y,
    };
    for (let i = 0; i < 8 && s.phase === 'return'; i += 1) {
      autopilotTurn(world, [exitGoal]);
    }
    return { screen: s.phase === 'won' || s.phase === 'dead' ? SCREEN_OVER : SCREEN_PLAY };
  }
  // end: the whole run, to the trailhead or to the grave.
  playClimb(world, 3000);
  finishQuest(world);
  if (s.phase === 'climb') {
    const path = findPath(world, (x, y) => x === world.pass.shrine.x && y === world.pass.shrine.y);
    if (path) stepToward(world, path);
    finishQuest(world);
  }
  const exitGoal = {
    goal: (x, y) => x === world.pass.exit.x && y === world.pass.exit.y,
  };
  for (let i = 0; i < 3000 && s.phase === 'return'; i += 1) {
    autopilotTurn(world, [exitGoal]);
    if (s.phase === 'won' || s.phase === 'dead') break;
  }
  if (s.phase === 'return') {
    // The way home would not open: stop fighting, stop eating, and let the
    // mountain take the run — a real death, not a staged one.
    for (let i = 0; i < 600 && s.phase === 'return'; i += 1) {
      const foe = nearestFoe(world);
      if (!foe) break;
      if (Math.abs(foe.x - s.x) + Math.abs(foe.y - s.y) === 1) {
        world.step({ type: 'wait' });
      } else {
        const path = findPath(world, (x, y) => x === foe.x && y === foe.y, true);
        if (!path || path.length === 0) { world.step({ type: 'wait' }); continue; }
        stepToward(world, path);
      }
    }
  }
  return { screen: SCREEN_OVER };
}
