import { FLIGHT, PALETTE as C, SOLAR, SPACE, VIEW } from './config.js';
import { between, clamp, distance, lerp, mulberry32 } from './random.js';
import { missionClock, scoreFor, serviceOptions, surveyRange } from './world.js';

const { width: W, height: H, mapWidth: MW, top: TOP, bottom: BOTTOM } = VIEW;
const TAU = Math.PI * 2;
const UI = 'system-ui, sans-serif';
const MONO = '"SFMono-Regular", Consolas, "Liberation Mono", monospace';
const LOG_COLORS = {
  survey: C.mint, story: '#d4b8ff', mine: C.amber, purchase: C.blue,
  warning: C.amber, impact: C.red, alarm: C.red, notice: C.blue, end: C.mint,
};

const SURFACES = {
  star: [[173, 29, 14], [255, 112, 35], [255, 245, 176]],
  lava: [[36, 22, 39], [108, 53, 56], [255, 138, 72]],
  ocean: [[14, 34, 82], [40, 139, 189], [198, 241, 248]],
  jungle: [[19, 39, 57], [44, 132, 86], [148, 239, 155]],
  ice: [[35, 58, 133], [84, 149, 195], [224, 247, 252]],
  gas: [[101, 40, 75], [201, 111, 89], [255, 216, 155]],
};

function noise(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const ux = x - ix;
  const uy = y - iy;
  const sx = ux * ux * (3 - 2 * ux);
  const sy = uy * uy * (3 - 2 * uy);
  const cell = (a, b) => {
    const hash = Math.imul(a, 0x1f123bb5) ^ Math.imul(b, 0x5f356495) ^ seed;
    return (Math.imul(hash ^ (hash >>> 16), 0x45d9f3b) >>> 0) / 4294967295;
  };
  return lerp(lerp(cell(ix, iy), cell(ix + 1, iy), sx),
    lerp(cell(ix, iy + 1), cell(ix + 1, iy + 1), sx), sy);
}

function cloud(x, y, seed) {
  return 0.57 * noise(x, y, seed) + 0.29 * noise(x * 2.3, y * 2.3, seed + 1)
    + 0.14 * noise(x * 5.1, y * 5.1, seed + 2);
}

function raster(width, height, pixel) {
  const surface = document.createElement('canvas');
  surface.width = width;
  surface.height = height;
  const ctx = surface.getContext('2d');
  const data = ctx.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const color = pixel(x, y);
      if (color) data.data.set(color, (y * width + x) * 4);
    }
  }
  ctx.putImageData(data, 0, 0);
  return surface;
}

function makeNebula(seed) {
  const palette = [[33, 53, 101], [78, 53, 100], [29, 85, 104]];
  return raster(720, 456, (x, y) => {
    const u = x / 720;
    const v = y / 456;
    const warp = cloud(u * 5, v * 4, seed);
    const ridge = 0.73 - u * 0.43 + (warp - 0.5) * 0.7;
    const band = Math.exp(-((v - ridge) ** 2) * 13);
    const density = cloud(u * 8 + warp * 4, v * 6, seed + 3);
    const fine = noise(u * 51, v * 36, seed + 21);
    const light = band * (density ** 2) * (2 + 0.32 * fine);
    const mix = u < 0.56 ? u / 0.56 : (u - 0.56) / 0.44;
    const first = palette[u < 0.56 ? 0 : 1];
    const last = palette[u < 0.56 ? 1 : 2];
    return [7 + light * lerp(first[0], last[0], mix),
      13 + light * lerp(first[1], last[1], mix), 26 + light * lerp(first[2], last[2], mix), 255];
  });
}

function geography(kind, x, y, seed) {
  const terrain = cloud(x * 4.5, y * 4.5, seed);
  const grain = noise(x * 35, y * 35, seed + 17);
  const bands = (latitude, frequency) => (1 + Math.sin(latitude * frequency)) * 0.5;

  switch (kind) {
    case 'star':
      return 0.34 + 0.48 * terrain + 0.24 * grain + 0.15 * bands(y + terrain * 0.44 - x * 0.21, 27);
    case 'lava': {
      const flow = Math.abs(noise(x * 2.7 + terrain * 1.15, y * 3.3, seed + 6) - 0.5);
      return 0.10 + terrain * 0.32 + 0.08 * grain + 0.82 * Math.exp(-flow * 44);
    }
    case 'ocean': {
      const swell = bands(y + Math.sin(x * 4.3) * 0.16 + terrain * 0.28, 33);
      return 0.12 + 0.4 * terrain + Math.max(0, swell - 0.53) * (0.42 + terrain) + 0.08 * grain;
    }
    case 'jungle':
      return 0.09 + terrain * 0.85 + Math.max(0, terrain - 0.55) * grain * 1.5;
    case 'ice':
      return 0.24 + terrain * 0.58 + clamp((Math.abs(y + x * 0.10) - 0.56) * 1.65, 0, 0.50) + grain * 0.08;
    case 'gas':
      return 0.21 + 0.23 * terrain + 0.38 * bands(y + terrain * 0.095 + x * 0.10, 23)
        + 0.13 * bands(y + terrain * 0.07, 68) + 0.075 * grain;
    default:
      return terrain;
  }
}

function makePlanet(kind, seed) {
  const size = 300;
  const palette = SURFACES[kind];
  return raster(size, size, (px, py) => {
    const x = (px + 0.5) * 2 / size - 1;
    const y = (py + 0.5) * 2 / size - 1;
    const radius = Math.hypot(x, y);
    if (radius > 1) return null;
    const z = Math.sqrt(1 - radius * radius);
    const longitude = Math.atan2(x, z) * 0.72;
    const latitude = Math.asin(y) * 0.68;
    const terrain = clamp(geography(kind, longitude, latitude, seed), 0, 1);
    const angle = clamp(-0.55 * x - 0.39 * y + 0.74 * z, 0, 1);
    const light = kind === 'star' ? 0.79 + angle * 0.27 : 0.23 + angle ** 0.72 * 0.88;
    const rim = kind === 'star' ? (1 - z) ** 3 * 50 : (1 - z) ** 4 * angle * 75;
    const index = terrain < 0.5 ? 0 : 1;
    const color = palette[index].map((channel, i) =>
      (lerp(channel, palette[index + 1][i], terrain * 2 - index) * light) + rim);
    return [...color, clamp((1 - radius) * size * 0.53, 0, 1) * 255];
  });
}

