import { FLIGHT, SITES } from './config.js';

function entry(state, time, kind, title, ...lines) {
  state.log.push({ time, kind, title, lines });
}

function mark(state, id, time) {
  const site = state.sites.find(item => item.id === id);
  site.progress = 1;
  site.charted = true;
  state.charted++;
  state.stats.creditsEarned += site.payout;
  entry(state, time, 'survey', site.name + ' charted', site.blurb, `+${site.payout} CR survey award`);
  if (site.story) entry(state, time, 'story', site.story.title, ...site.story.lines);
}

function position(state, id, dx, dy, angle) {
  const site = SITES.find(item => item.id === id);
  Object.assign(state.ship, { x: site.x + dx, y: site.y + dy, angle });
  state.selected = id;
  state.docked = false;
  return site;
}

export function applyShot(world, name) {
  const { state } = world;
  if (name === 'start') return 'title';
  if (name === 'station') {
    mark(state, 'haven', 3);
    mark(state, 'belt', 41);
    entry(state, 44, 'mine', '+6 ore recovered', 'Korrin’s Belt · cargo secured.');
    mark(state, 'cinderhold', 67);
    Object.assign(state, { time: 160, fuel: 78, hull: 92, credits: 320, ore: 6 });
    Object.assign(state.stats, { fuelUsed: 22, oreMined: 6 });
    state.flare.at += state.time;
    return 'play';
  }
  if (name !== 'play' && name !== 'end') return null;

  mark(state, 'haven', 3);
  mark(state, 'thalassa', 18);
  mark(state, 'belt', 41);
  entry(state, 44, 'mine', '+6 ore recovered', 'Korrin’s Belt · cargo secured.');
  entry(state, 48, 'mine', '+8 ore recovered', 'Korrin’s Belt · cargo secured.');
  mark(state, 'cinderhold', 67);
  mark(state, 'mirell', 93);
  entry(state, 110, 'warning', 'Solar flare imminent', 'Veyl Prime · wave in 5 seconds. Clear the corona.');

  Object.assign(state, { time: 126, fuel: 62, hull: 84, ore: 14 });
  Object.assign(state.stats, { fuelUsed: 38, oreMined: 14 });
  state.credits = FLIGHT.startCredits + state.stats.creditsEarned;
  position(state, 'pyrrhos', -155, 47, -0.34);
  state.scanning = 'pyrrhos';
  state.sites.find(site => site.id === 'pyrrhos').progress = 0.64;
  state.flare.at += state.time;

  if (name === 'play') return 'play';

  mark(state, 'pyrrhos', 129);
  mark(state, 'glaciem', 155);
  entry(state, 180, 'purchase', 'Scanner Mk II', '390 CR paid at Haven Anchorage.');
  mark(state, 'veyl', 205);
  mark(state, 'hollow', 224);
  mark(state, 'choir', 252);
  entry(state, 252, 'end', 'Mission complete');
  position(state, 'choir', -153, 59, -0.39);
  state.upgrades = { scanner: true };
  state.scanning = null;
  state.time = 252;
  state.fuel = 31;
  state.ore = 0;
  state.stats.creditsEarned += 336;
  state.credits = FLIGHT.startCredits + state.stats.creditsEarned - 542;
  state.stats.fuelUsed = 145;
  state.end = 'complete';
  return 'complete';
}
