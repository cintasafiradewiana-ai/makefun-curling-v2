// The AI skip reads the house like a broadcast analyst: it names the shot
// the situation calls for — draw, guard, freeze, raise, take-out or peel —
// then trials candidate deliveries through the real physics and keeps the
// one whose resting house scores best. Difficulty changes how many
// candidates it trials and how much delivery noise it carries, never the
// rules it plays by.

import {
  SHEET,
  simulateShot,
  speedForDistance,
  distanceToButton,
  isInHouse,
  isGuard,
} from './shot-physics-and-collisions.js';
import { otherTeam, FREE_GUARD_STONES } from './championship-match-engine.js';

export const SHOT_TYPES = {
  guard: { label: 'Guard', blurb: 'park it in front of the house' },
  draw: { label: 'Draw', blurb: 'slide it onto the button' },
  freeze: { label: 'Freeze', blurb: 'nestle against their stone' },
  raise: { label: 'Raise', blurb: 'tap your guard into the house' },
  takeout: { label: 'Take-out', blurb: 'blast their counting stone out' },
  peel: { label: 'Peel', blurb: 'clear the guard and roll away' },
};

// How good is this resting house for `team`? Counting points dominate, then
// shot stone, stones in the house, guards in front, and how exposed the
// opponent's best stone is. The planner maximises this number.
export function evaluateHouse(stones, team) {
  const opponent = otherTeam(team);
  const inHouse = stones
    .filter(isInHouse)
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
  let value = 0;
  if (inHouse.length > 0) {
    const countingTeam = inHouse[0].team;
    let points = 0;
    for (const stone of inHouse) {
      if (stone.team !== countingTeam) break;
      points++;
    }
    value += (countingTeam === team ? 1 : -1) * (6 + points * 3.2);
    // A stone buried on the button is worth more than one on the edge.
    value += (countingTeam === team ? 1 : -1) * Math.max(0, 1.4 - distanceToButton(inHouse[0])) * 1.6;
  }
  for (const stone of stones) {
    if (!stone.inPlay) continue;
    const sign = stone.team === team ? 1 : -1;
    if (isInHouse(stone)) value += sign * (1.15 - distanceToButton(stone) * 0.35);
    else if (isGuard(stone)) {
      // Centre guards protect more than corner guards.
      value += sign * (Math.abs(stone.y) < 0.55 ? 0.85 : 0.45);
    } else if (stone.x > SHEET.hogLineX && stone.x < SHEET.backLineX) {
      value += sign * 0.12; // alive near the house still matters
    }
    void opponent;
  }
  return value;
}

function aimAngle(targetX, targetY, spin, expectedCurl) {
  // Aim off the target by the curl the stone will pick up on the way.
  const aimY = targetY - spin * expectedCurl;
  return Math.atan2(aimY, targetX - SHEET.releaseX);
}

function sweepPolicyFor(targetX, ice) {
  // Sweepers work when the stone projects short of its target and ease off
  // once it is clearly carrying enough weight.
  return (time, stone) => {
    if (stone.x < SHEET.hogLineX + 0.6) return false;
    const speed = Math.hypot(stone.vx, stone.vy);
    const projectedStop = stone.x + (speed * speed) / (2 * ice.friction);
    return projectedStop < targetX + 0.12;
  };
}

