import { VIEW } from './config.js';

const KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'KeyE', 'Enter', 'Escape', 'KeyP', 'KeyM', 'KeyF', 'KeyR', 'Tab',
  'Digit1', 'Digit2', 'Digit3', 'Digit4',
]);

export function createInput(canvas, onGesture) {
  const held = new Set();
  const pressed = new Set();
  const clicks = [];
  let pointer = null;
  let logScroll = 0;
  const position = event => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * VIEW.width / rect.width,
      y: (event.clientY - rect.top) * VIEW.height / rect.height,
    };
  };

  window.addEventListener('keydown', event => {
    if (!KEYS.has(event.code) || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    if (!event.repeat) {
      pressed.add(event.code);
      onGesture();
    }
    held.add(event.code);
  });
  window.addEventListener('keyup', event => held.delete(event.code));
  window.addEventListener('blur', () => {
    held.clear();
    pressed.clear();
  });
  canvas.addEventListener('pointermove', event => { pointer = position(event); });
  canvas.addEventListener('pointerleave', () => { pointer = null; });
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    canvas.focus({ preventScroll: true });
    pointer = position(event);
    clicks.push(pointer);
    onGesture();
  });
  canvas.addEventListener('wheel', event => {
    const point = position(event);
    if (point.x < VIEW.mapWidth || point.y < VIEW.top || point.y >= VIEW.bottom) return;
    event.preventDefault();
    logScroll += Math.sign(event.deltaY);
  }, { passive: false });

  const axis = (positive, alternatePositive, negative, alternateNegative) =>
    Number(held.has(positive) || held.has(alternatePositive)) -
    Number(held.has(negative) || held.has(alternateNegative));

  return {
    get pointer() { return pointer; },
    read() {
      const keys = new Set(pressed);
      const points = clicks.splice(0);
      const scroll = logScroll;
      logScroll = 0;
      pressed.clear();
      return { keys, clicks: points, scroll };
    },
    flight(stationOpen) {
      return {
        thrust: {
          x: axis('KeyD', 'ArrowRight', 'KeyA', 'ArrowLeft'),
          y: axis(stationOpen ? null : 'KeyS', 'ArrowDown', 'KeyW', 'ArrowUp'),
        },
        brake: held.has('Space'),
        mine: held.has('KeyE'),
      };
    },
  };
}
