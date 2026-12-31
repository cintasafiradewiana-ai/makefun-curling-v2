// Championship match engine for Button Kings: eight ends, eight stones per
// team per end, hammer to the team that did not score, an extra end if the
// match is tied. The engine owns the rules the broadcast shows on screen —
// hog line, free-guard zone, back line, closest-stone scoring — and stays
// free of rendering so full matches can be playtested headlessly in Node.

import {
  SHEET,
  ICE_MOODS,
  makeStone,
  cloneStones,
  simulateShot,
  stepPhysics,
  stoneSpeed,
  distanceToButton,
  isInHouse,
  isGuard,
} from './shot-physics-and-collisions.js';

export const TEAMS = ['red', 'yellow'];
export const STONES_PER_TEAM = 8;
export const REGULATION_ENDS = 8;
export const FREE_GUARD_STONES = 5; // first five stones: guards are protected

export function otherTeam(team) {
  return team === 'red' ? 'yellow' : 'red';
}

// Deterministic PRNG so a seeded match replays identically in tests while
// the browser game seeds from the clock for a fresh sheet every visit.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class ChampionshipMatch {
  constructor(seed = 20261231) {
    this.rng = mulberry32(seed);
    this.endNumber = 1;
    this.hammer = 'yellow'; // visitors throw last in the first end
    this.scoresByEnd = []; // {red, yellow} per finished end
    this.totals = { red: 0, yellow: 0 };
    this.stats = {
      red: freshStats(),
      yellow: freshStats(),
    };
    this.matchOver = false;
    this.winner = null;
    this.lastEndSummary = null;
    this.startEnd();
  }

  startEnd() {
    this.stones = [];
    this.thrownThisEnd = 0;
    this.thrownByTeam = { red: 0, yellow: 0 };
    // Ice mood is drawn per end; later ends trend heavier as frost builds.
    const moodIndex = Math.floor(this.rng() * ICE_MOODS.length);
    this.ice = ICE_MOODS[moodIndex];
    this.endFinished = false;
  }

  get extraEnd() {
    return this.endNumber > REGULATION_ENDS;
  }

  get teamToThrow() {
    if (this.matchOver || this.endFinished) return null;
    // The hammer team throws last, so the other team leads the end off.
    const lead = otherTeam(this.hammer);
    return this.thrownThisEnd % 2 === 0 ? lead : this.hammer;
  }

  stonesLeft(team) {
    return STONES_PER_TEAM - this.thrownByTeam[team];
  }

  countingStone() {
    let best = null;
    for (const stone of this.stones) {
      if (!isInHouse(stone)) continue;
      if (!best || distanceToButton(stone) < distanceToButton(best)) best = stone;
    }
    return best;
  }

  // Score the house as it stands right now: only the team owning the
  // closest stone counts, one point per stone closer than the opponent's
  // best. Returns {team, points} or null for a blank house.
  scoreHouseNow(stones = this.stones) {
    const inHouse = stones
      .filter(isInHouse)
      .sort((a, b) => distanceToButton(a) - distanceToButton(b));
    if (inHouse.length === 0) return null;
    const team = inHouse[0].team;
    let points = 0;
    for (const stone of inHouse) {
      if (stone.team !== team) break;
      points++;
    }
    return { team, points };
  }

  // Begin a live shot the renderer can animate frame by frame. The returned
  // shot object is stepped with stepLiveShot and closed with finishLiveShot,
  // which applies the rules. Headless play uses deliverShot below instead.
  beginLiveShot(team, shot) {
    const snapshot = cloneStones(this.stones);
    const thrown = makeStone(team, SHEET.releaseX, shot.releaseY ?? 0);
    thrown.vx = Math.cos(shot.angle) * shot.speed;
    thrown.vy = Math.sin(shot.angle) * shot.speed;
    thrown.spin = shot.spin;
    thrown.moving = true;
    thrown.delivered = true;
    this.stones.push(thrown);
    return {
      team,
      shot,
      thrown,
      snapshot,
      throwIndex: this.thrownThisEnd,
      events: [],
      trail: [{ x: thrown.x, y: thrown.y, sweeping: false }],
      sweptDistance: 0,
      time: 0,
    };
  }

  stepLiveShot(live, dt, sweeping) {
    const beforeX = live.thrown.x;
    const beforeY = live.thrown.y;
    const events = stepPhysics(this.stones, dt, this.ice, sweeping, live.thrown.id);
    live.events.push(...events);
    live.time += dt;
    if (sweeping && live.thrown.moving) {
      live.sweptDistance += Math.hypot(live.thrown.x - beforeX, live.thrown.y - beforeY);
    }
    const last = live.trail[live.trail.length - 1];
    if (Math.hypot(live.thrown.x - last.x, live.thrown.y - last.y) > 0.09) {
      live.trail.push({ x: live.thrown.x, y: live.thrown.y, sweeping });
    }
    return events;
  }

  liveShotSettled(live) {
    return !this.stones.some((s) => s.inPlay && s.moving);
  }

  finishLiveShot(live) {
    const result = this.applyShotRules(live.team, live.thrown, live.snapshot, live);
    this.recordShotStats(live, result);
    this.thrownThisEnd++;
    this.thrownByTeam[live.team]++;
    if (this.thrownThisEnd >= STONES_PER_TEAM * 2) this.finishEnd();
    return result;
  }

  // Headless delivery: simulate the whole shot, then apply the same rules.
  deliverShot(team, shot, options = {}) {
    const snapshot = cloneStones(this.stones);
    const sim = simulateShot(this.stones, { ...shot, team }, this.ice, options);
    this.stones = sim.stones;
    const live = {
      team,
      shot,
      thrown: sim.thrown,
      snapshot,
      throwIndex: this.thrownThisEnd,
      events: sim.events,
      trail: sim.trail,
      sweptDistance: sim.sweptDistance,
      time: sim.duration,
    };
    return this.finishLiveShot(live);
  }

  // The rule book, applied once every stone has come to rest.
  applyShotRules(team, thrown, snapshot, live) {
    const notes = [];
    const opponent = otherTeam(team);

    // Free-guard zone: during the first five stones of an end, an opponent
    // guard knocked out of play is restored and the thrown stone is removed.
    if (live.throwIndex < FREE_GUARD_STONES) {
      const protectedGuards = snapshot.filter((s) => s.team === opponent && isGuard(s));
      const violated = protectedGuards.some((guard) => {
        const now = this.stones.find((s) => s.id === guard.id);
        return !now || !now.inPlay;
      });
      if (violated) {
        this.stones = snapshot;
        notes.push('free-guard-restore');
        return { notes, removedThrown: true, counting: this.scoreHouseNow() };
      }
    }

    // Hog line: a stone that never crosses and touches nothing is removed.
    const touchedAnother = live.events.some(
      (e) => e.type === 'collision' && (e.hitId === thrown.id || e.otherId === thrown.id),
    );
    const thrownNow = this.stones.find((s) => s.id === thrown.id);
    if (
      thrownNow &&
      thrownNow.inPlay &&
      !touchedAnother &&
      thrownNow.x - SHEET.stoneRadius <= SHEET.hogLineX
    ) {
      thrownNow.inPlay = false;
      notes.push('hog-line-removal');
    }

    const knockedOut = live.events.filter(
      (e) => e.type === 'out-of-play' && e.team === opponent,
    ).length;
    if (knockedOut > 0) notes.push(`knocked-out-${knockedOut}`);
    if (thrownNow && isInHouse(thrownNow) && this.countingStone()?.id === thrown.id) {
      notes.push('shot-stone');
    }
    return { notes, removedThrown: false, counting: this.scoreHouseNow(), knockedOut };
  }

  recordShotStats(live, result) {
    const stats = this.stats[live.team];
    stats.shots++;
    stats.sweptMetres += live.sweptDistance;
    if (result.knockedOut) stats.takeouts += result.knockedOut;
    const thrownNow = this.stones.find((s) => s.id === live.thrown.id);
    if (thrownNow && thrownNow.inPlay && isInHouse(thrownNow)) {
      stats.drawsInHouse++;
      stats.bestDrawDistance = Math.min(stats.bestDrawDistance, distanceToButton(thrownNow));
    }
    if (result.notes.includes('shot-stone')) stats.shotStones++;
  }

  finishEnd() {
    const score = this.scoreHouseNow();
    const endScore = { red: 0, yellow: 0 };
    if (score) {
      endScore[score.team] = score.points;
      this.totals[score.team] += score.points;
      // Hammer passes to the team that did not score; a blank end keeps it.
      this.hammer = otherTeam(score.team);
    }
    this.scoresByEnd.push(endScore);
    this.lastEndSummary = {
      endNumber: this.endNumber,
      score,
      endScore,
      totals: { ...this.totals },
      hammerNext: this.hammer,
    };
    this.endFinished = true;

    const regulationDone = this.endNumber >= REGULATION_ENDS;
    if (regulationDone && this.totals.red !== this.totals.yellow) {
      this.matchOver = true;
      this.winner = this.totals.red > this.totals.yellow ? 'red' : 'yellow';
    }
    return this.lastEndSummary;
  }

  // Move to the next end (or the extra end when tied). Returns false when
  // the match is over and there is no next end to start.
  advanceToNextEnd() {
    if (this.matchOver) return false;
    this.endNumber++;
    this.startEnd();
    return true;
  }
}

function freshStats() {
  return {
    shots: 0,
    takeouts: 0,
    drawsInHouse: 0,
    shotStones: 0,
    sweptMetres: 0,
    bestDrawDistance: Infinity,
  };
}

export { SHEET, stoneSpeed, distanceToButton, isInHouse, isGuard };
