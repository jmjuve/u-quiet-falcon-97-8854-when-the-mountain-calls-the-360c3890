// input.js — keyboard turns. Arrows / WASD / HJKL move one step, '.' waits,
// T arms a thrown stone (the next direction fires it), E eats, X works a
// shrine, Enter confirms, P pauses, ? helps, N/R start over. One keypress is
// at most one turn; anything the game cannot do spends no turn.
const DIRS = {
  arrowup: [0, -1], w: [0, -1], k: [0, -1],
  arrowdown: [0, 1], s: [0, 1], j: [0, 1],
  arrowleft: [-1, 0], a: [-1, 0], h: [-1, 0],
  arrowright: [1, 0], d: [1, 0], l: [1, 0],
};

export function createInput() {
  const queue = [];
  let armed = false; // a stone is in hand, waiting for a direction

  function push(action) { queue.push(action); }

  function onKey(event) {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
      event.preventDefault();
    }
    if (key === '?' || (event.shiftKey && key === '/')) { push({ kind: 'help' }); return; }
    if (key === 'enter' || key === ' ') { push({ kind: 'confirm' }); return; }
    if (key === 'p' || key === 'escape') { push({ kind: 'pause' }); return; }
    if (key === 'n') { push({ kind: 'new' }); return; }
    if (key === 'r') { push({ kind: 'retry' }); return; }
    if (key === '.') { push({ kind: 'wait' }); return; }
    if (key === 'e') { push({ kind: 'eat' }); return; }
    if (key === 'x') { push({ kind: 'interact' }); return; }
    if (key === 't') { armed = !armed; push({ kind: armed ? 'arm' : 'disarm' }); return; }
    const dir = DIRS[key];
    if (dir) {
      if (armed) {
        armed = false;
        push({ kind: 'throw', dx: dir[0], dy: dir[1] });
      } else {
        push({ kind: 'move', dx: dir[0], dy: dir[1] });
      }
      return;
    }
    if (armed) { armed = false; push({ kind: 'disarm' }); }
  }

  document.addEventListener('keydown', onKey);
  return {
    takeActions() { return queue.splice(0, queue.length); },
    isArmed() { return armed; },
  };
}