function trace(ctx, points, close = false) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  if (close) ctx.closePath();
}

function circle(ctx, x, y, radius, fill) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  } else {
    ctx.stroke();
  }
}

function halo(ctx, x, y, radius, color, strength = '50') {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color + strength);
  gradient.addColorStop(0.38, color + '22');
  gradient.addColorStop(1, color + '00');
  circle(ctx, x, y, radius, gradient);
}

function rockShape(rock) {
  const rng = mulberry32(rock.id + 172);
  return Array.from({ length: 8 }, (_, i) => {
    const angle = i / 8 * TAU;
    const radius = between(rng, 0.76, 1) * rock.radius;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  });
}

function drawRock(ctx, rock, time, points) {
  ctx.save();
  ctx.translate(rock.x, rock.y);
  ctx.rotate(rock.phase + time * rock.rotation * 0.30);
  const shade = ctx.createLinearGradient(-rock.radius, -rock.radius, rock.radius * 0.75, rock.radius);
  shade.addColorStop(0, '#85727c');
  shade.addColorStop(0.54, '#423647');
  shade.addColorStop(1, '#171d30');
  trace(ctx, points, true);
  ctx.fillStyle = shade;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#b69b9477';
  ctx.stroke();
  trace(ctx, [points[7], [-rock.radius * 0.27, -rock.radius * 0.19], [rock.radius * 0.24, -rock.radius * 0.29], points[1]]);
  ctx.strokeStyle = '#d3a58c77';
  ctx.stroke();
  trace(ctx, [[-rock.radius * 0.26, -rock.radius * 0.18], [-rock.radius * 0.14, rock.radius * 0.12], [rock.radius * 0.13, rock.radius * 0.27]]);
  ctx.strokeStyle = '#edb88d8a';
  ctx.stroke();
  ctx.restore();
}

function station(ctx, site, time) {
  const intact = site.kind === 'station';
  halo(ctx, 0, 0, intact ? 158 : 130, site.color, '48');
  ctx.save();
  ctx.rotate(intact ? -0.40 : 0.62);
  ctx.strokeStyle = site.color + '78';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 43, intact ? 0 : 0.62, intact ? TAU : 5.48);
  ctx.stroke();
  ctx.strokeStyle = intact ? '#8eabba' : '#6b617b';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 48, 0.14, intact ? 3.02 : 2.62);
  ctx.moveTo(-48, 0);
  ctx.arc(0, 0, 48, 3.25, intact ? 6.12 : 4.76);
  ctx.stroke();
  ctx.fillStyle = '#698493';
  ctx.fillRect(-68, -3, 136, 6);
  ctx.fillStyle = '#a9c5d1';
  ctx.fillRect(-20, -36, 40, 72);
  ctx.fillStyle = '#354d63';
  ctx.fillRect(-13, -32, 26, 64);

  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = intact ? '#4881a0' : '#4e4b64';
      ctx.fillRect(25 + i * 9, -19, 7, 38 - i * 3);
      ctx.fillStyle = '#b2d4e099';
      ctx.fillRect(25 + i * 9, -16, 1, 33 - i * 3);
    }
    circle(ctx, 68, 0, 3.5, intact ? C.mint : C.red);
    ctx.restore();
  }

  ctx.globalAlpha = intact ? 0.82 + 0.18 * Math.sin(time * 3) : 0.65;
  ctx.fillStyle = intact ? '#d0fff1' : '#ceb7e6';
  ctx.fillRect(-6, -22, 12, 44);
  ctx.fillStyle = '#132539';
  ctx.fillRect(-3, -10, 6, 20);
  ctx.restore();
}

function anomaly(ctx, color, time) {
  halo(ctx, 0, 0, 194, color, '76');
  ctx.save();
  ctx.rotate(-0.39);
  for (let i = 0; i < 15; i++) {
    const rotation = time * 0.19 + i * 0.18;
    ctx.strokeStyle = i % 3 === 0 ? '#dbc7ff9d' : '#ad8bff45';
    ctx.lineWidth = i % 3 === 0 ? 1.6 : 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, 37 + 5 * i, 19 + 2.2 * i, rotation, 0.20 + i * 0.12, TAU - 0.4);
    ctx.stroke();
  }
  ctx.rotate(0.39);
  circle(ctx, 0, 0, 20, '#17152d');
  ctx.strokeStyle = '#d7ceffcb';
  ctx.lineWidth = 1.5;
  trace(ctx, [[0, -42], [13, 0], [0, 36], [-13, 0]], true);
  ctx.stroke();
  circle(ctx, 0, 0, 4, '#f4eaff');
  ctx.restore();
}

function planetRings(ctx, radius, front) {
  const palette = ['#e7987a70', '#edb89d77', '#885d758e', '#f7d2b077', '#ad7a8293'];
  for (let i = 0; i < 16; i++) {
    const ring = radius * (1.23 + i * 0.041);
    ctx.strokeStyle = palette[i % palette.length];
    ctx.lineWidth = i % 5 === 3 ? 1 : 3.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, ring, ring * 0.27, -0.31, front ? 0 : Math.PI, front ? Math.PI : TAU);
    ctx.stroke();
  }
}

function drawSiteArt(ctx, site, texture, time) {
  ctx.save();
  ctx.translate(site.x, site.y);
  const { radius, kind, color } = site;
  if (texture) {
    halo(ctx, 0, 0, radius * (kind === 'star' ? 2.20 : 1.54), color, kind === 'star' ? 'a0' : '48');
    if (kind === 'gas') planetRings(ctx, radius, false);
    ctx.drawImage(texture, -radius, -radius, radius * 2, radius * 2);
    ctx.lineWidth = kind === 'star' ? 2.7 : 1.1;
    ctx.strokeStyle = color + (kind === 'star' ? 'd9' : '6d');
    circle(ctx, 0, 0, radius + 0.3);
    if (kind === 'gas') planetRings(ctx, radius, true);
  } else if (kind === 'station' || kind === 'derelict') {
    station(ctx, site, time);
  } else if (kind === 'anomaly') {
    anomaly(ctx, color, time);
  } else {
    halo(ctx, 0, 0, radius * 1.11, color, '2e');
    ctx.strokeStyle = '#bca1aa49';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 10]);
    circle(ctx, 0, 0, radius + 3);
  }
  ctx.restore();
}

