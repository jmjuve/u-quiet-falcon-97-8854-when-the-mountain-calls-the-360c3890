// main.js — boot and the one loop. The game is turn-based: every keypress is
// at most one turn, the world answers, and the renderer paints what is there.
// ?seed=N fixes the pass. ?shot=start|play|return|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. The game moves between four screens:
// title, play, paused/help, and over (won or dead).
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_HELP } from './render.js';
import { stageShot } from './shots.js';

const BEST_KEY = 'mountain-calls-best-turns';
const WINS_KEY = 'mountain-calls-wins';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);

// Harness handles: the playtest reads the live state through these, never by
// scraping pixels. __newWorld lets a check stage a fresh seeded pass.
window.__world = world;
window.__newWorld = (s) => createWorld(s);

function readBest() {
  try {
    return {
      best: Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0,
      wins: Number.parseInt(window.localStorage.getItem(WINS_KEY) ?? '0', 10) || 0,
    };
  } catch {
    return { best: 0, wins: 0 };
  }
}

function saveWin(turns) {
  try {
    const { best, wins } = readBest();
    window.localStorage.setItem(WINS_KEY, String(wins + 1));
    if (best === 0 || turns < best) window.localStorage.setItem(BEST_KEY, String(turns));
  } catch {
    // Storage can be off (private windows): the record then lasts one visit.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput();
  let screen = SCREEN_TITLE;
  let saved = false;
  window.__getScreen = () => screen;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    saved = false;
    screen = SCREEN_PLAY;
    announce(`Playing. Quest: ${world.state.quest.title}. Find the inscribed stone.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    const s = world.state;
    if (s.phase === 'won' && !saved) {
      saved = true;
      saveWin(s.turns);
    }
    announce(s.phase === 'won'
      ? `Victory. ${s.outcome}`
      : `The run ends. ${s.outcome ?? ''}`);
  }

  function handleActions() {
    for (const action of input.takeActions()) {
      if (action.kind === 'help') {
        if (screen === SCREEN_HELP) screen = SCREEN_PLAY;
        else if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) screen = SCREEN_HELP;
        continue;
      }
      if (screen === SCREEN_TITLE) {
        if (action.kind === 'confirm') startGame();
        continue;
      }
      if (screen === SCREEN_OVER) {
        if (action.kind === 'new') {
          const next = createRandom(Math.floor(Math.random() * 4294967296));
          void next;
          location.search = `?seed=${Math.floor(Math.random() * 4294967296)}`;
        } else if (action.kind === 'retry') {
          startGame();
        }
        continue;
      }
      if (screen === SCREEN_HELP) continue;
      if (action.kind === 'pause') {
        screen = screen === SCREEN_PAUSED ? SCREEN_PLAY : SCREEN_PAUSED;
        announce(screen === SCREEN_PAUSED ? 'Paused.' : 'Playing.');
        continue;
      }
      if (screen === SCREEN_PAUSED) continue;
      if (action.kind === 'move') {
        if (world.step({ type: 'move', dx: action.dx, dy: action.dy })) {
          if (world.state.phase === 'won' || world.state.phase === 'dead') endGame();
        }
      } else if (action.kind === 'wait') {
        world.step({ type: 'wait' });
        if (world.state.phase === 'dead') endGame();
      } else if (action.kind === 'throw') {
        if (world.step({ type: 'throw', dx: action.dx, dy: action.dy })) {
          if (world.state.phase === 'dead') endGame();
        }
      } else if (action.kind === 'eat') {
        world.step({ type: 'eat' });
        if (world.state.phase === 'dead') endGame();
      } else if (action.kind === 'interact') {
        if (world.step({ type: 'interact' })) {
          if (world.state.phase === 'dead') endGame();
        }
      } else if (action.kind === 'arm') {
        announce('Stone in hand — choose a direction to throw.');
      }
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('When the Mountain Calls. Press Enter to climb.');
  function frame() {
    requestAnimationFrame(frame);
    handleActions();
    renderer.draw(world, screen);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
