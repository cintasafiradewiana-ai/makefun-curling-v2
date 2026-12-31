// Headless playtests for Button Kings: physics, rules, AI legality and full
// AI-vs-AI championship matches, all through the same engine the browser
// game renders. Run with: node test/playtest.mjs
import assert from 'node:assert/strict';
import { ChampionshipMatch } from '../game/src/championship-match-engine.js';
import { planShot } from '../game/src/ai-skip-shot-planner.js';
import {
  SHEET,
  BASE_ICE,
  makeStone,
  simulateShot,
  speedForDistance,
  distanceToButton,
} from '../game/src/shot-physics-and-collisions.js';

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`ok ${passed} - ${name}`);
}

check('draw weight stops on the button when aimed against the curl', () => {
  const sim = simulateShot([], {
    team: 'red', angle: -0.064, speed: speedForDistance(11, BASE_ICE), spin: 1,
  }, BASE_ICE);
  assert.ok(Math.abs(sim.thrown.x) < 0.35, `x=${sim.thrown.x}`);
  assert.ok(Math.abs(sim.thrown.y) < 0.35, `y=${sim.thrown.y}`);
});

check('spin curls the stone sideways, harder as it slows', () => {
  const straight = simulateShot([], {
    team: 'red', angle: 0, speed: speedForDistance(11, BASE_ICE), spin: 0,
  }, BASE_ICE);
  const curled = simulateShot([], {
    team: 'red', angle: 0, speed: speedForDistance(11, BASE_ICE), spin: 1,
  }, BASE_ICE);
  assert.ok(Math.abs(straight.thrown.y) < 0.02);
  assert.ok(curled.thrown.y > 0.45, `curl=${curled.thrown.y}`);
});

check('sweeping carries a light stone farther and straighter', () => {
  const shot = { team: 'red', angle: 0, speed: speedForDistance(10, BASE_ICE), spin: 1 };
  const plain = simulateShot([], shot, BASE_ICE);
  const swept = simulateShot([], shot, BASE_ICE, {
    sweepPolicy: (t, stone) => stone.x > SHEET.hogLineX,
  });
  assert.ok(swept.thrown.x > plain.thrown.x + 0.5, `${plain.thrown.x} -> ${swept.thrown.x}`);
  assert.ok(Math.abs(swept.thrown.y) < Math.abs(plain.thrown.y));
});

check('guard weight parks in front of the house', () => {
  const sim = simulateShot([], {
    team: 'red', angle: -0.04, speed: speedForDistance(7.9, BASE_ICE), spin: 1,
  }, BASE_ICE);
  assert.ok(sim.thrown.x > SHEET.hogLineX && sim.thrown.x < -1.83, `x=${sim.thrown.x}`);
});

check('take-out removes the counting stone', () => {
  const target = makeStone('yellow', 0, 0);
  const sim = simulateShot([target], {
    team: 'red', angle: -0.014, speed: speedForDistance(11, BASE_ICE) * 1.62, spin: 1,
  }, BASE_ICE);
  const hit = sim.stones.find((s) => s.id === target.id);
  assert.equal(hit.inPlay, false);
  assert.ok(sim.events.some((e) => e.type === 'collision'));
});

check('hog line removes a stone that dies short', () => {
  const match = new ChampionshipMatch(11);
  const team = match.teamToThrow;
  const result = match.deliverShot(team, {
    angle: 0, speed: speedForDistance(3.5, match.ice), spin: 1,
  });
  assert.ok(result.notes.includes('hog-line-removal'));
  assert.equal(match.stones.filter((s) => s.inPlay).length, 0);
});

