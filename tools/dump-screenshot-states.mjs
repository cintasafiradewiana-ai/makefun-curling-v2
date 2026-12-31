// Build the four screenshot scenes from real engine state: stone layouts are
// set up as match positions, then the headline shot of each scene is
// simulated through the actual physics (draw with sweeping, predicted draw
// path, take-out impact) so trails and resting places are honest.
// Usage: node tools/dump-screenshot-states.mjs /tmp/screenshot-states.json
// The JSON is generated output: render from it, never commit it.
import { writeFileSync } from 'node:fs';
import {
  SHEET,
  BASE_ICE,
  makeStone,
  simulateShot,
  speedForDistance,
} from '../game/src/shot-physics-and-collisions.js';

const outPath = process.argv[2] ?? '/tmp/screenshot-states.json';

function stone(team, x, y, angle = 0.4) {
  const s = makeStone(team, x, y);
  s.angle = angle;
  return s;
}
function plain(s) {
  return { team: s.team, x: s.x, y: s.y, angle: s.angle ?? 0 };
}

// Search a delivery angle whose resting stone finishes nearest the target,
// the same compensation a skip makes for curl.
function searchAngle(stones, speed, spin, target, sweepPolicy) {
  let best = null;
  for (let a = -0.14; a <= 0.14; a += 0.002) {
    const sim = simulateShot(stones, { team: 'red', angle: a, speed, spin }, BASE_ICE, { sweepPolicy });
    const d = Math.hypot(sim.thrown.x - target.x, sim.thrown.y - target.y);
    if (!best || d < best.d) best = { angle: a, d };
  }
  return best.angle;
}

// --- Scene 1 (cover): end 7, red draw sweeping into a crowded house -------
const coverStones = [
  stone('yellow', 0.18, 0.22, 0.9), // shot stone near the button
  stone('red', -0.42, -0.38, 2.1),
  stone('yellow', 0.62, -0.55, 1.4),
  stone('red', -1.15, 0.95, 0.2), // front of the house
  stone('yellow', 1.05, 0.78, 2.8), // back of the house
  stone('red', -2.9, 0.25, 1.1), // centre guard
  stone('yellow', -3.6, -0.72, 0.5), // corner guard
];
const coverSweep = (t, s) => s.x > -8.6;
const coverSpeed = speedForDistance(11, BASE_ICE) * 0.995;
const coverAngle = searchAngle(coverStones, coverSpeed, 1, { x: -0.05, y: 0.05 }, coverSweep);
let coverFrame = null;
const coverSim = simulateShot(
  coverStones,
  { team: 'red', angle: coverAngle, speed: coverSpeed, spin: 1 },
  BASE_ICE,
  {
    recordTrail: true,
    sweepPolicy: coverSweep,
    onFrame: (t, stones) => {
      const thrown = stones[stones.length - 1];
      if (!coverFrame && thrown.x >= -1.95) {
        coverFrame = { x: thrown.x, y: thrown.y, angle: thrown.angle };
      }
    },
  },
);
const coverTrail = coverSim.trail.filter((p) => p.x <= coverFrame.x + 0.01);

// --- Scene 2: aiming a draw, predicted path and ghost stone ---------------
const aimStones = [
  stone('yellow', 0.1, -0.15, 1.2),
  stone('red', -0.7, 0.62, 2.4),
  stone('red', -3.0, -0.2, 0.7),
  stone('yellow', -2.5, 0.85, 1.9),
];
const aimSpeed = speedForDistance(11, BASE_ICE) * 1.005;
const aimAngle = searchAngle(aimStones, aimSpeed, -1, { x: -0.18, y: 0.4 }, () => false);
const aimSim = simulateShot(
  aimStones,
  { team: 'red', angle: aimAngle, speed: aimSpeed, spin: -1 },
  BASE_ICE,
  { recordTrail: true },
);

// --- Scene 3: take-out impact ---------------------------------------------
const takeoutStones = [
  stone('yellow', 0.05, 0.1, 0.8), // counting stone about to be blasted
  stone('yellow', 0.58, 0.62, 2.2),
  stone('red', -1.0, 0.88, 1.5),
  stone('red', -2.8, -0.88, 0.3),
];
const takeoutSpeed = speedForDistance(11, BASE_ICE) * 1.62;
const takeoutAngle = searchAngle(takeoutStones, takeoutSpeed, 1, { x: 0.05, y: 0.1 }, () => false);
let impactFrame = null;
const takeoutSim = simulateShot(
  takeoutStones,
  { team: 'red', angle: takeoutAngle, speed: takeoutSpeed, spin: 1 },
  BASE_ICE,
  {
    recordTrail: true,
    onFrame: (t, stones, sweeping) => {
      void sweeping;
      const thrown = stones[stones.length - 1];
      const hit = stones[0];
      if (!impactFrame && Math.hypot(hit.x - 0.05, hit.y - 0.1) > 0.55) {
        impactFrame = {
          stones: stones.filter((s) => s.inPlay).map(plain),
          impact: { x: (thrown.x + hit.x) / 2, y: (thrown.y + hit.y) / 2 },
        };
      }
    },
  },
);
void takeoutSim;

