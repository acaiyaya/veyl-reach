import { FLIGHT, VIEW } from './config.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { clamp } from './random.js';
import { applyShot } from './shots.js';
import { createSound } from './sound.js';
import { createWorld, scoreFor, serviceOptions } from './world.js';

const BEST_KEY = 'veyl-reach.best-score';

function bestScore() {
  try {
    const best = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(best) ? Math.max(0, best) : 0;
  } catch {
    return 0;
  }
}

export function boot(canvas, status, search = window.location.search) {
  const query = new URLSearchParams(search);
  const value = query.get('seed');
  const seed = value !== null && /^-?\d+$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : 1;
  const sound = createSound();
  const input = createInput(canvas, () => sound.gesture());
  const renderer = createRenderer(canvas);
  let world = createWorld(seed);
  let screen = applyShot(world, query.get('shot')) ?? 'title';
  let stagedPlay = screen === 'play';
  let dockOpen = screen === 'play' && world.state.docked;
  let chartOpen = false;
  let logOffset = 0;
  let best = bestScore();
  let pending = {};
  let accumulator = 0;
  let previous;

  window.__veylState = () => {
    const { ship, fuel, maxFuel, hull, ore, credits, charted, sites, log, destination, scanning,
      upgrades, time, docked } = world.state;
    const { x, y, vx, vy } = ship;
    return {
      screen, x, y, vx, vy, fuel, fuelMax: maxFuel, hull, hullMax: FLIGHT.maxHull, ore, credits, charted,
      chartedNames: sites.filter(site => site.charted).map(site => site.name),
      logCount: log.length,
      waypoint: destination ? { ...destination } : null,
      surveyTarget: scanning,
      surveyProgress: scanning ? sites.find(site => site.id === scanning).progress : 0,
      upgrades: { ...upgrades },
      time, docked,
      stationOpen: screen === 'play' && dockOpen && !chartOpen,
    };
  };

  renderer.reset(world.state);
  if (screen === 'play') {
    announce(world.state.docked ? 'Docked at Haven Anchorage. Station services are open. Three sites charted.'
      : 'Kestrel in flight. Five sites charted. Pyrrhos survey underway.');
  }
  if (screen === 'complete') announce('Mission complete. All ten sites charted. Press R to restart.');

  function announce(message) {
    status.textContent = message;
  }

  function launch() {
    screen = 'play';
    dockOpen = world.state.docked;
    announce('Mission launched. Station services are open at Haven Anchorage.');
  }

  function restart() {
    world = createWorld(seed);
    renderer.reset(world.state);
    chartOpen = false;
    logOffset = 0;
    pending = {};
    accumulator = 0;
    stagedPlay = false;
    launch();
  }

  function pause() {
    screen = screen === 'pause' ? 'play' : 'pause';
    accumulator = 0;
    announce(screen === 'pause' ? 'Flight paused. Press P to resume.' : 'Flight resumed.');
  }

  function toggleChart() {
    chartOpen = !chartOpen;
    if (chartOpen) announce('Veyl system chart. Choose a site with the pointer or press Tab to close.');
  }

  function scrollLog(amount) {
    logOffset = clamp(logOffset + amount, 0, Math.max(0, world.state.log.length - 1));
  }

  function handleClick(point) {
    const action = renderer.resolveClick(point);
    if (action?.type === 'mute') {
      sound.toggle();
      return;
    }
    if (action?.type === 'logNewer' || action?.type === 'logOlder') {
      scrollLog(action.type === 'logOlder' ? 1 : -1);
      return;
    }
    if (screen === 'title') {
      if (action?.type === 'launch' || (point.x < VIEW.mapWidth && point.y >= VIEW.top && point.y < VIEW.bottom)) launch();
      return;
    }
    if (screen === 'pause') {
      if (action?.type === 'resume') pause();
      return;
    }
    if (screen !== 'play') {
      if (action?.type === 'restart') restart();
      return;
    }
    switch (action?.type) {
      case 'chart':
        toggleChart();
        break;
      case 'dockClose':
        dockOpen = false;
        break;
      case 'service':
        if (dockOpen && !chartOpen) pending.service = action.id;
        break;
      case 'site':
        chartOpen = false;
        pending.site = action.id;
        delete pending.waypoint;
        break;
      case 'waypoint':
        chartOpen = false;
        pending.waypoint = action.waypoint;
        delete pending.site;
        break;
    }
  }

  function handleKeys(keys) {
    if (keys.has('KeyM')) {
      sound.toggle();
      announce(sound.muted ? 'Audio muted.' : 'Audio on.');
    }
    if (screen === 'title') {
      if (keys.has('Enter')) launch();
      return;
    }
    if (screen === 'pause' || screen === 'play') {
      if (keys.has('KeyP')) {
        pause();
        return;
      }
    } else {
      if (keys.has('KeyR') || keys.has('Enter')) restart();
      return;
    }
    if (screen === 'pause') return;
    if (keys.has('Tab')) toggleChart();
    if (keys.has('Escape')) {
      if (chartOpen) chartOpen = false;
      else dockOpen = false;
      return;
    }
    if (chartOpen) return;
    if (keys.has('KeyE')) {
      if (dockOpen) dockOpen = false;
      else pending.interact = true;
      return;
    }
    if (dockOpen) {
      const option = serviceOptions(world.state).find(({ key }) => keys.has('Key' + key) || keys.has('Digit' + key));
      if (option?.available) pending.service = option.id;
    }
  }

  function advance(flight) {
    const { state } = world;
    const previousLog = state.log.length;
    const events = world.step(FLIGHT.step, { ...flight, ...pending });
    pending = {};
    if (logOffset) scrollLog(state.log.length - previousLog);
    for (const event of events) {
      if (event.type === 'dock') dockOpen = true;
      if (event.type === 'debris') renderer.debris(event.x, event.y);
      if (event.message) announce(event.message);
      sound.play(event.type);
    }
    if (!state.docked) dockOpen = false;

    if (state.end) {
      screen = state.end;
      logOffset = 0;
      best = Math.max(best, scoreFor(state));
      try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* Private or restricted storage. */ }
      sound.play(screen === 'complete' ? 'complete' : 'failure');
      announce(`${events.at(-1)?.message}. Score ${scoreFor(state)}. Press R to restart.`);
    }
  }

  function frame(now) {
    const elapsed = previous === undefined ? 0 : Math.min((now - previous) / 1000, 0.2);
    previous = now;
    const { keys, clicks, scroll } = input.read();
    handleKeys(keys);
    scrollLog(scroll);
    clicks.forEach(handleClick);
    const flight = input.flight(dockOpen);
    // Keep the staged presets steady until the pilot flies or issues an order.
    if (stagedPlay && (flight.thrust.x || flight.thrust.y || flight.brake || Object.keys(pending).length)) stagedPlay = false;
    const moving = screen === 'play' && !chartOpen && !stagedPlay;
    if (moving) {
      accumulator += elapsed;
      while (accumulator >= FLIGHT.step && screen === 'play') {
        advance(flight);
        accumulator -= FLIGHT.step;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, {
      screen, muted: sound.muted, chartOpen, dockOpen, logOffset, best, moving,
    }, now / 1000, elapsed, input.pointer);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

if (typeof document !== 'undefined') {
  boot(document.querySelector('#game'), document.querySelector('#status'));
}