function drawSurvey(ctx, site, active, time) {
  if (site.charted || (!active && site.progress === 0)) return;
  const radius = site.radius + (site.kind === 'gas' ? 28 : 18);
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#9de5df61';
  ctx.setLineDash([2, 7]);
  circle(ctx, site.x, site.y, radius + 10);
  ctx.setLineDash([]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#85d8d24c';
  circle(ctx, site.x, site.y, radius);
  ctx.strokeStyle = C.mint;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(site.x, site.y, radius, -Math.PI / 2, -Math.PI / 2 + TAU * site.progress);
  ctx.stroke();
  if (active) {
    const angle = -Math.PI / 2 + TAU * site.progress;
    circle(ctx, site.x + radius * Math.cos(angle), site.y + radius * Math.sin(angle),
      4 + 0.8 * Math.sin(time * 8), '#e0fff6');
  }
  ctx.restore();
}

function drawShip(ctx, ship, time) {
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  halo(ctx, -13, 0, 25 + ship.thrust * 17, '#55e7fa', 'c0');
  if (ship.thrust > 0.02) {
    const length = (19 + 7 * Math.sin(time * 58)) * ship.thrust;
    const plume = ctx.createLinearGradient(-19 - length, 0, -12, 0);
    plume.addColorStop(0, '#60b7f900');
    plume.addColorStop(1, '#c5f9ff');
    trace(ctx, [[-13, -4.5], [-19 - length, 0], [-13, 4.5]], true);
    ctx.fillStyle = plume;
    ctx.fill();
  }
  trace(ctx, [[23, 0], [4, -5], [-13, -14], [-10, -5], [-18, -4],
    [-18, 4], [-10, 5], [-13, 14], [4, 5]], true);
  ctx.fillStyle = '#d6edf3';
  ctx.fill();
  ctx.strokeStyle = '#91f4e7';
  ctx.lineWidth = 1.25;
  ctx.stroke();
  trace(ctx, [[22, 0], [3, 5], [-12, 13], [-6, 3], [-16, 4], [-16, 0]], true);
  ctx.fillStyle = '#7b9fb4';
  ctx.fill();
  trace(ctx, [[12, 0], [2, -3], [-6, -2], [-6, 2], [2, 3]], true);
  ctx.fillStyle = '#203951';
  ctx.fill();
  ctx.fillStyle = '#4ce8ea';
  ctx.fillRect(-17, -2, 6, 4);
  ctx.restore();
}

function text(ctx, value, x, y, options = {}) {
  const { size = 15, color = C.text, weight = 500, font = UI, align = 'left', tracking = 0 } = options;
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.letterSpacing = tracking + 'px';
  ctx.fillText(value, x, y);
  ctx.letterSpacing = '0px';
}

function linesFor(ctx, value, width, size = 13) {
  ctx.font = `500 ${size}px ${UI}`;
  const words = value.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? line + ' ' + word : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function rule(ctx, x, y, right, bottom = y, color = C.border) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  trace(ctx, [[x, y], [right, bottom]]);
  ctx.stroke();
}

function box(ctx, x, y, w, h, fill = C.panel, stroke = C.border) {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

function diamond(ctx, x, y, r, color, filled = true) {
  trace(ctx, [[x - r, y], [x, y - r], [x + r, y], [x, y + r]], true);
  if (filled) {
    ctx.fillStyle = color;
    ctx.fill();
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
}

const small = (color = C.dim) => ({ size: 12, color, font: MONO, weight: 700, tracking: 0.9 });
const number = value => String(Math.ceil(Math.max(0, value)));
const currency = value => Math.round(value).toLocaleString('en-US');

function drawHud(ctx, state, muted) {
  ctx.fillStyle = '#080f1b';
  ctx.fillRect(0, 0, W, TOP);
  rule(ctx, 0, TOP - 0.5, W);
  ctx.lineWidth = 1.4;
  diamond(ctx, 40, 37, 16, C.mint, false);
  diamond(ctx, 40, 37, 6, C.mint);
  text(ctx, 'VEYL REACH', 68, 35, { size: 20, weight: 800, tracking: 1.8 });
  text(ctx, 'SSV KESTREL', 69, 54, small());

  const cells = [
    ['FUEL', number(state.fuel), '/' + state.maxFuel, state.fuel / state.maxFuel, state.fuel <= FLIGHT.fuelWarning ? C.amber : C.mint],
    ['HULL', number(state.hull), '/100', state.hull / FLIGHT.maxHull, state.hull <= FLIGHT.hullWarning ? C.red : C.blue],
    ['ORE', String(state.ore), '', null, C.amber],
    ['CREDITS', currency(state.credits), 'CR', null, C.text],
    ['CHARTED', String(state.charted), '/10', state.charted / state.sites.length, C.mint],
    ['MISSION TIME', missionClock(state.time), '', null, C.text],
  ];
  const starts = [236, 399, 558, 674, 838, 1000];
  cells.forEach(([label, value, unit, progress, color], i) => {
    const x = starts[i];
    rule(ctx, x - 16.5, 16, x - 16.5, 61);
    text(ctx, label, x, 24, small());
    text(ctx, value, x, 53, { size: 26, weight: 750, color, font: MONO });
    if (unit) {
      const offset = ctx.measureText(value).width;
      text(ctx, unit, x + offset + 5, 52, { size: 13, color: C.soft, font: MONO });
    }
    if (progress !== null) {
      ctx.fillStyle = '#24384b';
      ctx.fillRect(x, 61, 116, 3);
      ctx.fillStyle = color;
      ctx.fillRect(x, 61, 116 * progress, 3);
    }
  });
  rule(ctx, 1145.5, 16, 1145.5, 61);
  text(ctx, 'AUDIO', 1162, 24, small());
  text(ctx, muted ? 'MUTED' : 'ON', 1162, 50, { size: 17, font: MONO, color: muted ? C.soft : C.mint, weight: 700 });
  text(ctx, '[M]', 1254, 50, { ...small(), align: 'right' });
}

function key(ctx, label, x, y, color = C.soft) {
  ctx.font = `700 12px ${MONO}`;
  const width = ctx.measureText(label).width + 16;
  box(ctx, x, y, width, 22, '#131f30', '#2d4156');
  text(ctx, label, x + width / 2, y + 15, { size: 12, font: MONO, color, weight: 700, align: 'center' });
  return width;
}

function footer(ctx, screen) {
  ctx.fillStyle = '#080f1b';
  ctx.fillRect(0, BOTTOM, W, H - BOTTOM);
  rule(ctx, 0, BOTTOM + 0.5, W);
  const controls = screen === 'title'
    ? [['ENTER', 'Launch'], ['WASD / ↑↓←→', 'Thrust'], ['SPACE', 'Brake'], ['CLICK', 'Set course'], ['E', 'Interact']]
    : [['WASD / ↑↓←→', 'Thrust'], ['SPACE', 'Brake'], ['CLICK', 'Set course'], ['E', 'Interact'], ['TAB', 'System chart'], ['P', 'Pause']];
  let x = 24;
  for (const [label, description] of controls) {
    const keyWidth = key(ctx, label, x, BOTTOM + 12);
    text(ctx, description, x + keyWidth + 8, BOTTOM + 28, { size: 13, color: C.soft });
    x += keyWidth + 8 + ctx.measureText(description).width + 24;
  }
  text(ctx, 'MERIDIAN SURVEY  /  2187', W - 24, BOTTOM + 28, { ...small(), align: 'right' });
}

function makeStars(seed) {
  const rng = mulberry32(seed ^ 0x6bcb3313);
  return Array.from({ length: 790 }, (_, i) => ({
    x: rng() * (MW + 150), y: rng() * 778,
    radius: i % 53 === 0 ? between(rng, 1.2, 2) : between(rng, 0.32, 1.15),
    alpha: between(rng, 0.17, 0.82), layer: between(rng, 0.019, 0.093), color: i % 6 === 0 ? '#e0b8bd' : '#c4daf6',
  }));
}

function drawSpace(ctx, state, camera, art, time) {
  ctx.drawImage(art.nebula, 0, 0, MW, H);
  for (const star of art.stars) {
    const x = ((star.x - camera.x * star.layer) % (MW + 150) + MW + 150) % (MW + 150);
    const y = ((star.y - camera.y * star.layer) % 778 + 778) % 778;
    ctx.globalAlpha = star.alpha;
    circle(ctx, x, y, star.radius, star.color);
    if (star.radius > 1.45) {
      ctx.globalAlpha *= 0.29;
      rule(ctx, x - 4, y, x + 4, y, star.color);
      rule(ctx, x, y - 4, x, y + 4, star.color);
    }
  }
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);
  ctx.rotate(camera.roll ?? 0);
  const corners = [[0, 0], [MW, 0], [0, BOTTOM], [MW, BOTTOM]]
    .map(([x, y]) => unprojected({ x, y }, camera));
  const left = Math.min(...corners.map(point => point.x));
  const top = Math.min(...corners.map(point => point.y));
  const right = Math.max(...corners.map(point => point.x));
  const bottom = Math.max(...corners.map(point => point.y));
  const step = 160;
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#abc6ed1e';
  ctx.beginPath();
  for (let x = Math.ceil(left / step) * step; x < right; x += step) {
    for (let y = Math.ceil(top / step) * step; y < bottom; y += step) {
      ctx.moveTo(x - 4, y);
      ctx.lineTo(x + 4, y);
      ctx.moveTo(x, y - 4);
      ctx.lineTo(x, y + 4);
    }
  }
  ctx.stroke();
  ctx.strokeStyle = '#8baad346';
  ctx.setLineDash([8, 9]);
  ctx.strokeRect(0, 0, SPACE.width, SPACE.height);
  ctx.setLineDash([]);

  for (const site of state.sites) {
    const margin = site.radius + 300;
    if (site.x < left - margin || site.y < top - margin || site.x > right + margin || site.y > bottom + margin) continue;
    drawSiteArt(ctx, site, art.planets[site.id], time);
    drawSurvey(ctx, site, state.scanning === site.id, time);
  }
  for (const rock of state.asteroids) {
    if (!rock.mined && rock.x >= left - 40 && rock.y >= top - 40 && rock.x <= right + 40 && rock.y <= bottom + 40) {
      drawRock(ctx, rock, time, art.rocks[rock.id]);
    }
  }
  drawFlare(ctx, state, time);
  drawCourse(ctx, state);
  for (const particle of art.particles) {
    ctx.globalAlpha = 0.75 * particle.life / particle.duration;
    circle(ctx, particle.x, particle.y, particle.size, particle.color);
  }
  ctx.globalAlpha = 1;
  drawShip(ctx, state.ship, time);
  ctx.restore();
}

function drawCourse(ctx, state) {
  if (!state.destination) return;
  const point = state.destination;
  ctx.save();
  ctx.strokeStyle = '#86f2d59b';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 8]);
  const angle = Math.atan2(point.y - state.ship.y, point.x - state.ship.x);
  trace(ctx, [[state.ship.x + Math.cos(angle) * 22, state.ship.y + Math.sin(angle) * 22], [point.x, point.y]]);
  ctx.stroke();
  ctx.setLineDash([]);
  diamond(ctx, point.x, point.y, 8, C.mint, false);
  ctx.restore();
}

