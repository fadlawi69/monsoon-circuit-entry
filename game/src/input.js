// Monsoon Circuit — input. Keyboard (arrows / WASD) for driving, mouse for
// menus. Keys are tracked as a live set, so holding Up while tapping Left
// steers and accelerates at once, and the game never misses a key-up.
export function makeInput() {
  const keys = new Set();
  const input = {
    keys,
    // Mouse position in canvas pixels, for menu buttons.
    mouse: { x: 0, y: 0 },
    clicked: false,
    // Edge-triggered actions, consumed by the game loop each frame.
    pressed: new Set(),
  };

  const KEYMAP = {
    ArrowUp: 'up',
    KeyW: 'up',
    ArrowDown: 'down',
    KeyS: 'down',
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
    Enter: 'enter',
    Space: 'enter',
    KeyR: 'restart',
    Escape: 'escape',
    KeyM: 'mute',
    KeyP: 'pause',
  };

  input.attach = function attach(canvas) {
    window.addEventListener('keydown', (event) => {
      const name = KEYMAP[event.code];
      if (!name) return;
      event.preventDefault();
      if (!event.repeat) input.pressed.add(name);
      keys.add(name);
    });
    window.addEventListener('keyup', (event) => {
      const name = KEYMAP[event.code];
      if (!name) return;
      keys.delete(name);
    });
    canvas.addEventListener('mousemove', (event) => {
      const rect = canvas.getBoundingClientRect();
      input.mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
      input.mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
    });
    canvas.addEventListener('mousedown', (event) => {
      const rect = canvas.getBoundingClientRect();
      input.mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
      input.mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
      input.clicked = true;
      input.pressed.add('click');
    });
    // Never let a stuck key drive the car after the window loses focus.
    window.addEventListener('blur', () => keys.clear());
  };

  input.drive = function drive() {
    return {
      throttle: (keys.has('up') ? 1 : 0) + (keys.has('down') ? -1 : 0),
      steer: (keys.has('left') ? -1 : 0) + (keys.has('right') ? 1 : 0),
    };
  };

  input.consume = function consume(name) {
    const had = input.pressed.has(name);
    if (had) input.pressed.delete(name);
    return had;
  };

  input.endFrame = function endFrame() {
    input.pressed.clear();
    input.clicked = false;
  };

  return input;
}
