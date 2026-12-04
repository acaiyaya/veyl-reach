import { BELT, FLIGHT, MARKET, SCORING, SITES, SOLAR, SPACE, UPGRADES } from './config.js';
import { between, clamp, distance, integer, mulberry32 } from './random.js';

const HAVEN = SITES[0];
const STAR = SITES.find(site => site.kind === 'star');
const FIELD = SITES.find(site => site.kind === 'belt');
const UPGRADE = Object.fromEntries(UPGRADES.map(upgrade => [upgrade.id, upgrade]));
const ZERO = { x: 0, y: 0 };

export function missionClock(seconds) {
  const total = Math.floor(seconds + 1e-8);
  return [Math.floor(total / 60), total % 60].map(value => String(value).padStart(2, '0')).join(':');
}

export function scoreFor(state) {
  const timeBonus = Math.max(0, SCORING.timeMax - Math.floor(state.time * SCORING.timePerSecond));
  return state.charted * SCORING.site + state.credits + timeBonus;
}

export function surveyRange(site) {
  return site.radius + FLIGHT.surveyBuffer;
}

export function serviceOptions(state) {
  const fuelUnits = Math.min(Math.ceil(state.maxFuel - state.fuel), Math.floor(state.credits / MARKET.fuel));
  const hullUnits = Math.min(Math.ceil(FLIGHT.maxHull - state.hull), Math.floor(state.credits / MARKET.repair));
  return [
    { id: 'fuel', key: 'F', name: 'Refuel', detail: `${MARKET.fuel} CR per fuel`, cost: fuelUnits * MARKET.fuel, units: fuelUnits, available: fuelUnits > 0,
      status: state.fuel === state.maxFuel ? 'FULL' : 'LOW FUNDS' },
    { id: 'repair', key: 'R', name: 'Repair hull', detail: `${MARKET.repair} CR per hull`, cost: hullUnits * MARKET.repair, units: hullUnits, available: hullUnits > 0,
      status: state.hull === FLIGHT.maxHull ? 'FULL' : 'LOW FUNDS' },
    { id: 'sell', key: 'S', name: 'Sell all ore', detail: `${MARKET.ore} CR per ore`, cost: -state.ore * MARKET.ore, units: state.ore, available: state.ore > 0, status: 'EMPTY' },
    ...UPGRADES.map((upgrade, index) => ({
      ...upgrade,
      key: String(index + 1),
      available: !state.upgrades[upgrade.id] && state.credits >= upgrade.cost,
      status: state.upgrades[upgrade.id] ? 'OWNED' : 'LOW FUNDS',
    })),
  ];
}

function makeAsteroids(seed) {
  const rng = mulberry32(seed ^ 0x1bb712c5);
  return Array.from({ length: BELT.count }, (_, id) => {
    const angle = between(rng, 0, Math.PI * 2);
    const spread = Math.sqrt(rng()) * FIELD.radius * 0.94;
    const x = FIELD.x + Math.cos(angle) * spread;
    const y = FIELD.y + Math.sin(angle) * spread;
    return {
      id, x, y, baseX: x, baseY: y, vx: 0, vy: 0,
      radius: between(rng, BELT.minRadius, BELT.maxRadius),
      phase: between(rng, 0, Math.PI * 2),
      rate: between(rng, 0.21, 0.66),
      rotation: between(rng, -0.65, 0.65),
      ore: integer(rng, 2, 7), mined: false,
    };
  });
}

function approachPoint(site, ship) {
  const dx = ship.x - site.x;
  const dy = ship.y - site.y;
  const gap = Math.hypot(dx, dy);
  const orbit = site.kind === 'belt' ? site.radius * 0.75 : site.radius + FLIGHT.approachBuffer;
  return gap > 0
    ? { x: site.x + dx / gap * orbit, y: site.y + dy / gap * orbit }
    : { x: site.x + orbit, y: site.y };
}