function drawFlare(ctx, state, time) {
  const { phase, radius } = state.flare;
  if (phase === 'quiet') return;
  const star = state.sites.find(site => site.kind === 'star');
  ctx.save();
  if (phase === 'warning') {
    ctx.globalAlpha = 0.6 + Math.sin(time * 14) * 0.35;
    halo(ctx, star.x, star.y, SOLAR.reach, '#ff8c50', '90');
    ctx.setLineDash([8, 10]);
    ctx.strokeStyle = '#ff905ea0';
    ctx.lineWidth = 2;
    circle(ctx, star.x, star.y, SOLAR.reach);
  } else {
    ctx.strokeStyle = '#ff8a4c36';
    ctx.lineWidth = 29;
    circle(ctx, star.x, star.y, radius);
    ctx.strokeStyle = '#ffbe80df';
    ctx.lineWidth = 3.5;
    circle(ctx, star.x, star.y, radius);
    ctx.strokeStyle = '#ff9b59a5';
    ctx.lineWidth = 2;
    circle(ctx, star.x, star.y, radius + 13);
  }
  ctx.restore();
}

function rotated({ x, y }, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

function projected(point, camera) {
  const { x, y } = camera.roll ? rotated(point, camera.roll) : point;
  return { x: (x - camera.x) * camera.zoom, y: (y - camera.y) * camera.zoom };
}

function unprojected(point, camera) {
  const origin = { x: point.x / camera.zoom + camera.x, y: point.y / camera.zoom + camera.y };
  return camera.roll ? rotated(origin, -camera.roll) : origin;
}

function siteLabels(ctx, state, camera, isTitle) {
  for (const site of state.sites) {
    if (isTitle && site.id === 'belt') continue; // The title covers this label.
    const screen = projected(site, camera);
    let y = screen.y + (site.kind === 'belt' ? -site.radius - 19 : site.radius + 31) * camera.zoom;
    if (camera.roll && y > BOTTOM - 24) y = screen.y - (site.radius + 22) * camera.zoom;
    const edge = camera.roll ? 16 : 34;
    if (screen.x < edge || screen.x > MW - edge || y < TOP + 26 || y > BOTTOM - 24) continue;
    const active = state.selected === site.id || state.scanning === site.id;
    ctx.font = `700 15px ${UI}`;
    const width = ctx.measureText(site.name).width + 37;
    const x = camera.roll ? clamp(screen.x - width / 2, 8, MW - width - 8) : screen.x - width / 2;
    box(ctx, x, y - 17, width, 26, '#0a1424e8', active ? site.color + '9e' : '#385068a0');
    diamond(ctx, x + 13, y - 4, 3.5, site.charted ? C.mint : site.color, site.charted);
    text(ctx, site.name, x + 23, y + 1, { size: 15, weight: 700 });
    if (state.scanning === site.id) {
      text(ctx, 'SURVEY ' + Math.floor(site.progress * 100) + '%', screen.x, y + 26,
        { ...small(C.mint), align: 'center' });
    }
  }
}

function sectorCoordinates(ctx, state, showObjective) {
  const { ship, destination, docked, flare } = state;
  box(ctx, 22, 94, 224, 31, '#0b1524e7');
  text(ctx, 'X ' + String(Math.round(ship.x)).padStart(4, '0'), 34, 114, small(C.soft));
  rule(ctx, 100.5, 101, 100.5, 118);
  text(ctx, 'Y ' + String(Math.round(ship.y)).padStart(4, '0'), 112, 114, small(C.soft));
  rule(ctx, 179.5, 101, 179.5, 118);
  text(ctx, String(Math.round(Math.hypot(ship.vx, ship.vy))).padStart(3, '0') + ' V', 190, 114, small(C.soft));
  if (showObjective) {
    let nearest;
    let gap = Infinity;
    for (const site of state.sites) {
      if (site.charted) continue;
      const range = distance(ship, site);
      if (range >= gap) continue;
      nearest = site;
      gap = range;
    }
    const hint = nearest ? `NEXT: ${nearest.name} — ${Math.round(gap)}u` : 'ALL SITES CHARTED';
    box(ctx, 22, 129, 281, 26, '#0b1524e7');
    text(ctx, hint, 34, 146, small(C.mint));
  }
  if (flare.phase !== 'quiet') {
    const warning = flare.phase === 'warning'
      ? 'SOLAR FLARE IN ' + Math.max(1, Math.ceil(flare.at - state.time)) + 'S'
      : 'SOLAR WAVE ACTIVE';
    box(ctx, MW - 235, 94, 213, 31, '#331d25e8', '#ae6f64');
    diamond(ctx, MW - 219, 109, 4, C.amber);
    text(ctx, warning, MW - 207, 114, small(C.amber));
  } else if (destination || docked) {
    box(ctx, MW - 178, 94, 156, 31, '#0d1c2ae8', '#3b6369');
    diamond(ctx, MW - 162, 109, 4, C.mint);
    text(ctx, destination ? 'AUTOPILOT' : 'DOCKED · E', MW - 151, 114, small(C.mint));
  }
}

function drawLog(ctx, state, logOffset, register) {
  const x = MW;
  const right = W - 18;
  ctx.fillStyle = '#0a1321';
  ctx.fillRect(x, TOP, W - x, BOTTOM - TOP);
  rule(ctx, x + 0.5, TOP, x + 0.5, BOTTOM);
  text(ctx, 'DISCOVERY LOG', x + 22, 112, { size: 19, weight: 800, tracking: 1.2 });

  for (const [i, label, action] of [[0, '‹', 'logNewer'], [1, '›', 'logOlder']]) {
    const left = right - 55 + i * 29;
    box(ctx, left, 94, 24, 23, '#132034');
    text(ctx, label, left + 12, 111, { size: 21, align: 'center', color: C.soft });
    register(left, 94, 24, 23, { type: action });
  }
  rule(ctx, x + 19, 128.5, right);

  const records = state.log.slice().reverse().slice(logOffset);
  let y = 143;
  for (const record of records) {
    const title = linesFor(ctx, record.title, 267, 15);
    const body = record.lines.flatMap(line => linesFor(ctx, line, 267));
    const height = 27 + title.length * 18 + body.length * 16;
    if (y + height > 518 && y > 143) break;
    const color = LOG_COLORS[record.kind] ?? C.soft;
    ctx.fillStyle = color;
    ctx.fillRect(x + 20, y + 1, 2, height - 14);
    text(ctx, missionClock(record.time) + '  /  ' + record.kind.toUpperCase(), x + 31, y + 11, small(color));
    title.forEach((line, i) => text(ctx, line, x + 31, y + 32 + i * 18, { size: 15, weight: 750 }));
    body.forEach((line, i) => text(ctx, line, x + 31, y + 33 + title.length * 18 + i * 16, { size: 13, color: C.soft }));
    y += height;
    rule(ctx, x + 20, y - 4.5, right - 2, y - 4.5, '#1f2f43');
  }

  const nearest = state.sites.find(site => site.id === state.scanning)
    ?? state.sites.find(site => site.id === state.selected)
    ?? state.sites.find(site => distance(site, state.ship) <= surveyRange(site));
  box(ctx, x + 18, 526, 289, 127, '#111f31', '#2d4258');
  if (!nearest) {
    text(ctx, 'NAVIGATION', x + 32, 551, small(C.mint));
    text(ctx, 'Open space', x + 32, 578, { size: 19, weight: 750 });
    text(ctx, 'Choose a site on the system chart.', x + 32, 608, { size: 14, color: C.soft });
    return;
  }
  const locked = nearest.requires && !state.upgrades[nearest.requires];
  const status = nearest.charted ? 'CHARTED' : locked ? 'SCANNER MK II REQUIRED'
    : state.scanning === nearest.id ? 'SURVEYING · ' + Math.floor(nearest.progress * 100) + '%'
    : nearest.type;
  text(ctx, status, x + 32, 551, small(locked ? C.amber : nearest.color));
  text(ctx, nearest.name, x + 32, 578, { size: 21, weight: 750 });
  const detail = nearest.id === 'haven' && state.docked ? 'Press E for station services.'
    : nearest.charted ? nearest.blurb : locked ? 'The upgrade is available at Haven Anchorage.'
      : 'Hold position within survey range.';
  linesFor(ctx, detail, 248, 14).slice(0, 3).forEach((line, i) =>
    text(ctx, line, x + 32, 602 + i * 17, { size: 14, color: C.soft }));
}

function chartPoint(point, area) {
  return { x: area.x + point.x / SPACE.width * area.w, y: area.y + point.y / SPACE.height * area.h };
}

function mapGrid(ctx, area) {
  const { x, y, w, h } = area;
  box(ctx, x, y, w, h, '#0b1728', '#34465c');
  for (let i = 1; i < 6; i++) {
    const gx = x + Math.round(w * i / 6) + 0.5;
    rule(ctx, gx, y + 1, gx, y + h - 1, '#1b2e43');
  }
  for (let i = 1; i < 4; i++) {
    const gy = y + Math.round(h * i / 4) + 0.5;
    rule(ctx, x + 1, gy, x + w - 1, gy, '#1b2e43');
  }
}

function plot(ctx, state, area, full = false) {
  mapGrid(ctx, area);
  const ship = chartPoint(state.ship, area);
  if (state.destination) {
    const target = chartPoint(state.destination, area);
    ctx.setLineDash([3, 4]);
    rule(ctx, ship.x, ship.y, target.x, target.y, '#77eed987');
    ctx.setLineDash([]);
    diamond(ctx, target.x, target.y, 3, C.mint, false);
  }

  for (const site of state.sites) {
    const point = chartPoint(site, area);
    const color = site.charted ? C.mint : site.color;
    if (site.id === 'haven') {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.strokeRect(point.x - 4.5, point.y - 4.5, 9, 9);
    } else if (site.kind === 'star') {
      circle(ctx, point.x, point.y, 4, site.color);
    } else {
      diamond(ctx, point.x, point.y, full ? 5 : 3.6, color, site.charted);
    }
    if (full) {
      text(ctx, site.name, point.x, point.y - 14, { size: 15, color, weight: 750, align: 'center' });
      const locked = site.requires && !state.upgrades[site.requires];
      text(ctx, locked ? 'MK II REQUIRED' : site.charted ? 'CHARTED' : site.type, point.x, point.y + 21,
        { ...small(locked ? C.amber : C.dim), size: 11, tracking: 0.1, align: 'center' });
    } else if (site.id === 'haven') {
      text(ctx, 'HAVEN', point.x + 8, point.y + 4, { ...small(C.soft), size: 9, tracking: 0.2 });
    }
  }

  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(state.ship.angle);
  trace(ctx, [[7, 0], [-4, -3.5], [-2, 0], [-4, 3.5]], true);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.restore();
}

function minimap(ctx, state, register, screen) {
  const y = 484;
  const w = 269;
  const h = 169;
  const x = screen === 'title' ? MW - w - 22 : 22;
  const area = { x: x + 11, y: y + 39, w: w - 22, h: h - 49 };
  box(ctx, x, y, w, h, '#0b1525ef', '#3a5168');
  text(ctx, 'SYSTEM CHART', x + 12, y + 25, { size: 14, weight: 800, tracking: 0.8 });
  key(ctx, 'TAB', x + w - 46, y + 8);
  plot(ctx, state, area);
  register(x, y, w, 39, { type: 'chart' });
  register(area.x, area.y, area.w, area.h, { type: 'minimap', area });
}

function button(ctx, register, label, hint, x, y, w, action, pointer) {
  const hover = pointer && pointer.x >= x && pointer.x < x + w && pointer.y >= y && pointer.y < y + 44;
  box(ctx, x, y, w, 44, hover ? '#b2ffe8' : C.mint, '#c3ffe9');
  text(ctx, label, x + 15, y + 28, { size: 15, weight: 800, color: '#0a222b' });
  const right = { ...small('#183c43'), align: 'right' };
  text(ctx, hint, x + w - 14, y + 27, right);
  register(x, y, w, 44, { type: action });
}

function titleScreen(ctx, state, camera, time, register, pointer) {
  const haven = state.sites[0];
  const p = projected(haven, camera);
  const inner = 113 * camera.zoom;
  const outer = 155 * camera.zoom;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, TOP, MW, BOTTOM - TOP);
  ctx.clip();
  ctx.strokeStyle = '#9ae6ed2e';
  ctx.setLineDash([3, 9]);
  ctx.lineWidth = 1.4;
  circle(ctx, p.x, p.y, inner);
  circle(ctx, p.x, p.y, outer);
  ctx.setLineDash([]);
  for (const angle of [0.13, 2.52, 3.65, 5.22]) {
    ctx.strokeStyle = '#82d1d099';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, outer, angle, angle + 0.18);
    ctx.stroke();
  }
  const beam = time * 0.36;
  circle(ctx, p.x + Math.cos(beam) * inner, p.y + Math.sin(beam) * inner, 2, C.mint);
  ctx.restore();

  const shade = ctx.createRadialGradient(319, 327, 81, 319, 327, 270);
  shade.addColorStop(0, '#080e1db0');
  shade.addColorStop(1, '#080e1d00');
  ctx.fillStyle = shade;
  ctx.fillRect(0, TOP, MW, BOTTOM - TOP);

  rule(ctx, 168, 178.5, 218, 178.5, C.mint);
  text(ctx, 'MERIDIAN SURVEY  /  2187', 231, 183, small(C.mint));
  text(ctx, 'VEYL', 162, 274, { size: 110, weight: 850, tracking: 3 });
  text(ctx, 'REACH', 162, 367, { size: 110, weight: 850, tracking: 1, color: '#a7efd9' });
  text(ctx, 'Aurora’s Promise vanished in this system.', 169, 403, { size: 18, color: C.soft });
  text(ctx, 'Take the Kestrel out and chart all ten sites.', 169, 428, { size: 18, color: C.soft });
  button(ctx, register, 'Launch the Kestrel', 'ENTER', 169, 448, 260, 'launch', pointer);
}