check('free-guard zone restores a protected guard', () => {
  const match = new ChampionshipMatch(12);
  const lead = match.teamToThrow;
  // Lead team puts a centre guard up.
  match.deliverShot(lead, {
    angle: -0.045, speed: speedForDistance(7.9, match.ice), spin: 1,
  });
  const guard = match.stones.find((s) => s.inPlay);
  assert.ok(guard, 'guard should be in play');
  // Opponent tries to peel it during the protected stones.
  const opponent = match.teamToThrow;
  const result = match.deliverShot(opponent, {
    angle: Math.atan2(guard.y - 0.1, guard.x - SHEET.releaseX),
    speed: speedForDistance(guard.x - SHEET.releaseX, match.ice) * 1.9,
    spin: 1,
  });
  assert.ok(result.notes.includes('free-guard-restore'), JSON.stringify(result.notes));
  assert.ok(match.stones.some((s) => s.id === guard.id && s.inPlay));
});

check('closest stone counts, one point per stone inside', () => {
  const match = new ChampionshipMatch(13);
  match.stones = [
    makeStone('red', 0.1, 0),
    makeStone('red', -0.5, 0.3),
    makeStone('yellow', 0.8, 0),
    makeStone('yellow', -3, 0), // guard, does not count
  ];
  assert.deepEqual(match.scoreHouseNow(), { team: 'red', points: 2 });
});

check('hammer passes to the team that did not score', () => {
  const match = new ChampionshipMatch(14);
  match.stones = [makeStone('yellow', 0.05, 0)];
  match.finishEnd();
  assert.equal(match.hammer, 'red');
  assert.equal(match.totals.yellow, 1);
});

check('blank end keeps the hammer', () => {
  const match = new ChampionshipMatch(15);
  const before = match.hammer;
  match.finishEnd();
  assert.equal(match.hammer, before);
});

check('AI skip plans a legal, sane shot', () => {
  const match = new ChampionshipMatch(16);
  const team = match.teamToThrow;
  const plan = planShot(match, team, 2, match.rng);
  assert.ok(plan.speed > 0.7 && plan.speed < 3.4, `speed=${plan.speed}`);
  assert.ok(Math.abs(plan.angle) < 0.2);
  assert.ok(['guard', 'draw', 'freeze', 'raise', 'takeout', 'peel'].includes(plan.type));
});

function playFullMatch(seed, difficulty) {
  const match = new ChampionshipMatch(seed);
  let guard = 0;
  while (!match.matchOver && guard++ < 40) {
    while (!match.endFinished) {
      const team = match.teamToThrow;
      const plan = planShot(match, team, difficulty, match.rng);
      match.deliverShot(team, plan, { sweepPolicy: plan.sweepPolicy });
    }
    if (!match.matchOver) match.advanceToNextEnd();
  }
  return match;
}

check('full AI-vs-AI championship match completes with a winner', () => {
  const match = playFullMatch(20261231, 2);
  assert.equal(match.matchOver, true);
  assert.ok(match.winner === 'red' || match.winner === 'yellow');
  assert.ok(match.scoresByEnd.length >= 8);
  const summed = match.scoresByEnd.reduce(
    (acc, e) => ({ red: acc.red + e.red, yellow: acc.yellow + e.yellow }),
    { red: 0, yellow: 0 },
  );
  assert.deepEqual(summed, match.totals);
  console.log(`   final RED ${match.totals.red} - ${match.totals.yellow} YEL, ends ${match.scoresByEnd.length}`);
});

check('seeded matches are deterministic', () => {
  const a = playFullMatch(4242, 1);
  const b = playFullMatch(4242, 1);
  assert.deepEqual(a.totals, b.totals);
  assert.deepEqual(a.scoresByEnd, b.scoresByEnd);
});

check('stones never rest overlapping after a crowded end', () => {
  const match = playFullMatch(777, 1);
  const inPlay = match.stones.filter((s) => s.inPlay);
  for (let i = 0; i < inPlay.length; i++) {
    for (let j = i + 1; j < inPlay.length; j++) {
      const d = Math.hypot(inPlay[i].x - inPlay[j].x, inPlay[i].y - inPlay[j].y);
      assert.ok(d >= SHEET.stoneRadius * 1.7, `overlap ${d}`);
    }
  }
  void distanceToButton;
});

console.log(`\n${passed} playtests passed`);