function candidateShots(match, team) {
  const ice = match.ice;
  const opponent = otherTeam(team);
  const candidates = [];
  const add = (type, targetX, targetY, speed, spin, curlGuess) => {
    candidates.push({
      type,
      targetX,
      targetY,
      angle: aimAngle(targetX, targetY, spin, curlGuess),
      speed,
      spin,
    });
  };
  const drawSpeed = (x) => speedForDistance(x - SHEET.releaseX, ice);
  const counting = match.countingStone();
  const ownGuards = match.stones.filter((s) => s.team === team && isGuard(s));
  const opponentGuards = match.stones.filter((s) => s.team === opponent && isGuard(s));
  const freeGuardActive = match.thrownThisEnd < FREE_GUARD_STONES;

  // Draws: button, both sides of the four-foot, and a back-house option.
  for (const [tx, ty] of [[0, 0], [-0.45, 0.55], [-0.45, -0.55], [0.75, 0]]) {
    add('draw', tx, ty, drawSpeed(tx) * 1.005, ty >= 0 ? -1 : 1, 0.7);
    add('draw', tx, ty, drawSpeed(tx) * 1.005, ty >= 0 ? 1 : -1, 0.7);
  }
  // Guards: centre and both corners.
  for (const [tx, ty] of [[-3.1, 0], [-2.6, 0.85], [-2.6, -0.85], [-3.8, 0.3]]) {
    add('guard', tx, ty, drawSpeed(tx), ty >= 0 ? -1 : 1, 0.45);
  }
  // Take-outs on the counting stone and any opponent stone in the house.
  const targets = match.stones.filter((s) => s.team === opponent && isInHouse(s));
  if (counting && counting.team === opponent && !targets.includes(counting)) targets.push(counting);
  for (const target of targets.slice(0, 3)) {
    const hitSpeed = speedForDistance(target.x - SHEET.releaseX, ice) * 1.62;
    add('takeout', target.x, target.y, hitSpeed, target.y >= 0 ? -1 : 1, 0.22);
    add('takeout', target.x, target.y, hitSpeed * 1.12, target.y >= 0 ? 1 : -1, 0.22);
    // Freeze: arrive dying against the front of their stone.
    add('freeze', target.x - 0.3, target.y, drawSpeed(target.x - 0.3) * 1.01, target.y >= 0 ? -1 : 1, 0.65);
  }
  // Raises: tap an own guard forward into the house.
  for (const guard of ownGuards.slice(0, 2)) {
    add('raise', guard.x, guard.y, drawSpeed(guard.x) * 1.14, guard.y >= 0 ? -1 : 1, 0.4);
  }
  // Peels clear an opponent guard once the free-guard zone has expired.
  if (!freeGuardActive) {
    for (const guard of opponentGuards.slice(0, 2)) {
      add('peel', guard.x, guard.y, speedForDistance(guard.x - SHEET.releaseX, ice) * 1.85, guard.y >= 0 ? -1 : 1, 0.18);
    }
  }
  return candidates;
}

// Plan one shot for `team`. difficulty 1..3 widens the search and tightens
// delivery noise. rng is injected so headless matches stay deterministic.
export function planShot(match, team, difficulty = 2, rng = Math.random) {
  const ice = match.ice;
  const angleOffsets = difficulty >= 3 ? [-0.016, -0.008, 0, 0.008, 0.016] : [-0.011, 0, 0.011];
  const speedFactors = difficulty >= 3 ? [0.985, 1, 1.015] : difficulty === 2 ? [0.99, 1.01] : [1];
  let best = null;

  for (const candidate of candidateShots(match, team)) {
    for (const angleOffset of angleOffsets) {
      for (const speedFactor of speedFactors) {
        const shot = {
          team,
          angle: candidate.angle + angleOffset,
          speed: candidate.speed * speedFactor,
          spin: candidate.spin,
        };
        const sim = simulateShot(match.stones, shot, ice, {
          sweepPolicy: sweepPolicyFor(candidate.targetX, ice), dt: 1 / 60,
        });
        let value = evaluateHouse(sim.stones, team);
        // Prefer the named shot when values tie, and punish a thrown stone
        // that dies before the hog line or sails through the house.
        if (!sim.thrown.inPlay) value -= 0.6;
        if (sim.thrown.inPlay && sim.thrown.x <= SHEET.hogLineX) value -= 2.5;
        if (!best || value > best.value) {
          best = { ...shot, type: candidate.type, targetX: candidate.targetX, targetY: candidate.targetY, value };
        }
      }
    }
  }

  // Delivery noise: even a championship skip misses by a whisper.
  const noise = [0, 0.006, 0.0035, 0.0018][difficulty] ?? 0.0035;
  best.angle += (rng() * 2 - 1) * noise;
  best.speed *= 1 + (rng() * 2 - 1) * noise * 1.4;
  best.sweepPolicy = sweepPolicyFor(best.targetX, ice);
  best.call = SHOT_TYPES[best.type];
  return best;
}