function dockPanel(ctx, state, register, pointer) {
  const x = 483;
  const y = 147;
  const w = 447;
  const h = 475;
  box(ctx, x, y, w, h, '#0b1627fa', '#5e9b9b');
  ctx.fillStyle = C.mint;
  ctx.fillRect(x + 1, y + 1, w - 2, 3);
  register(x, y, w, h, { type: 'block' });
  text(ctx, 'STATION', x + 22, y + 31, small(C.mint));
  text(ctx, 'Haven Anchorage', x + 22, y + 64, { size: 27, weight: 800 });
  const closeX = x + w - 45;
  box(ctx, closeX, y + 18, 25, 25, '#16283a');
  text(ctx, '×', closeX + 12.5, y + 37, { size: 20, align: 'center' });
  register(closeX, y + 18, 25, 25, { type: 'dockClose' });

  serviceOptions(state).forEach((option, index) => {
    const rowX = x + 21;
    const rowY = y + 84 + index * 49;
    const rowW = w - 42;
    const hasPointer = pointer && pointer.x >= rowX && pointer.x <= rowX + rowW
      && pointer.y >= rowY && pointer.y <= rowY + 44;
    box(ctx, rowX, rowY, rowW, 44, hasPointer && option.available ? '#1b3643' : '#111f32');
    key(ctx, option.key, rowX + 9, rowY + 10, option.available ? C.mint : C.dim);
    text(ctx, option.name, rowX + 46, rowY + 18, { weight: 750, size: 14 });
    text(ctx, option.detail, rowX + 46, rowY + 36, { color: C.soft, size: 12 });
    const charge = option.cost < 0 ? '+' + currency(-option.cost) + ' CR' : currency(option.cost) + ' CR';
    const right = rowX + rowW - 12;
    const amountStyle = { ...small(option.available || option.status === 'OWNED' ? C.mint : C.dim), align: 'right' };
    if (!option.available && option.units === undefined) {
      const statusX = right - 80;
      text(ctx, charge, statusX - 16, rowY + 18, amountStyle);
      text(ctx, option.status, statusX, rowY + 18, { ...amountStyle, align: 'left' });
    } else {
      text(ctx, option.available ? charge : option.status, right, rowY + 27, amountStyle);
    }
    if (option.available) register(rowX, rowY, rowW, 44, { type: 'service', id: option.id });
  });
  text(ctx, 'E / ESC to close   ·   Thrust or plot a course to undock', x + 23, y + h - 19,
    { size: 13, color: C.soft });
}