// --- Scene 4: championship result -----------------------------------------
const resultStones = [
  stone('red', 0.12, -0.1, 0.6),
  stone('red', -0.38, 0.42, 1.8),
  stone('yellow', 0.72, 0.5, 2.6),
  stone('yellow', -2.7, -0.5, 1.0),
  stone('red', -3.4, 0.65, 0.1),
];

const scenes = [
  {
    file: '1-cover.jpg',
    endNumber: 7,
    totals: { red: 4, yellow: 5 },
    scoresByEnd: [
      { red: 0, yellow: 2 }, { red: 2, yellow: 0 }, { red: 0, yellow: 1 },
      { red: 1, yellow: 0 }, { red: 0, yellow: 2 }, { red: 1, yellow: 0 },
    ],
    hammer: 'red',
    stonesLeft: { red: 2, yellow: 2 },
    counting: { team: 'yellow', points: 1 },
    stones: [...coverStones.map(plain), { team: 'red', ...coverFrame }],
    trail: coverTrail,
    sweepers: true,
    skipTeam: 'red',
    ticker: 'Draw coming in — the sweepers are carrying it to the button!',
    shotCall: { headline: 'SWEEP! HARD!', detail: 'brushes down, holding the line', weight01: 0.42, spinLabel: 'in-turn' },
    crowd: 82,
    ice: { name: 'Keen', note: 'fast, honest curl' },
    stats: { takeouts: 3, shotStones: 2 },
  },
  {
    file: '2-aiming-draw.jpg',
    endNumber: 3,
    totals: { red: 2, yellow: 2 },
    scoresByEnd: [{ red: 0, yellow: 2 }, { red: 2, yellow: 0 }],
    hammer: 'yellow',
    stonesLeft: { red: 5, yellow: 6 },
    counting: { team: 'yellow', points: 1 },
    stones: aimStones.map(plain),
    predictedPath: aimSim.trail,
    deliverer: true,
    skipTeam: 'red',
    ticker: 'Red needs the draw to flip the house — broom is on the button.',
    shotCall: { headline: 'DRAW — YOUR CALL', detail: 'slide it onto the button', weight01: 0.55, spinLabel: 'out-turn (A/D)' },
    crowd: 54,
    ice: { name: 'Polished', note: 'worn middle path' },
    stats: { takeouts: 1, shotStones: 1 },
  },
  {
    file: '3-takeout.jpg',
    endNumber: 5,
    totals: { red: 3, yellow: 4 },
    scoresByEnd: [
      { red: 2, yellow: 0 }, { red: 0, yellow: 2 },
      { red: 1, yellow: 0 }, { red: 0, yellow: 2 },
    ],
    hammer: 'red',
    stonesLeft: { red: 3, yellow: 3 },
    counting: { team: 'red', points: 1 },
    stones: impactFrame.stones,
    impact: impactFrame.impact,
    callout: 'TAKE-OUT!',
    skipTeam: 'red',
    ticker: 'Granite on granite — the counting stone is gone!',
    shotCall: { headline: 'TAKE-OUT AWAY', detail: 'blast their counting stone out', weight01: 0.88, spinLabel: 'in-turn' },
    crowd: 91,
    ice: { name: 'Slick', note: 'greasy fast sheet' },
    stats: { takeouts: 4, shotStones: 2 },
  },
  {
    file: '4-championship-result.jpg',
    endNumber: 8,
    totals: { red: 7, yellow: 6 },
    scoresByEnd: [
      { red: 2, yellow: 0 }, { red: 0, yellow: 2 }, { red: 1, yellow: 0 },
      { red: 0, yellow: 1 }, { red: 2, yellow: 0 }, { red: 0, yellow: 2 },
      { red: 0, yellow: 1 }, { red: 2, yellow: 0 },
    ],
    hammer: 'yellow',
    stonesLeft: { red: 0, yellow: 0 },
    counting: { team: 'red', points: 2 },
    stones: resultStones.map(plain),
    skipTeam: 'red',
    ticker: 'Red takes the championship by a single point!',
    shotCall: { headline: 'MATCH WON', detail: 'press R for a rematch', weight01: 1, spinLabel: 'in-turn' },
    crowd: 100,
    ice: { name: 'Keen', note: 'fast, honest curl' },
    stats: { takeouts: 6, shotStones: 4 },
    overlay: {
      title: 'BUTTON KINGS CHAMPION!',
      lines: [
        'Final score  RED 7 – 6 YELLOW',
        'Your take-outs: 6 · shot stones: 4',
        'The button was yours all night, skip.',
      ],
      footer: 'Press R for a rematch',
    },
  },
];

writeFileSync(outPath, JSON.stringify({ scenes }, null, 2));
console.log(`wrote ${scenes.length} scenes to ${outPath}`);
console.log(`cover stone at ${coverFrame.x.toFixed(2)}, ${coverFrame.y.toFixed(2)}; trail points ${coverTrail.length}`);
void SHEET;
