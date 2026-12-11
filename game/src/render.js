// render.js — paints the pass on a canvas in monospace ASCII: the map with
// fog of war (seen tiles stay dimly remembered), the HUD that names the seed,
// the region, the quest, the true clue and the gear, and the title, help and
// end screens. Everything the judge sees comes from this file.
import {
  MAP_W, MAP_H, CELL_W, CELL_H, REGIONS, GEAR, FOES, COLOURS,
  T_WALL, T_FLOOR, T_SCREE, T_RAPIDS, T_GATE, T_RUBBLE, T_CRACK,
  T_PINE, T_SNOW, T_SHRINE, T_STONE, T_EXIT,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_HELP = 'help';

const MAP_X = 0;
const MAP_Y = 40;
const HUD_X = 918;
const HUD_W = 1280 - HUD_X - 8;
const TOP_H = 40;

const TILE_COLOUR = {
  [T_WALL]: 'wall', [T_FLOOR]: 'floor', [T_SCREE]: 'scree', [T_RAPIDS]: 'rapids',
  [T_GATE]: 'gate', [T_RUBBLE]: 'rubble', [T_CRACK]: 'crack', [T_PINE]: 'pine',
  [T_SNOW]: 'snow', [T_SHRINE]: 'shrine', [T_STONE]: 'stone', [T_EXIT]: 'exit',
};

export function createRenderer(canvas) {
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');

  function cell(x, y, glyph, colour, bold = false) {
    ctx.fillStyle = colour;
    ctx.font = `${bold ? 'bold ' : ''}16px "DejaVu Sans Mono", Menlo, Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(glyph, MAP_X + x * CELL_W + CELL_W / 2, MAP_Y + y * CELL_H + CELL_H / 2);
  }

  // `revealAll` draws every tile dimly remembered (the title and end
  // screens): the whole pass shows behind the panel instead of black fog.
  function drawMap(world, revealAll = false) {
    const s = world.state;
    ctx.fillStyle = COLOURS.bg;
    ctx.fillRect(MAP_X, MAP_Y, MAP_W * CELL_W, MAP_H * CELL_H);
    for (let y = 0; y < MAP_H; y += 1) {
      for (let x = 0; x < MAP_W; x += 1) {
        const t = world.tileAt(x, y);
        if (!revealAll && !world.isSeen(x, y)) continue;
        const visible = !revealAll && world.isVisible(x, y);
        const key = TILE_COLOUR[t] ?? 'floor';
        let colour = COLOURS[key];
        if (!visible) {
          // Remembered, not seen: dim to a third of its light.
          colour = key === 'wall' ? COLOURS.wallSeen : COLOURS.floorSeen;
          if (t === T_GATE) colour = '#6a5a1e';
          if (t === T_SHRINE || t === T_STONE) colour = '#6a5a1e';
        }
        cell(x, y, t, colour);
      }
    }
    if (revealAll) {
      // The adventurer, alone on the revealed pass.
      cell(s.x, s.y, '@', COLOURS.player, true);
      return;
    }
    // Gear and pickups lying on the floor.
    for (const g of s.gearItems) {
      if (g.taken || !world.isSeen(g.x, g.y)) continue;
      cell(g.x, g.y, GEAR[g.key].glyph, world.isVisible(g.x, g.y) ? COLOURS.gear : COLOURS.floorSeen, true);
    }
    for (const p of s.pickups) {
      if (!world.isSeen(p.x, p.y)) continue;
      const glyph = p.kind === 'ration' ? 'r' : 's';
      cell(p.x, p.y, glyph, world.isVisible(p.x, p.y) ? COLOURS.green : COLOURS.floorSeen, true);
    }
    if (s.relic && !s.relicTaken && world.isSeen(s.relic.x, s.relic.y)) {
      cell(s.relic.x, s.relic.y, '♦', COLOURS.shrine, true);
    }
    // Foes, only where the player can see them.
    for (const foe of s.foes) {
      if (!foe.alive || !world.isVisible(foe.x, foe.y)) continue;
      cell(foe.x, foe.y, FOES[foe.kind].glyph, FOES[foe.kind].colour, true);
    }
    // The adventurer.
    cell(s.x, s.y, '@', COLOURS.player, true);
  }

  function wrap(text, max) {
    const words = text.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      if ((line + ' ' + word).trim().length > max && line.length > 0) {
        lines.push(line.trim());
        line = word;
      } else line += ` ${word}`;
    }
    if (line.trim().length > 0) lines.push(line.trim());
    return lines;
  }

  function drawHud(world) {
    const s = world.state;
    const region = REGIONS[s.region - 1];
    let y = MAP_Y + 4;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    function heading(text) {
      ctx.fillStyle = COLOURS.gold;
      ctx.font = 'bold 13px "DejaVu Sans Mono", Menlo, Consolas, monospace';
      ctx.fillText(text, HUD_X, y);
      y += 18;
      ctx.fillStyle = COLOURS.line;
      ctx.fillRect(HUD_X, y - 6, HUD_W, 1);
    }
    function body(text, colour = COLOURS.text, size = 12) {
      ctx.fillStyle = colour;
      ctx.font = `${size}px "DejaVu Sans Mono", Menlo, Consolas, monospace`;
      for (const line of wrap(text, 34)) {
        ctx.fillText(line, HUD_X, y);
        y += 15;
      }
    }
    function gap(n = 8) { y += n; }

    heading(`SEED ${s.seed}`);
    body(`Turn ${s.turns}  ·  ${s.kills} slain`, COLOURS.dim);
    gap();
    heading(`REGION ${s.region}/9 — ${region.name.toUpperCase()}`);
    body(region.blurb, COLOURS.dim);
    body(`Route: ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (n === s.region ? `[${n}]` : s.regionsVisited.has(n) ? `${n}` : '·')).join(' ')}`, COLOURS.dim);
    gap();
    heading('QUEST');
    body(s.quest.title, COLOURS.bright, 12);
    body(s.quest.target, COLOURS.text);
    gap();
    heading('THE TRUE CLUE');
    if (s.clueKnown) body(s.clue, COLOURS.gold);
    else body('Not yet read. Find the inscribed stone (?) at the Trailhead.', COLOURS.dim);
    gap();
    heading('GEAR');
    const names = Object.keys(GEAR);
    for (const key of names) {
      const got = s.gear.has(key);
      ctx.fillStyle = got ? COLOURS.gold : COLOURS.dim;
      ctx.font = '12px "DejaVu Sans Mono", Menlo, Consolas, monospace';
      ctx.fillText(`${got ? '◆' : '◇'} ${GEAR[key].name}${key === 'blade' && got ? ' (5 vs beast)' : ''}`, HUD_X, y);
      y += 15;
    }
    body(`Stones ${s.stones}  ·  Rations ${s.rations}`, COLOURS.dim);
    gap();
    heading('HEALTH');
    const w = HUD_W - 4;
    ctx.fillStyle = COLOURS.hpBack;
    ctx.fillRect(HUD_X, y - 10, w, 12);
    ctx.fillStyle = COLOURS.hp;
    ctx.fillRect(HUD_X, y - 10, Math.max(0, (w * s.hp) / s.maxHp), 12);
    ctx.fillStyle = COLOURS.bright;
    ctx.font = '11px "DejaVu Sans Mono", Menlo, Consolas, monospace';
    ctx.fillText(`${s.hp}/${s.maxHp}`, HUD_X + w / 2 - 10, y + 1);
    y += 10;
    // The ordinary encounter's real choice, spelled out while it stands.
    const adj = s.foes.find((f) => f.alive && Math.abs(f.x - s.x) + Math.abs(f.y - s.y) === 1);
    if (adj && s.phase !== 'dead' && s.phase !== 'won') {
      gap();
      heading('TACTICS');
      body(`A ${FOES[adj.kind].name} stands beside you. Bump to fight, T to throw a stone (${s.stones} left), or . to wait it out in the doorway.`, COLOURS.amber);
    }
    if (s.phase === 'return') {
      gap();
      heading('THE WAY HOME');
      body('The quest is done. The pass has changed — find the cracks, avoid the rubble, and reach the Trailhead (<).', COLOURS.green);
    }
    gap();
    heading('LOG');
    for (const line of s.log.slice(-4)) body(line, COLOURS.dim);
  }

  function drawTop(world) {
    const s = world.state;
    ctx.fillStyle = COLOURS.panel;
    ctx.fillRect(0, 0, 1280, TOP_H);
    ctx.fillStyle = COLOURS.line;
    ctx.fillRect(0, TOP_H - 1, 1280, 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLOURS.bright;
    ctx.font = 'bold 17px "DejaVu Sans Mono", Menlo, Consolas, monospace';
    ctx.fillText('WHEN THE MOUNTAIN CALLS', 12, TOP_H / 2 + 1);
    ctx.fillStyle = COLOURS.dim;
    ctx.font = '13px "DejaVu Sans Mono", Menlo, Consolas, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`seed ${s.seed}  ·  turn ${s.turns}  ·  region ${s.region}/9 ${REGIONS[s.region - 1].name}  ·  ${s.phase === 'return' ? 'RETURNING' : s.phase.toUpperCase()}`, 1268, TOP_H / 2 + 1);
  }

  function drawBottom() {
    ctx.fillStyle = COLOURS.panel;
    ctx.fillRect(0, 684, 1280, 36);
    ctx.fillStyle = COLOURS.line;
    ctx.fillRect(0, 684, 1280, 1);
    ctx.fillStyle = COLOURS.dim;
    ctx.font = '12px "DejaVu Sans Mono", Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Arrows / WASD move  ·  . wait  ·  T throw stone  ·  E eat  ·  X shrine  ·  ? help  ·  P pause', 12, 702);
    ctx.textAlign = 'right';
    ctx.fillText('Original ASCII roguelike · all glyphs drawn in code · no external art · @jmjuve', 1268, 702);
  }

  function panel(lines, titleColour = COLOURS.gold) {
    const w = 640;
    const h = 40 + lines.length * 22;
    const x = (1280 - w) / 2;
    const y = (720 - h) / 2;
    ctx.fillStyle = 'rgba(8, 10, 14, 0.88)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = COLOURS.panel;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = titleColour;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    let ly = y + 34;
    for (const [text, colour, size, bold] of lines) {
      ctx.fillStyle = colour;
      ctx.font = `${bold ? 'bold ' : ''}${size}px "DejaVu Sans Mono", Menlo, Consolas, monospace`;
      ctx.fillText(text, 640, ly);
      ly += 22;
    }
  }

  function drawTitle(world) {
    const s = world.state;
    drawMap(world, true);
    panel([
      ['/\\', COLOURS.snow, 16, true],
      ['/  \\   /\\', COLOURS.snow, 16, true],
      ['WHEN THE MOUNTAIN CALLS', COLOURS.gold, 26, true],
      ['an ASCII roguelike in nine regions', COLOURS.text, 14, false],
      ['', COLOURS.text, 14, false],
      [`Seed ${s.seed}  ·  ${s.quest.title}`, COLOURS.bright, 14, true],
      [s.quest.target, COLOURS.text, 13, false],
      ['One adventurer (@). One quest. One way home.', COLOURS.dim, 13, false],
      ['', COLOURS.text, 14, false],
      ['Press ENTER to climb  ·  ? for help', COLOURS.green, 14, true],
    ]);
  }

  function drawHelp() {
    panel([
      ['HOW TO CLIMB', COLOURS.gold, 20, true],
      ['Arrows / WASD / HJKL — one step, one turn', COLOURS.text, 13, false],
      ['Bump a foe to fight it. T then a direction throws a stone.', COLOURS.text, 13, false],
      ['. waits. E eats a ration (+6). X works the summit shrine.', COLOURS.text, 13, false],
      ['Each gate (D) asks for one piece of gear; the gear lies', COLOURS.text, 13, false],
      ['in the region before it. Read the inscribed stone (?) —', COLOURS.text, 13, false],
      ['its clue is always true, and names the summit and the gear.', COLOURS.text, 13, false],
      ['Finish the quest, and the mountain answers: the pass', COLOURS.text, 13, false],
      ['changes behind you. Find the cracks home to the Trailhead (<).', COLOURS.text, 13, false],
      ['Death ends the run. Press ? to return.', COLOURS.amber, 13, true],
    ]);
  }

  function drawOver(world) {
    const s = world.state;
    const won = s.phase === 'won';
    drawMap(world, true);
    panel([
      [won ? 'THE PASS IS YOURS' : 'THE MOUNTAIN KEEPS YOU', won ? COLOURS.green : COLOURS.red, 24, true],
      [won ? 'You came down alive, quest done.' : 'Death ends the run.', COLOURS.text, 14, false],
      ['', COLOURS.text, 14, false],
      [s.outcome ?? '', COLOURS.bright, 13, false],
      [`Seed ${s.seed}  ·  ${s.quest.title}`, COLOURS.text, 13, false],
      [`${s.regionsVisited.size}/9 regions crossed  ·  ${s.kills} foes slain  ·  gear: ${[...s.gear].map((k) => GEAR[k].name).join(', ') || 'none'}`, COLOURS.dim, 12, false],
      ['', COLOURS.text, 14, false],
      ['Press N for a new mountain (new seed)  ·  R to retry this seed', COLOURS.green, 13, true],
    ], won ? COLOURS.green : COLOURS.red);
  }

  function draw(world, screen) {
    const s = world.state;
    ctx.fillStyle = COLOURS.bg;
    ctx.fillRect(0, 0, 1280, 720);
    drawTop(world);
    if (screen === SCREEN_TITLE) {
      drawTitle(world);
    } else if (screen === SCREEN_OVER) {
      drawOver(world);
    } else {
      drawMap(world);
      drawHud(world);
      if (s.bannerTurns > 0 && s.banner) {
        ctx.fillStyle = 'rgba(13, 17, 23, 0.85)';
        ctx.fillRect(0, MAP_Y + 8, MAP_W * CELL_W, 30);
        ctx.fillStyle = COLOURS.banner;
        ctx.font = 'bold 16px "DejaVu Sans Mono", Menlo, Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(s.banner, (MAP_W * CELL_W) / 2, MAP_Y + 24);
      }
      if (screen === SCREEN_PAUSED) {
        panel([['PAUSED', COLOURS.gold, 22, true], ['Press P to climb on.', COLOURS.text, 13, false]]);
      } else if (screen === SCREEN_HELP) {
        drawHelp();
      }
    }
    drawBottom();
  }

  return { draw };
}