function chartPanel(ctx, state, register) {
  const x = 31;
  const y = 111;
  const w = 890;
  const h = 539;
  const area = { x: x + 28, y: y + 82, w: w - 56, h: h - 119 };
  box(ctx, x, y, w, h, '#0a1525fa', '#416278');
  ctx.fillStyle = C.mint;
  ctx.fillRect(x + 1, y + 1, w - 2, 3);
  text(ctx, 'Veyl system chart', x + 25, y + 47, { size: 29, weight: 800 });
  text(ctx, 'SELECT A SITE TO PLOT A COURSE', x + w - 72, y + 46, { ...small(), align: 'right' });
  box(ctx, x + w - 51, y + 24, 26, 26, '#16283a');
  text(ctx, '×', x + w - 38, y + 44, { size: 20, align: 'center' });
  plot(ctx, state, area, true);
  text(ctx, '◆  Charted       ◇  Unsurveyed       ▷  Kestrel', x + 29, y + h - 15, { size: 13, color: C.soft });
  register(0, TOP, MW, BOTTOM - TOP, { type: 'block' });
  register(x + w - 51, y + 24, 26, 26, { type: 'chart' });
  register(area.x, area.y, area.w, area.h, { type: 'minimap', area });
}

function statusScreen(ctx, state, screen, best, register, pointer) {
  const paused = screen === 'pause';
  const success = screen === 'complete';
  const headline = {
    pause: 'Flight paused', complete: 'MISSION COMPLETE', wrecked: 'KESTREL WRECKED', stranded: 'KESTREL STRANDED',
  }[screen];
  const summary = {
    pause: 'Mission time and ship systems are on hold.',
    complete: 'All ten sites charted. Aurora Colony has sent its coordinates.',
    wrecked: 'Hull integrity failed in the Veyl system.',
    stranded: 'The Kestrel ran out of fuel beyond Haven’s docking range.',
  }[screen];
  const x = paused ? 202 : 71;
  const y = paused ? 226 : 163;
  const w = paused ? 548 : success ? Math.round(MW * 0.62) : 689;
  const h = paused ? 221 : success ? 397 : 409;
  const accent = paused || success ? C.mint : C.amber;
  ctx.fillStyle = '#0509186b';
  ctx.fillRect(0, TOP, MW, BOTTOM - TOP);
  box(ctx, x, y, w, h, '#0b1526f5', '#486675');
  ctx.fillStyle = accent;
  ctx.fillRect(x + 1, y + 1, w - 2, 3);
  if (!paused) text(ctx, 'MERIDIAN SURVEY  /  FLIGHT REPORT', x + 28, y + 38, small(accent));
  text(ctx, headline, x + 27, y + (paused ? 60 : 91), { size: paused ? 37 : 47, weight: 830, tracking: 0.3 });
  text(ctx, summary, x + 29, y + (paused ? 92 : 124), { size: 16, color: C.soft });
  if (!paused) {
    rule(ctx, x + 28, y + 147.5, x + w - 28);
    const stats = [
      ['MISSION TIME', missionClock(state.time)], ['FUEL USED', number(state.stats.fuelUsed)],
      ['CREDITS EARNED', currency(state.stats.creditsEarned)], ['ORE MINED', currency(state.stats.oreMined)],
    ];
    stats.forEach(([label, value], index) => {
      const sx = x + 29 + index * (success ? (w - 58) / stats.length : 161);
      text(ctx, label, sx, y + 174, small());
      text(ctx, value, sx, y + 212, { size: 29, color: C.text, font: MONO, weight: 700 });
    });
    rule(ctx, x + 28, y + 229.5, x + w - 28);
    text(ctx, 'MISSION SCORE', x + 29, y + 256, small(accent));
    text(ctx, currency(scoreFor(state)), x + 27, y + 307, { size: 49, color: accent, font: MONO, weight: 750 });
    text(ctx, 'PERSONAL BEST', x + 278, y + 256, small());
    text(ctx, currency(Math.max(best, scoreFor(state))), x + 278, y + 297, { size: 32, font: MONO, weight: 750 });
  }
  button(ctx, register, paused ? 'Resume flight' : 'Fly again', paused ? 'P' : 'R',
    x + 29, y + h - 67, 202, paused ? 'resume' : 'restart', pointer);
}

