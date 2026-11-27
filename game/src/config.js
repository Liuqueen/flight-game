// Coastal Courier — tuning, course layout and palette.
// All distances are feet, speeds are knots, altitudes are feet above the ground.
export const STEP = 1 / 60;
export const BEST_KEY = 'coastal-courier-best';

// The course: North Field (runway 1) to South Field (runway 2), along a coast.
export const COURSE = {
  width: 6000, // half-width of the flyable corridor, feet either side of the centreline
  length: 30500, // feet from the first threshold to the second
  runwayLength: 1500,
  runwayHalfWidth: 60,
  runway2Start: 29000,
};

// Eight rings to thread on the way south. x is lateral feet, y is altitude feet.
export const RINGS = [
  { x: -350, y: 600, z: 4000 },
  { x: 420, y: 900, z: 7500 },
  { x: -150, y: 1200, z: 11000 },
  { x: 600, y: 800, z: 14500 },
  { x: -550, y: 1100, z: 18000 },
  { x: 250, y: 700, z: 21500 },
  { x: -300, y: 900, z: 24500 },
  { x: 80, y: 300, z: 26500 },
];
export const RING_RADIUS = 120;

// The plane: a small red-and-cream mail plane, the "Kite".
export const PLANE = {
  maxSpeed: 180, // knots at full throttle
  cruiseSpeed: 140,
  stallSpeed: 58, // knots: below this the nose drops
  rotateSpeed: 75, // knots: enough to lift off
  accel: 9, // knots per second toward the throttle's target speed
  maxPitch: 20, // degrees nose up
  minPitch: -15, // degrees nose down
  maxRoll: 45, // degrees of bank
  pitchRate: 28, // degrees per second toward the target pitch
  rollRate: 70, // degrees per second toward the target roll
  turnRate: 0.32, // heading degrees per second per degree of bank
  fuelDrain: 0.32, // percent per second at full throttle
  fuelDrainIdle: 0.1, // percent per second at idle
  hardLandingFpm: 1100, // a touchdown harder than this hurts the plane
  maxDamage: 100,
};

export const SCORE = {
  ring: 100,
  landing: 500,
  fuelBonusPerPercent: 5,
  timeBonusPerSecond: 2, // under the 300 s par time
  parTime: 300,
};

// Dawn palette: one warm style for sky, sea, fields and town.
export const COLORS = {
  skyTop: '#2e5f8f',
  skyMid: '#7fb0d8',
  skyHorizon: '#ffd9a0',
  sun: '#fff3c4',
  sea: '#2a6f8e',
  seaDeep: '#1d5470',
  grass: '#5d8a46',
  fieldGreen: '#6da055',
  fieldGold: '#c2a95c',
  fieldBrown: '#8a6b42',
  fieldPale: '#a8bf6a',
  river: '#4d8fb5',
  road: '#4a4640',
  runway: '#5c6066',
  runwayMark: '#f2f2e8',
  townRoof: '#b5654a',
  townWall: '#e8dcc8',
  mountainFar: '#7d8aa5',
  mountainNear: '#5a6a86',
  cloud: '#ffffff',
  ringNext: '#ffc93c',
  ringLater: '#e8f4ff',
  ringPassed: '#7dff8a',
  hudText: '#eaf6ff',
  hudAmber: '#ffb347',
  panel: '#1c2129',
  panelEdge: '#39414d',
  gaugeFace: '#10151c',
  needle: '#ff5a4e',
};
