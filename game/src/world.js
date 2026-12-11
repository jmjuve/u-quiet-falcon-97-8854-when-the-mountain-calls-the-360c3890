// world.js — the rules of the pass: one keyboard turn at a time. The player
// moves, bumps to fight, throws stones, eats, or works the shrine; then the
// mountain answers: foes step, the blizzard bites, and the quest either
// stands or ends the run. Death ends the run; the trailhead ends it in glory.
import {
  MAP_W, MAP_H, PLAYER_HP, PLAYER_DMG, START_STONES, START_RATIONS,
  RATION_HEAL, STONE_DMG, SIGHT_NORMAL, SIGHT_DARK, SIGHT_LANTERN,
  REGIONS, GEAR, FOES,
  T_WALL, T_FLOOR, T_SCREE, T_RAPIDS, T_GATE, T_RUBBLE, T_CRACK,
  T_PINE, T_SNOW, T_SHRINE, T_STONE, T_EXIT,
} from './config.js';
import { createPass } from './gen.js';
import { createRandom } from './random.js';

const DIRS = [[0, -1], [-1, 0], [0, 1], [1, 0]];
const WALKABLE = new Set([
  T_FLOOR, T_SCREE, T_RAPIDS, T_GATE, T_CRACK, T_SNOW, T_SHRINE, T_STONE, T_EXIT,
]);
// '?' (clue stone) is a standing stone: read from beside it, not walked through.
const ENTERABLE = new Set([...WALKABLE].filter((t) => t !== T_STONE));