export function createWorld(seed = 1) {
  const flareRng = mulberry32(seed ^ 0xa511e9b3);
  const state = {
    seed: seed >>> 0,
    time: 0,
    ship: { x: HAVEN.x + 75, y: HAVEN.y + 33, vx: 0, vy: 0, angle: -0.55, thrust: 0 },
    fuel: FLIGHT.startFuel, maxFuel: FLIGHT.startFuel, hull: FLIGHT.maxHull,
    ore: 0, credits: FLIGHT.startCredits, charted: 0,
    sites: SITES.map(site => ({ ...site, charted: false, progress: 0 })),
    asteroids: makeAsteroids(seed),
    upgrades: {},
    stats: { fuelUsed: 0, creditsEarned: 0, oreMined: 0 },
    log: [],
    docked: true, destination: null, selected: 'haven', scanning: null,
    flare: { phase: 'quiet', at: between(flareRng, ...SOLAR.first), hit: false, radius: 0 },
    end: null,
  };

  let events = [];
  let asteroidDamageReady = 0;
  let miningReady = 0;
  let lowFuel = false;
  let lowHull = false;

  function log(kind, title, lines = [], time = state.time) {
    state.log.push({ kind, title, lines, time });
    events.push({ type: kind, message: [title, ...lines].join(' ') });
  }

  log('story', 'Meridian mission uplink', [
    'Survey all ten sites in the Veyl system. Recover any trace of Aurora’s Promise.',
  ]);

  function earn(amount) {
    state.credits += amount;
    state.stats.creditsEarned += amount;
  }

  function chart(site) {
    if (site.charted) return;
    site.charted = true;
    site.progress = 1;
    state.charted++;
    earn(site.payout);
    log('survey', site.name + ' charted', [site.blurb, `+${site.payout} CR survey award`]);
    if (site.story) log('story', site.story.title, site.story.lines);
  }

  function service(id) {
    if (!state.docked) return;
    const option = serviceOptions(state).find(item => item.id === id);
    if (!option?.available) return;

    if (id === 'sell') {
      earn(-option.cost);
      state.ore = 0;
      log('purchase', 'Ore sold at Haven', [`${option.units} ore exchanged for ${-option.cost} CR.`]);
      return;
    }
    state.credits -= option.cost;
    if (id === 'fuel') {
      state.fuel = Math.min(state.maxFuel, state.fuel + option.units);
    } else if (id === 'repair') {
      state.hull = Math.min(FLIGHT.maxHull, state.hull + option.units);
    } else {
      state.upgrades[id] = true;
      if (id === 'tank') state.maxFuel += UPGRADE.tank.amount;
    }
    log('purchase', option.name, [`${option.cost} CR paid at Haven Anchorage.`]);
  }

  function setCourse(input) {
    if (input.site) {
      const site = state.sites.find(entry => entry.id === input.site);
      if (!site) return;
      state.selected = site.id;
      const speed = Math.hypot(state.ship.vx, state.ship.vy);
      const readyRange = site.id === 'haven' ? FLIGHT.dockRange : surveyRange(site);
      const readyToSurvey = distance(site, state.ship) <= readyRange && speed <= FLIGHT.autopilotArrivalSpeed;
      const clearingHaven = state.docked && site.id !== 'haven';
      state.destination = !readyToSurvey || clearingHaven
        ? { ...approachPoint(site, state.ship), site: site.id }
        : null;
      if (site.requires && !state.upgrades[site.requires]) {
        log('notice', 'Scanner Mk II required', ['Haven Anchorage stocks the upgrade.']);
      } else {
        events.push({ type: 'ping', message: `Selected ${site.name}.` });
      }
      return;
    }
    if (input.waypoint) {
      const { x, y } = input.waypoint;
      state.destination = { x: clamp(x, 0, SPACE.width), y: clamp(y, 0, SPACE.height) };
      state.selected = null;
      events.push({ type: 'ping', message: 'Waypoint set.' });
    }
  }

  function followCourse() {
    const ship = state.ship;
    const point = state.destination;
    const gap = distance(point, ship);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (gap < FLIGHT.autopilotArrival && speed < FLIGHT.autopilotArrivalSpeed) {
      if (speed === 0) state.destination = null;
      return { thrust: ZERO, brake: true };
    }
    const deceleration = FLIGHT.acceleration * FLIGHT.autopilotDeceleration;
    const stoppingDistance = Math.max(0, gap - FLIGHT.autopilotArrival * 0.3);
    const closingSpeed = Math.sqrt(2 * deceleration * stoppingDistance);
    const beltEdge = FIELD.radius + BELT.maxRadius + BELT.drift * 2 + FLIGHT.shipRadius;
    const clearSpace = Math.max(0, distance(FIELD, ship) - beltEdge);
    const beltSpeed = Math.sqrt(BELT.autopilotSpeed ** 2 + 2 * deceleration * clearSpace);
    const cruise = Math.min(FLIGHT.maxSpeed, closingSpeed, beltSpeed);
    const gain = FLIGHT.autopilotGain / FLIGHT.acceleration;
    return {
      thrust: {
        x: ((point.x - ship.x) / (gap || 1) * cruise - ship.vx) * gain,
        y: ((point.y - ship.y) / (gap || 1) * cruise - ship.vy) * gain,
      },
      brake: false,
    };
  }

  function fly(dt, input) {
    const ship = state.ship;
    let thrust = input.thrust ?? ZERO;
    let brake = input.brake ?? false;
    const manual = thrust.x !== 0 || thrust.y !== 0;

    if (manual || brake) state.destination = null;
    if (manual || state.destination) state.docked = false;
    if (state.destination) ({ thrust, brake } = followCourse());
    ship.thrust = 0;

    if (brake) {
      const speed = Math.hypot(ship.vx, ship.vy);
      const factor = speed > 0 ? Math.max(0, speed - FLIGHT.brake * dt) / speed : 0;
      ship.vx *= factor;
      ship.vy *= factor;
    } else {
      const magnitude = Math.hypot(thrust.x, thrust.y);
      if (magnitude > 0 && state.fuel > 0) {
        const throttle = Math.min(1, magnitude);
        const requested = FLIGHT.fuelBurn * throttle * dt * (state.upgrades.ion ? UPGRADE.ion.fuel : 1);
        const burn = Math.min(state.fuel, requested);
        const acceleration = FLIGHT.acceleration * throttle * burn / requested;
        state.fuel -= burn;
        state.stats.fuelUsed += burn;
        ship.vx += thrust.x / magnitude * acceleration * dt;
        ship.vy += thrust.y / magnitude * acceleration * dt;
        ship.angle = Math.atan2(thrust.y, thrust.x);
        ship.thrust = throttle * burn / requested;
      }
    }

    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > FLIGHT.maxSpeed) {
      ship.vx *= FLIGHT.maxSpeed / speed;
      ship.vy *= FLIGHT.maxSpeed / speed;
    }

    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    if (ship.x < 0 || ship.x > SPACE.width) {
      ship.x = clamp(ship.x, 0, SPACE.width);
      ship.vx *= -FLIGHT.boundaryBounce;
    }
    if (ship.y < 0 || ship.y > SPACE.height) {
      ship.y = clamp(ship.y, 0, SPACE.height);
      ship.vy *= -FLIGHT.boundaryBounce;
    }
  }

  function dock(input) {
    if (state.docked) {
      if (input.interact || input.site === 'haven') events.push({ type: 'dock' });
      return;
    }
    const ship = state.ship;
    const departing = state.destination && state.destination.site !== 'haven'
      && distance(state.destination, HAVEN) > FLIGHT.dockRange;
    if ((departing && !input.interact) || input.thrust?.x || input.thrust?.y) return;
    if (distance(ship, HAVEN) > FLIGHT.dockRange) return;
    if (Math.hypot(ship.vx, ship.vy) > (input.interact ? FLIGHT.dockSpeed : FLIGHT.surveySpeed)) return;
    state.docked = true;
    state.destination = null;
    ship.vx = 0;
    ship.vy = 0;
    log('notice', 'Docked at Haven Anchorage', ['Fuel, repairs and salvage exchange available.']);
    events.push({ type: 'dock' });
  }

  function belt(dt, input) {
    const ship = state.ship;
    for (const rock of state.asteroids) {
      if (rock.mined) continue;
      const phase = rock.phase + state.time * rock.rate;
      const nextX = rock.baseX + (Math.cos(phase) - Math.cos(rock.phase)) * BELT.drift;
      const nextY = rock.baseY + (Math.sin(phase) - Math.sin(rock.phase)) * BELT.drift;
      rock.vx = (nextX - rock.x) / dt;
      rock.vy = (nextY - rock.y) / dt;
      rock.x = nextX;
      rock.y = nextY;

      const gap = distance(ship, rock);
      const contact = rock.radius + FLIGHT.shipRadius;
      const vx = ship.vx - rock.vx;
      const vy = ship.vy - rock.vy;
      const speed = Math.hypot(vx, vy);
      const mining = input.mine || input.interact;
      if (gap <= contact + (mining ? BELT.miningRange : 0) && speed <= BELT.autoMineSpeed) {
        if (state.time >= miningReady) {
          rock.mined = true;
          miningReady = state.time + BELT.miningDelay;
          state.ore += rock.ore;
          state.stats.oreMined += rock.ore;
          log('mine', `+${rock.ore} ore recovered`, [FIELD.name + ' · cargo secured.']);
          events.push({ type: 'debris', x: rock.x, y: rock.y });
        }
        continue;
      }
      if (gap >= contact) continue;

      const nx = gap === 0 ? 1 : (ship.x - rock.x) / gap;
      const ny = gap === 0 ? 0 : (ship.y - rock.y) / gap;
      ship.x = rock.x + nx * (contact + 1);
      ship.y = rock.y + ny * (contact + 1);
      const inbound = vx * nx + vy * ny;
      if (inbound < 0) {
        ship.vx -= inbound * nx * (1 + BELT.restitution);
        ship.vy -= inbound * ny * (1 + BELT.restitution);
      }
      if (state.time + 1e-9 >= asteroidDamageReady) {
        asteroidDamageReady = state.time + BELT.damageCooldown;
        const damage = Math.round(BELT.damage * (state.upgrades.shield ? UPGRADE.shield.damage : 1));
        state.hull = Math.max(0, state.hull - damage);
        log('impact', 'Asteroid impact', [`${damage} hull damage.`]);
      }
    }
  }

  function solar() {
    const flare = state.flare;
    if (state.time >= flare.at) {
      if (flare.phase === 'quiet') {
        flare.phase = 'warning';
        flare.at += SOLAR.warning;
        log('warning', 'Solar flare imminent', [`Veyl Prime · wave in ${SOLAR.warning} seconds. Clear the corona.`]);
      } else if (flare.phase === 'warning') {
        flare.phase = 'wave';
        flare.at += SOLAR.wave;
        flare.hit = false;
      } else {
        flare.phase = 'quiet';
        flare.at += between(flareRng, ...SOLAR.interval);
        flare.radius = 0;
      }
    }

    if (flare.phase !== 'wave') return;
    const progress = clamp(1 - (flare.at - state.time) / SOLAR.wave, 0, 1);
    flare.radius = STAR.radius * 0.65 + progress * (SOLAR.reach - STAR.radius * 0.65);
    if (!flare.hit && distance(STAR, state.ship) <= flare.radius) {
      flare.hit = true;
      state.hull = Math.max(0, state.hull - SOLAR.damage);
      log('impact', 'Solar wave contact', [`Hull integrity −${SOLAR.damage}.`]);
    }
  }

  function survey(dt, input) {
    const ship = state.ship;
    const nearby = state.sites.filter(site => distance(site, ship) <= surveyRange(site));
    const closest = nearby.reduce((best, site) => {
      if (!best || distance(site, ship) < distance(best, ship)) return site;
      return best;
    }, null);
    if (input.interact && closest && closest.id !== 'haven') {
      state.selected = closest.id;
      if (closest.requires && !state.upgrades[closest.requires]) {
        log('notice', 'Scanner Mk II required', ['Haven Anchorage stocks the upgrade.']);
      } else {
        events.push({ type: 'ping', message: `Scanning ${closest.name}.` });
      }
    }

    const candidate = nearby.find(site => site.id === state.selected) ?? closest;
    state.scanning = null;
    if (!candidate || candidate.charted || (candidate.requires && !state.upgrades[candidate.requires])) return;
    if (Math.hypot(ship.vx, ship.vy) > FLIGHT.surveySpeed) return;
    const factor = state.upgrades.scanner ? UPGRADE.scanner.speed : 1;
    state.scanning = candidate.id;
    candidate.progress = Math.min(1, candidate.progress + dt * factor / candidate.surveyTime);
    if (candidate.progress >= 1) {
      chart(candidate);
      state.scanning = null;
    }
  }

  function conclude() {
    if (state.hull <= 0) state.end = 'wrecked';
    else if (state.charted === state.sites.length) state.end = 'complete';
    else if (state.fuel <= 0 && distance(HAVEN, state.ship) > FLIGHT.dockRange) state.end = 'stranded';
    if (state.end) {
      const title = { complete: 'Mission complete', wrecked: 'Kestrel wrecked', stranded: 'Kestrel stranded' }[state.end];
      log('end', title);
    }
  }

  function step(dt, input = {}) {
    events = [];
    if (state.end || !(dt > 0)) return events;
    state.time += dt;
    setCourse(input);
    fly(dt, input);
    dock(input);
    service(input.service);
    belt(dt, input);
    solar();
    if (state.hull > 0) survey(dt, input);
    const fuelWarning = state.fuel <= FLIGHT.fuelWarning;
    const hullWarning = state.hull <= FLIGHT.hullWarning;
    if (fuelWarning && !lowFuel) log('alarm', 'Low fuel reserve', ['Return to Haven Anchorage.']);
    if (hullWarning && !lowHull) log('alarm', 'Critical hull integrity', ['Return to Haven Anchorage.']);
    lowFuel = fuelWarning;
    lowHull = hullWarning;
    conclude();
    return events;
  }

  return { state, step };
}
