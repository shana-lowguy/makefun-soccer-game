// Keyboard and mouse input. The game reads movement every frame and takes
// one-shot actions (pass, shoot, confirm, pause) out of a queue so a single
// key press never fires twice.
export const ACTION_PASS = 1;
export const ACTION_SHOOT = 2;
export const ACTION_CONFIRM = 4;
export const ACTION_PAUSE = 8;
export const ACTION_SWITCH = 16;

const MOVE_KEYS = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};

export function createInput(canvas) {
  const keys = new Set();
  const queue = [];
  const mouse = { x: 0, y: 0, inside: false };
  let sprint = false;

  function press(action) {
    queue.push(action);
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space') {
      press(ACTION_PASS);
      event.preventDefault();
    } else if (event.code === 'KeyX' || event.code === 'KeyF') press(ACTION_SHOOT);
    else if (event.code === 'Enter') press(ACTION_CONFIRM);
    else if (event.code === 'KeyP' || event.code === 'Escape') press(ACTION_PAUSE);
    else if (event.code === 'Tab') {
      press(ACTION_SWITCH);
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    mouse.inside = true;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) press(ACTION_SHOOT);
    if (event.button === 2) press(ACTION_PASS);
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    mouse,
    direction() {
      let x = 0;
      let y = 0;
      for (const code of keys) {
        const move = MOVE_KEYS[code];
        if (move) {
          x += move[0];
          y += move[1];
        }
      }
      const length = Math.hypot(x, y);
      if (length === 0) return { x: 0, y: 0 };
      return { x: x / length, y: y / length };
    },
    isSprinting() {
      return keys.has('ShiftLeft') || keys.has('ShiftRight');
    },
    takeActions() {
      let actions = 0;
      while (queue.length > 0) actions |= queue.shift();
      return actions;
    },
  };
}