export function createWorld(seed) {
  const pass = createPass(seed);
  const rng = createRandom((seed ^ 0x9e3779b9) >>> 0);
  let state = null;

  function reset() {
    state = {
      seed, questKey: pass.questKey, quest: pass.quest, clue: pass.clue,
      clueKnown: false,
      x: pass.start.x, y: pass.start.y,
      hp: PLAYER_HP, maxHp: PLAYER_HP,
      stones: START_STONES, rations: START_RATIONS,
      gear: new Set(), turns: 0, kills: 0,
      region: 1, regionsVisited: new Set([1]),
      phase: 'climb', // climb -> return -> won | dead
      outcome: null, cause: null,
      relicTaken: false, curseBroken: false, beastSlain: false,
      summitOffering: false,
      banner: '', bannerTurns: 0,
      log: [],
      seen: new Set(),
    };
    // Fresh copies of the pass's mutable layers, so reset() is a true new run.
    state.grid = pass.grid.map((row) => row.slice());
    state.regionOf = pass.regionOf.map((row) => row.slice());
    state.gearItems = pass.gearItems.map((g) => ({ ...g }));
    state.pickups = pass.pickups.map((p) => ({ ...p }));
    state.foes = pass.foes.map((f) => ({
      ...f, hp: FOES[f.kind].hp,
      homeRegion: pass.regionOf[f.y][f.x] || 1,
    }));
    state.relic = pass.relic ? { ...pass.relic } : null;
    log('You stand at the Trailhead. The mountain calls.');
    log(`Quest: ${pass.quest.title}. Find the inscribed stone (?) — it tells the truth.`);
    updateSeen();
  }

  function log(msg) {
    state.log.push(msg);
    if (state.log.length > 6) state.log.shift();
  }

  function tileAt(x, y) {
    if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return T_WALL;
    return state.grid[y][x];
  }
  function regionAt(x, y) {
    if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return state.region;
    return state.regionOf[y][x] || state.region;
  }
  function foeAt(x, y) {
    return state.foes.find((f) => f.alive && f.x === x && f.y === y) || null;
  }
  function sightRadius() {
    if (state.region === 4 && !state.gear.has('lantern')) return SIGHT_DARK;
    if (state.gear.has('lantern')) return SIGHT_LANTERN;
    return SIGHT_NORMAL;
  }
  function updateSeen() {
    const r = sightRadius();
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.abs(dx) + Math.abs(dy) > r) continue;
        const x = state.x + dx;
        const y = state.y + dy;
        if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue;
        state.seen.add(`${x},${y}`);
      }
    }
  }
  function isSeen(x, y) { return state.seen.has(`${x},${y}`); }
  function isVisible(x, y) {
    return Math.abs(x - state.x) + Math.abs(y - state.y) <= sightRadius();
  }
  function hasGear(key) { return state.gear.has(key); }

  // Can the player step onto (x, y)? Gates answer to gear, rubble never opens.
  function canEnter(x, y) {
    const t = tileAt(x, y);
    if (!ENTERABLE.has(t)) return { ok: false, why: t === T_RUBBLE ? 'Avalanche rubble blocks the way.' : 'Solid rock.' };
    if (t === T_GATE) {
      const gate = pass.gates.find((g) => g.x === x && g.y === y);
      if (gate && gate.gear && !hasGear(gate.gear)) {
        return { ok: false, why: `The gate will not open — you need the ${GEAR[gate.gear].name}.` };
      }
    }
    return { ok: true };
  }

  function playerDamage(foe) {
    let dmg = PLAYER_DMG;
    if (hasGear('blade')) dmg = foe.kind === 'beast' ? 5 : 4;
    if (hasGear('torch') && foe.kind === 'wolf') dmg += 1;
    if (foe.kind === 'beast' && !hasGear('blade')) return 0;
    return dmg;
  }

  function attackFoe(foe) {
    const dmg = playerDamage(foe);
    if (dmg === 0) {
      log('Your weapon glances off the beast’s hide — only silver wounds it.');
      return;
    }
    foe.hp -= dmg;
    log(`You strike the ${FOES[foe.kind].name} for ${dmg}.`);
    if (foe.hp <= 0) {
      foe.alive = false;
      state.kills += 1;
      log(`The ${FOES[foe.kind].name} falls. (${state.kills} slain)`);
      if (foe.kind === 'beast') {
        state.beastSlain = true;
        completeQuest('The beast is driven out. The mountain goes quiet.');
      }
    }
  }

  function hurtPlayer(dmg, cause) {
    state.hp -= dmg;
    if (state.hp <= 0) {
      state.hp = 0;
      state.phase = 'dead';
      state.cause = cause;
      state.outcome = `Slain by ${cause} on turn ${state.turns}, in region ${state.region} (${REGIONS[state.region - 1].name}).`;
      log(`You fall. ${state.outcome}`);
    }
  }

  function foesAct() {
    for (const foe of state.foes) {
      if (!foe.alive || state.phase === 'dead' || state.phase === 'won') continue;
      const def = FOES[foe.kind];
      if (state.turns % def.every !== 0) continue;
      const dist = Math.abs(foe.x - state.x) + Math.abs(foe.y - state.y);
      if (dist === 1) {
        let dmg = def.dmg;
        if (foe.kind === 'wraith' && hasGear('ward')) dmg = Math.max(1, Math.floor(dmg / 2));
        if (foe.kind === 'wolf' && hasGear('torch')) dmg = Math.max(1, dmg - 1);
        log(`The ${def.name} hits you for ${dmg}.`);
        hurtPlayer(dmg, `a ${def.name}`);
        if (state.phase === 'dead') return;
        continue;
      }
      if (dist > (def.chase ?? 8)) continue;
      // Foes hold their own ground: they chase within their home region, and
      // only a step or two beyond it. Crossing a gate shakes a pursuer off —
      // retreat is a real tactic, not a slower way to die. A foe with
      // nothing to chase patrols instead of camping a corridor.
      if (foe.homeRegion !== state.region && dist > 3) {
        if (rng.chance(0.25)) {
          const [dx, dy] = DIRS[Math.floor(rng.next() * DIRS.length)];
          const nx = foe.x + dx;
          const ny = foe.y + dy;
          if (ENTERABLE.has(tileAt(nx, ny)) && !foeAt(nx, ny)
              && !(nx === state.x && ny === state.y)) {
            foe.x = nx;
            foe.y = ny;
          }
        }
        continue;
      }
      // Step toward the player; bats wander, golems lumber straight.
      const dirs = [[0, -1], [-1, 0], [0, 1], [1, 0]];
      let best = null;
      let bestDist = dist;
      for (const [dx, dy] of dirs) {
        const nx = foe.x + dx;
        const ny = foe.y + dy;
        if (!ENTERABLE.has(tileAt(nx, ny)) || foeAt(nx, ny)) continue;
        if (nx === state.x && ny === state.y) continue;
        const d = Math.abs(nx - state.x) + Math.abs(ny - state.y);
        if (def.erratic) {
          if (rng.chance(0.5) && d <= dist) { best = [nx, ny]; break; }
          continue;
        }
        if (d < bestDist) { bestDist = d; best = [nx, ny]; }
      }
      if (best) {
        // Wolves will not close with a lit torch: they circle at arm's
        // length and only bite what comes to them. The torch is protection
        // you can read, not just a smaller number.
        const nd = Math.abs(best[0] - state.x) + Math.abs(best[1] - state.y);
        if (!(foe.kind === 'wolf' && hasGear('torch') && nd === 1)) {
          foe.x = best[0];
          foe.y = best[1];
        }
      }
    }
  }

  function checkClueStone() {
    if (state.clueKnown) return;
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (tileAt(state.x + dx, state.y + dy) === T_STONE) {
          state.clueKnown = true;
          log(`The inscribed stone reads: ${pass.clue}`);
          return;
        }
      }
    }
  }

  function collectHere() {
    const gear = state.gearItems.find((g) => !g.taken && g.x === state.x && g.y === state.y);
    if (gear) {
      gear.taken = true;
      state.gear.add(gear.key);
      log(`Found: ${GEAR[gear.key].name}. ${GEAR[gear.key].text}`);
    }
    const pick = state.pickups.find((p) => p.x === state.x && p.y === state.y);
    if (pick) {
      state.pickups.splice(state.pickups.indexOf(pick), 1);
      if (pick.kind === 'ration') { state.rations += 1; log('Picked up a ration. (E to eat, restores 6.)'); }
      else { state.stones += pick.amount; log(`Picked up ${pick.amount} throwing stones. (T then a direction.)`); }
    }
    if (state.relic && !state.relicTaken && state.x === state.relic.x && state.y === state.relic.y) {
      state.relicTaken = true;
      state.relic.taken = true;
      log('You lift the Sunken Relic from the shrine. It is warm as a coal.');
      completeQuest('The relic is yours. Now the mountain wants it back — go home.');
    }
  }

  function completeQuest(msg) {
    if (state.phase !== 'climb') return;
    state.phase = 'return';
    log(msg);
    log('THE MOUNTAIN ANSWERS — the pass has changed behind you!');
    state.banner = 'THE MOUNTAIN ANSWERS — THE PASS HAS CHANGED';
    state.bannerTurns = 12;
    applyPassChange();
  }

  // The avalanche: two route corridors collapse to rubble, shortcut cracks
  // open, fresh foes stir, and snow spreads. The plan was seeded at gen time
  // and checked to keep the summit joined to the trailhead.
  function applyPassChange() {
    for (const key of pass.collapse) {
      const [a, b] = key.split('-').map(Number);
      const corridor = pass.corridors.find((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a));
      if (!corridor) continue;
      for (const [x, y] of corridor.cells) {
        if (x === state.x && y === state.y) continue;
        state.grid[y][x] = T_RUBBLE;
      }
      log(`An avalanche seals the way between regions ${a} and ${b}.`);
    }
    for (const crack of pass.crackPlan) {
      for (const [x, y] of crack.cells) {
        // A fresh crack breaks whatever is in its way — pine, snow, scree,
        // rapids — except the shrine, the clue stone, the trailhead exit
        // and the player. (An earlier build only broke walls, and a pine
        // sprinkled across a crack's mouth sealed the way home.)
        const t = tileAt(x, y);
        if (t === T_SHRINE || t === T_STONE || t === T_EXIT) continue;
        if (x === state.x && y === state.y) continue;
        state.grid[y][x] = T_CRACK;
        state.regionOf[y][x] = crack.b;
      }
      log(`A fresh crack opens between regions ${crack.a} and ${crack.b}.`);
    }
    const spawn = [['wolf', 5], ['wraith', 7], ['wolf', 8]];
    for (const [kind, n] of spawn) {
      const room = pass.rooms[n];
      for (let tries = 0; tries < 12; tries += 1) {
        const x = rng.int(room.x0, room.x1);
        const y = rng.int(room.y0, room.y1);
        if (tileAt(x, y) === T_FLOOR && !foeAt(x, y) && !(x === state.x && y === state.y)) {
          state.foes.push({ kind, x, y, hp: FOES[kind].hp, alive: true, homeRegion: n });
          break;
        }
      }
    }
    for (const n of [5, 8]) {
      const room = pass.rooms[n];
      for (let i = 0; i < 6; i += 1) {
        const x = rng.int(room.x0, room.x1);
        const y = rng.int(room.y0, room.y1);
        if (tileAt(x, y) === T_FLOOR) state.grid[y][x] = T_SNOW;
      }
    }
  }

  function endTurn() {
    state.turns += 1;
    if (state.bannerTurns > 0) state.bannerTurns -= 1;
    // The blizzard bites every third turn on White Ridge without the cloak.
    if (state.phase !== 'dead' && state.phase !== 'won' && state.region === 5
        && !hasGear('cloak') && state.turns % 3 === 0) {
      log('The blizzard bites through your clothes. (-1)');
      hurtPlayer(1, 'the blizzard of White Ridge');
      if (state.phase === 'dead') return;
    }
    foesAct();
    state.region = regionAt(state.x, state.y);
    state.regionsVisited.add(state.region);
    // First step onto the summit: the mountain provides for what waits
    // there, and for the road home. The return journey is the second half
    // of the run, and no run should end for want of a meal.
    if (state.region === 9 && !state.summitOffering) {
      state.summitOffering = true;
      state.rations += 2;
      state.stones += 3;
      log('The summit leaves an offering: +2 rations, +3 stones.');
    }
    updateSeen();
  }

  // One player action. Returns false when the key does nothing (no turn spent).
  function step(action) {
    if (state.phase === 'dead' || state.phase === 'won') return false;
    if (action.type === 'wait') {
      log('You wait, listening to the mountain.');
      endTurn();
      return true;
    }
    if (action.type === 'eat') {
      if (state.rations <= 0) { log('No rations left.'); return false; }
      if (state.hp >= state.maxHp) { log('You are already hale.'); return false; }
      state.rations -= 1;
      state.hp = Math.min(state.maxHp, state.hp + RATION_HEAL);
      log(`You eat a ration. (+${RATION_HEAL} health)`);
      endTurn();
      return true;
    }
    if (action.type === 'interact') {
      const nearShrine = Math.abs(state.x - pass.shrine.x) + Math.abs(state.y - pass.shrine.y) <= 1
        || (state.x === pass.shrine.x && state.y === pass.shrine.y);
      if (nearShrine && state.questKey === 'curse' && state.phase === 'climb') {
        if (!hasGear('ward')) { log('The shrine’s curse recoils from you — you need the ward charm.'); return false; }
        state.curseBroken = true;
        completeQuest('You speak the breaking word. The curse lifts like smoke.');
        endTurn();
        return true;
      }
      if (nearShrine) { log('The shrine is cold stone. Your quest lies elsewhere.'); return false; }
      log('Nothing here answers.');
      return false;
    }
    if (action.type === 'throw') {
      if (state.stones <= 0) { log('No stones left to throw.'); return false; }
      state.stones -= 1;
      let x = state.x;
      let y = state.y;
      let hit = null;
      for (let i = 0; i < 6; i += 1) {
        x += action.dx;
        y += action.dy;
        if (!ENTERABLE.has(tileAt(x, y)) && tileAt(x, y) !== T_STONE) break;
        const foe = foeAt(x, y);
        if (foe) { hit = foe; break; }
      }
      if (hit) {
        hit.hp -= STONE_DMG;
        log(`Your stone strikes the ${FOES[hit.kind].name} for ${STONE_DMG}.`);
        if (hit.hp <= 0) {
          hit.alive = false;
          state.kills += 1;
          log(`The ${FOES[hit.kind].name} falls. (${state.kills} slain)`);
          if (hit.kind === 'beast') {
            state.beastSlain = true;
            completeQuest('The beast is driven out. The mountain goes quiet.');
          }
        }
      } else {
        log('Your stone clatters off into the dark.');
      }
      endTurn();
      return true;
    }
    if (action.type === 'move') {
      const nx = state.x + action.dx;
      const ny = state.y + action.dy;
      const foe = foeAt(nx, ny);
      if (foe) {
        attackFoe(foe);
        endTurn();
        return true;
      }
      const enter = canEnter(nx, ny);
      if (!enter.ok) { log(enter.why); return false; }
      const t = tileAt(nx, ny);
      state.x = nx;
      state.y = ny;
      if (t === T_RAPIDS && !hasGear('rope')) {
        log('The rapids drag at you — you cross, soaked and bruised. (-3)');
        hurtPlayer(3, 'the rapids of The Crossing');
        if (state.phase === 'dead') return true;
      }
      if (t === T_EXIT) {
        if (state.phase === 'return') {
          state.phase = 'won';
          state.outcome = `Quest done in ${state.turns} turns, ${state.kills} foes slain, ${state.regionsVisited.size}/9 regions crossed. The pass is yours.`;
          log('You step onto the trail home. The mountain lets you go.');
          return true;
        }
        log('The trailhead. The mountain still calls — finish the quest first.');
      }
      checkClueStone();
      collectHere();
      if (state.phase === 'return' && state.bannerTurns === 0) {
        // banner already counted down in endTurn; nothing to do here
      }
      endTurn();
      return true;
    }
    return false;
  }

  reset();

  return {
    pass,
    get state() { return state; },
    reset,
    step,
    tileAt, regionAt, foeAt, sightRadius, isSeen, isVisible, hasGear, canEnter,
  };
}
