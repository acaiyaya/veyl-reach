export const VIEW = {
  width: 1280,
  height: 720,
  mapWidth: 952,
  top: 76,
  bottom: 674,
};

export const SPACE = { width: 4200, height: 3000 };

export const FLIGHT = {
  step: 1 / 60,
  acceleration: 156,
  maxSpeed: 235,
  brake: 275,
  fuelBurn: 3.2,
  autopilotGain: 3.4,
  autopilotArrival: 10,
  autopilotArrivalSpeed: 19,
  autopilotDeceleration: 0.65,
  approachBuffer: 27,
  surveySpeed: 54,
  surveyBuffer: 76,
  dockRange: 112,
  dockSpeed: 86,
  shipRadius: 12,
  fuelWarning: 24,
  hullWarning: 30,
  boundaryBounce: 0.55,
  startFuel: 100,
  maxHull: 100,
  startCredits: 140,
};

export const BELT = {
  count: 43,
  drift: 16,
  minRadius: 9,
  maxRadius: 33,
  autopilotSpeed: 30,
  autoMineSpeed: 43,
  miningRange: 29,
  miningDelay: 0.55,
  damageCooldown: 0.7,
  restitution: 0.65,
  damagePerSpeed: 0.094,
  minDamage: 5,
  maxDamage: 22,
};

export const SOLAR = {
  first: [23, 36],
  interval: [29, 45],
  warning: 5,
  wave: 2.8,
  reach: 460,
  damage: 32,
};

export const MARKET = { fuel: 2, repair: 3, ore: 24 };
export const SCORING = { site: 1000, timeMax: 3000, timePerSecond: 5 };

export const PALETTE = {
  void: '#080e1e',
  panel: '#0a1423',
  border: '#263b50',
  text: '#eef7fc',
  soft: '#b2c6d8',
  dim: '#849eb5',
  mint: '#73efce',
  amber: '#ffc387',
  red: '#fc9292',
  blue: '#90bffc',
};

export const SITES = [
  {
    id: 'haven', name: 'Haven Anchorage', short: 'Haven', kind: 'station',
    type: 'MERIDIAN PORT', x: 645, y: 1660, radius: 58, color: '#7cebd6',
    blurb: 'Meridian’s last working port keeps a light burning for the missing.',
    payout: 110, surveyTime: 2.1,
  },
  {
    id: 'veyl', name: 'Veyl Prime', short: 'Veyl', kind: 'star',
    type: 'ACTIVE STAR', x: 2330, y: 1390, radius: 153, color: '#ffae64',
    blurb: 'Corona samples show a repeating break in the star’s flare cycle.',
    payout: 290, surveyTime: 4.4,
  },
  {
    id: 'cinderhold', name: 'Cinderhold', short: 'Cinder', kind: 'lava',
    type: 'VOLCANIC WORLD', x: 1680, y: 935, radius: 91, color: '#ff845e',
    blurb: 'Rivers of lava run through the basalt. A heatproof survey buoy still answers.',
    payout: 170, surveyTime: 3.4,
  },
  {
    id: 'thalassa', name: 'Thalassa', short: 'Thalassa', kind: 'ocean',
    type: 'OCEAN WORLD', x: 1045, y: 2260, radius: 107, color: '#6bc9fb',
    blurb: 'A storm belt circles the ocean. Lightning reveals no land above the waves.',
    payout: 165, surveyTime: 3.1,
  },
  {
    id: 'mirell', name: 'Mirell', short: 'Mirell', kind: 'jungle',
    type: 'JUNGLE WORLD', x: 2600, y: 625, radius: 94, color: '#80eaaa',
    blurb: 'The canopy lights up at dusk. Each flash spreads from tree to tree.',
    payout: 190, surveyTime: 3.7,
  },
  {
    id: 'glaciem', name: 'Glaciem', short: 'Glaciem', kind: 'ice',
    type: 'ICE WORLD', x: 3520, y: 720, radius: 103, color: '#b2dcff',
    blurb: 'Frozen methane lakes hold the imprint of a warmer age.',
    payout: 210, surveyTime: 3.5,
  },
  {
    id: 'pyrrhos', name: 'Pyrrhos', short: 'Pyrrhos', kind: 'gas',
    type: 'RINGED GAS GIANT', x: 3250, y: 1800, radius: 124, color: '#f8a774',
    blurb: 'Ice and iron dust feed the rings. A shadow marks a moon forming within them.',
    payout: 240, surveyTime: 4.5,
  },
  {
    id: 'belt', name: "Korrin's Belt", short: 'Korrin', kind: 'belt',
    type: 'MINEABLE ASTEROID FIELD', x: 1410, y: 1550, radius: 235, color: '#e1b18d',
    blurb: 'Rich ore veins cut through fragments of a shattered moon.',
    payout: 155, surveyTime: 3.25,
  },
  {
    id: 'hollow', name: 'The Hollow', short: 'Hollow', kind: 'derelict',
    type: 'DERELICT RELAY', x: 2240, y: 2405, radius: 77, color: '#c6a5ef',
    blurb: 'An emergency recorder remains sealed behind the relay’s buckled hull.',
    payout: 370, surveyTime: 4.2,
    story: {
      title: 'Last watch aboard Aurora’s Promise',
      lines: [
        '“We docked at the relay when the flares took our drive. Everyone made it off the ship.”',
        '“Then the Choir answered our beacon. We’re taking the shuttles through. Leave a light here for anyone looking.”',
      ],
    },
  },
  {
    id: 'choir', name: 'The Silent Choir', short: 'Choir', kind: 'anomaly',
    type: 'DEEP-SPACE ANOMALY', x: 3695, y: 2535, radius: 104, color: '#c0a5ff',
    blurb: 'A phase-locked signal sits beneath the scanner’s noise floor.',
    payout: 465, surveyTime: 5.2, requires: 'scanner',
    story: {
      title: 'Return address',
      lines: [
        'The Mk II resolves a passage through the interference. Beyond it, nine shuttle transponders answer.',
        '“Kestrel, this is Aurora Colony. We see your light. Here are the coordinates for home.”',
      ],
    },
  },
];

export const UPGRADES = [
  { id: 'tank', name: 'Fuel Tank', cost: 225, detail: '+50 fuel capacity', amount: 50 },
  { id: 'scanner', name: 'Scanner Mk II', cost: 390, detail: '65% faster surveys · unlocks the Choir', speed: 1.65 },
  { id: 'shield', name: 'Shield Plating', cost: 280, detail: 'Half damage from asteroid impacts', damage: 0.5 },
  { id: 'ion', name: 'Ion Thruster', cost: 330, detail: '30% less fuel per thrust', fuel: 0.7 },
];