function currentCamera(state, screen) {
  if (screen === 'title') {
    const home = state.sites[0];
    const star = state.sites.find(site => site.kind === 'star');
    const zoom = 0.41;
    const roll = 0.25;
    const midpoint = rotated({ x: (home.x + star.x) / 2, y: (home.y + star.y) / 2 }, roll);
    // Bias the midpoint left to make room for Mirell on the right.
    return { x: midpoint.x - 382 / zoom, y: midpoint.y - (TOP + BOTTOM) / 2 / zoom, zoom, roll };
  }
  if (screen === 'complete' || screen === 'wrecked' || screen === 'stranded') {
    return { x: state.ship.x - 642, y: state.ship.y - 387, zoom: 1 };
  }
  return { x: state.ship.x - 462, y: state.ship.y - 371, zoom: 1 };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const art = { planets: {}, particles: [], stars: [], rocks: [], nebula: null };
  let camera;
  let activeState;
  let hotspots = [];
  let particleRng;
  let lastParticle = 0;

  function reset(state) {
    art.nebula = makeNebula(state.seed);
    art.stars = makeStars(state.seed);
    art.rocks = state.asteroids.map(rockShape);
    art.planets = Object.fromEntries(state.sites
      .filter(site => SURFACES[site.kind])
      .map((site, index) => [site.id, makePlanet(site.kind, state.seed + (index + 1) * 97)]));
    art.particles = [];
    particleRng = mulberry32(state.seed ^ 0x2bd372ad);
    lastParticle = 0;
  }

  function particle(x, y, vx, vy, duration, color) {
    art.particles.push({ x, y, vx, vy, duration, life: duration, color, size: between(particleRng, 0.7, 2.3) });
  }

  function debris(x, y) {
    for (let i = 0; i < 16; i++) {
      const angle = between(particleRng, 0, TAU);
      const speed = between(particleRng, 16, 90);
      particle(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, between(particleRng, 0.26, 0.7), C.amber);
    }
  }

  function updateParticles(state, dt, time, moving) {
    if (!moving) return;
    const ship = state.ship;
    if (ship.thrust > 0.08 && time > lastParticle + 0.024) {
      lastParticle = time;
      const back = ship.angle + Math.PI;
      for (let i = 0; i < 3; i++) {
        const angle = back + between(particleRng, -0.20, 0.20);
        const speed = between(particleRng, 43, 120);
        particle(ship.x + Math.cos(back) * 17, ship.y + Math.sin(back) * 17,
          Math.cos(angle) * speed + ship.vx * 0.26, Math.sin(angle) * speed + ship.vy * 0.26,
          between(particleRng, 0.16, 0.47), i % 2 ? '#c2fff8' : '#71c6ff');
      }
    }
    art.particles = art.particles.filter(p => {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      return p.life > 0;
    });
  }

  function hit(point) {
    return hotspots.findLast(box => point.x >= box.x && point.y >= box.y
      && point.x < box.x + box.w && point.y < box.y + box.h);
  }

  function resolveClick(point) {
    if (!activeState) return null;
    const match = hit(point);
    if (match && match.action.type !== 'minimap') return match.action;
    let waypoint;
    let site;
    if (match) {
      const { area } = match.action;
      waypoint = { x: (point.x - area.x) * SPACE.width / area.w, y: (point.y - area.y) * SPACE.height / area.h };
      const radius = area.w > 500 ? 64 : 13;
      site = activeState.sites.find(item => {
        const symbol = chartPoint(item, area);
        return Math.abs(symbol.x - point.x) <= radius && point.y >= symbol.y - (area.w > 500 ? 22 : 9)
          && point.y <= symbol.y + (area.w > 500 ? 24 : 9);
      });
    } else if (point.x < MW && point.y >= TOP && point.y < BOTTOM) {
      waypoint = unprojected(point, camera);
      const candidates = activeState.sites.filter(item => distance(item, waypoint) <= item.radius + 20
        || (Math.abs(waypoint.x - item.x) < item.name.length * 4.3 + 18
        && Math.abs(waypoint.y - item.y - (item.kind === 'belt' ? -item.radius - 19 : item.radius + 31)) <= 25));
      site = candidates.sort((a, b) => distance(a, waypoint) - distance(b, waypoint))[0];
    }
    if (site) return { type: 'site', id: site.id };
    return waypoint ? { type: 'waypoint', waypoint } : null;
  }

  function draw(state, ui, time, dt, pointer) {
    activeState = state;
    hotspots = [];
    const register = (x, y, w, h, action) => hotspots.push({ x, y, w, h, action });
    const { screen, muted, logOffset, dockOpen, chartOpen, best, moving } = ui;
    camera = currentCamera(state, screen);
    updateParticles(state, dt, time, moving);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, TOP, MW, BOTTOM - TOP);
    ctx.clip();
    drawSpace(ctx, state, camera, art, time);
    siteLabels(ctx, state, camera, screen === 'title');
    if (screen !== 'title') sectorCoordinates(ctx, state, screen === 'play' || screen === 'complete');
    ctx.restore();

    drawHud(ctx, state, muted);
    register(1146, 0, W - 1146, TOP, { type: 'mute' });
    footer(ctx, screen);
    drawLog(ctx, state, logOffset, register);
    if (screen === 'title') titleScreen(ctx, state, camera, time, register, pointer);
    minimap(ctx, state, register, screen);
    if (screen === 'play' && dockOpen && !chartOpen) dockPanel(ctx, state, register, pointer);
    if (screen === 'play' && chartOpen) chartPanel(ctx, state, register);
    if (screen !== 'title' && screen !== 'play') statusScreen(ctx, state, screen, best, register, pointer);
    const hovered = pointer && resolveClick(pointer);
    canvas.style.cursor = hovered?.type === 'waypoint' ? 'crosshair'
      : hovered && hovered.type !== 'block' ? 'pointer' : 'default';
  }

  return { reset, draw, resolveClick, debris };
}
