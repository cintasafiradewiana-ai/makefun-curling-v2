// Button Kings game controller: you skip the red team against the AI skip
// across eight championship ends. Aim with the mouse, set weight and turn,
// deliver, then sweep your stone home. The AI plans its shots through the
// same physics, so every end is a genuine tactical argument on ice.

import { ChampionshipMatch, otherTeam } from './championship-match-engine.js';
import { planShot, SHOT_TYPES } from './ai-skip-shot-planner.js';
import {
  SHEET,
  simulateShot,
  speedForDistance,
  stoneSpeed,
} from './shot-physics-and-collisions.js';
import { drawArena, worldToPx, VIEW } from './broadcast-arena-renderer.js';
import { CommentaryDesk } from './commentary-and-crowd.js';
import { ArenaAudio } from './generated-audio.js';

const PLAYER = 'red';
const AI = 'yellow';
const SHOT_PRESETS = [
  { type: 'guard', key: '1', targetX: -3.1, speedFactor: 1.0 },
  { type: 'draw', key: '2', targetX: 0, speedFactor: 1.005 },
  { type: 'freeze', key: '3', targetX: -0.3, speedFactor: 1.01 },
  { type: 'takeout', key: '4', targetX: 0, speedFactor: 1.62 },
  { type: 'peel', key: '5', targetX: -3.1, speedFactor: 1.85 },
];

class ButtonKingsGame {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.audio = new ArenaAudio();
    this.difficulty = 2;
    this.frame = 0;
    this.paused = false;
    this.showHelp = false;
    this.resetMatch();
    this.bindInput();
    requestAnimationFrame((t) => this.loop(t));
  }

  resetMatch() {
    this.match = new ChampionshipMatch((Date.now() % 2147483647) || 20261231);
    this.commentary = new CommentaryDesk();
    this.commentary.say('ice', { ice: this.match.ice.name, note: this.match.ice.note });
    this.phase = 'aiming'; // aiming | sliding | ai-thinking | end-summary | match-over
    this.live = null;
    this.lastTrail = null;
    this.callout = null;
    this.overlay = null;
    this.aim = { type: 'draw', targetX: 0, targetY: 0, weightTrim: 0, spin: 1 };
    this.sweepHeld = false;
    this.aiTimer = 0;
    this.summaryTimer = 0;
    this.updatePrediction();
  }

  get shotCall() {
    if (this.phase === 'sliding' && this.live) {
      const sweeping = this.currentSweeping();
      return {
        headline: sweeping ? 'SWEEP! HARD!' : `${SHOT_TYPES[this.live.shotType].label} away…`,
        detail: sweeping ? 'brushes down — carrying it farther' : 'reading the curl…',
        weight01: Math.min(1, stoneSpeed(this.live.thrown) / 2.6),
        spinLabel: this.live.thrown.spin >= 0 ? 'in-turn' : 'out-turn',
      };
    }
    if (this.phase === 'ai-thinking') {
      return {
        headline: 'Yellow skip is reading…',
        detail: 'the AI trials shots through the real physics',
        weight01: 0.5,
        spinLabel: 'turn ?',
      };
    }
    const preset = SHOT_PRESETS.find((p) => p.type === this.aim.type);
    return {
      headline: `${SHOT_TYPES[this.aim.type].label.toUpperCase()} — your call`,
      detail: `${SHOT_TYPES[this.aim.type].blurb} · keys 1-5 change the call`,
      weight01: Math.min(1, this.aimSpeed() / 2.6),
      spinLabel: this.aim.spin >= 0 ? 'in-turn (A/D)' : 'out-turn (A/D)',
      preset,
    };
  }

  aimSpeed() {
    const preset = SHOT_PRESETS.find((p) => p.type === this.aim.type);
    const base = speedForDistance(preset.targetX - SHEET.releaseX, this.match.ice);
    return base * preset.speedFactor * (1 + this.aim.weightTrim);
  }

  aimAngle() {
    // The mouse target is where the skip holds the broom; the stone curls
    // off that line, which the dotted prediction makes honest.
    return Math.atan2(this.aim.targetY, this.aim.targetX - SHEET.releaseX);
  }

  updatePrediction() {
    if (this.phase !== 'aiming') {
      this.predictedPath = null;
      return;
    }
    const sim = simulateShot(
      this.match.stones,
      { team: PLAYER, angle: this.aimAngle(), speed: this.aimSpeed(), spin: this.aim.spin },
      this.match.ice,
      { recordTrail: true, dt: 1 / 90 },
    );
    this.predictedPath = sim.trail;
  }

  deliverPlayerShot() {
    if (this.phase !== 'aiming' || this.paused) return;
    this.audio.unlock();
    this.live = this.match.beginLiveShot(PLAYER, {
      angle: this.aimAngle(),
      speed: this.aimSpeed(),
      spin: this.aim.spin,
    });
    this.live.shotType = this.aim.type;
    this.phase = 'sliding';
    this.predictedPath = null;
    this.commentary.say(this.aim.type);
  }

  planAiShot() {
    const plan = planShot(this.match, AI, this.difficulty, this.match.rng);
    this.live = this.match.beginLiveShot(AI, plan);
    this.live.shotType = plan.type;
    this.live.sweepPolicy = plan.sweepPolicy;
    this.phase = 'sliding';
    this.commentary.say(plan.type);
    this.setCallout(`Yellow calls: ${SHOT_TYPES[plan.type].label}`);
  }

  currentSweeping() {
    if (!this.live) return false;
    if (this.live.team === PLAYER) return this.sweepHeld;
    return this.live.sweepPolicy ? this.live.sweepPolicy(this.live.time, this.live.thrown) : false;
  }

  setCallout(text) {
    this.callout = { text, ttl: 2.4 };
  }

  finishShot() {
    const live = this.live;
    const hammerBefore = this.match.hammer;
    const result = this.match.finishLiveShot(live);
    this.lastTrail = live.trail;
    this.live = null;
    this.audio.updateSlide(0, false);
    this.commentary.reactToShot(live.team, live.shotType, result);
    if (result.notes.includes('shot-stone')) {
      this.setCallout('SHOT STONE — ON THE BUTTON!');
      this.audio.cheer(1);
      this.audio.chime();
    } else if (result.knockedOut >= 2) {
      this.setCallout('DOUBLE TAKE-OUT!');
      this.audio.cheer(1);
    } else if (result.knockedOut === 1) {
      this.setCallout('TAKE-OUT MADE!');
      this.audio.cheer(0.7);
    } else if (result.notes.includes('free-guard-restore')) {
      this.setCallout('FREE-GUARD ZONE — RESTORED');
    } else if (result.notes.includes('hog-line-removal')) {
      this.setCallout('HOGGED — TOO LIGHT');
    }

    if (this.match.endFinished) {
      const summary = this.match.lastEndSummary;
      this.commentary.reactToEnd(summary, hammerBefore);
      this.phase = this.match.matchOver ? 'match-over' : 'end-summary';
      this.summaryTimer = 4.2;
      this.overlay = this.endOverlay(summary);
      if (this.match.matchOver) this.audio.cheer(1.4);
      return;
    }
    if (this.match.teamToThrow === AI) {
      this.phase = 'ai-thinking';
      this.aiTimer = 1.1;
    } else {
      this.phase = 'aiming';
      this.updatePrediction();
    }
  }

  endOverlay(summary) {
    const match = this.match;
    if (match.matchOver) {
      const youWon = match.winner === PLAYER;
      return {
        title: youWon ? '🏆 BUTTON KINGS CHAMPION!' : 'YELLOW TAKES THE TITLE',
        lines: [
          `Final score  RED ${match.totals.red} – ${match.totals.yellow} YELLOW`,
          `Your take-outs: ${match.stats.red.takeouts} · shot stones: ${match.stats.red.shotStones}`,
          `Metres swept: ${match.stats.red.sweptMetres.toFixed(0)} m of brush work`,
          youWon ? 'The button was yours all night, skip.' : 'The AI skip read the ice better tonight.',
        ],
        footer: 'Press R for a rematch',
      };
    }
    const score = summary.score;
    return {
      title: `END ${summary.endNumber} COMPLETE`,
      lines: [
        score
          ? `${score.team.toUpperCase()} scores ${score.points}`
          : 'Blank end — no score',
        `Match score  RED ${match.totals.red} – ${match.totals.yellow} YELLOW`,
        `Hammer next end: ${summary.hammerNext.toUpperCase()}`,
      ],
      footer: 'Next end starting…',
    };
  }

  advanceEnd() {
    this.overlay = null;
    if (!this.match.advanceToNextEnd()) return;
    this.lastTrail = null;
    this.commentary.say('ice', { ice: this.match.ice.name, note: this.match.ice.note });
    if (this.match.extraEnd) this.setCallout('EXTRA END — WINNER TAKES ALL');
    if (this.match.teamToThrow === AI) {
      this.phase = 'ai-thinking';
      this.aiTimer = 1.0;
    } else {
      this.phase = 'aiming';
      this.updatePrediction();
    }
  }

  loop(timestamp) {
    requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min(0.05, (timestamp - (this.lastTime ?? timestamp)) / 1000);
    this.lastTime = timestamp;
    if (!this.paused) this.update(dt);
    this.frame++;
    drawArena(this.ctx, {
      match: this.match,
      phase: this.phase,
      live: this.live,
      lastTrail: this.lastTrail,
      predictedPath: this.predictedPath,
      commentary: this.commentary,
      shotCall: this.shotCall,
      callout: this.callout,
      overlay: this.showHelp ? this.helpOverlay() : this.paused ? this.pauseOverlay() : this.overlay,
      frame: this.frame,
    });
  }

  update(dt) {
    this.commentary.settle(dt);
    if (this.callout) {
      this.callout.ttl -= dt;
      if (this.callout.ttl <= 0) this.callout = null;
    }
    if (this.phase === 'sliding' && this.live) {
      // Physics runs a touch faster than real time so draw weight does not
      // keep the arena waiting, in fixed substeps for stable collisions.
      const simDt = dt * 1.55;
      const steps = Math.max(1, Math.round(simDt / (1 / 240)));
      for (let i = 0; i < steps; i++) {
        const events = this.match.stepLiveShot(this.live, simDt / steps, this.currentSweeping());
        for (const event of events) {
          if (event.type === 'collision') {
            this.audio.clack(event.impact);
            this.commentary.excite(Math.min(16, event.impact * 14));
          }
        }
      }
      this.audio.updateSlide(stoneSpeed(this.live.thrown), this.currentSweeping());
      if (this.match.liveShotSettled(this.live)) this.finishShot();
    } else if (this.phase === 'ai-thinking') {
      this.aiTimer -= dt;
      if (this.aiTimer <= 0) this.planAiShot();
    } else if (this.phase === 'end-summary') {
      this.summaryTimer -= dt;
      if (this.summaryTimer <= 0) this.advanceEnd();
    }
  }

  helpOverlay() {
    return {
      title: 'HOW TO SKIP',
      lines: [
        'Mouse — hold the broom (aim) · wheel / ↑↓ — weight trim',
        'A / D — choose the turn (curl direction)',
        '1 Guard · 2 Draw · 3 Freeze · 4 Take-out · 5 Peel',
        'Click or SPACE — deliver · hold mouse / SPACE — sweep',
        'Sweeping carries the stone farther and straightens curl.',
        'Closest stone counts. Hammer throws last each end.',
        'P pause · H help · R restart · M mute · 7/8/9 difficulty',
      ],
      footer: 'Press H to return to the ice',
    };
  }

  pauseOverlay() {
    return {
      title: 'PAUSED',
      lines: ['The ice crew is pebbling the sheet.'],
      footer: 'Press P to resume',
    };
  }

  bindInput() {
    const canvas = this.canvas;
    canvas.addEventListener('mousemove', (event) => {
      if (this.phase !== 'aiming') return;
      const rect = canvas.getBoundingClientRect();
      const px = ((event.clientX - rect.left) / rect.width) * VIEW.width;
      const py = ((event.clientY - rect.top) / rect.height) * VIEW.height;
      // Convert back through the renderer's sheet mapping.
      const [originX, originY] = worldToPx(0, 0);
      const [, oneMetreY] = worldToPx(0, 1);
      const scale = oneMetreY - originY;
      this.aim.targetX = Math.max(-6.2, Math.min(2.2, (px - originX) / scale));
      this.aim.targetY = Math.max(-2.2, Math.min(2.2, (py - originY) / scale));
      this.updatePrediction();
    });
    canvas.addEventListener('mousedown', () => {
      this.audio.unlock();
      if (this.phase === 'aiming') this.deliverPlayerShot();
      this.sweepHeld = true;
    });
    window.addEventListener('mouseup', () => { this.sweepHeld = false; });
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      if (this.phase !== 'aiming') return;
      this.aim.weightTrim = clamp(this.aim.weightTrim - Math.sign(event.deltaY) * 0.012, -0.22, 0.22);
      this.updatePrediction();
    }, { passive: false });

    window.addEventListener('keydown', (event) => {
      const key = event.key.toLowerCase();
      this.audio.unlock();
      if (key === ' ') {
        event.preventDefault();
        if (this.phase === 'aiming') this.deliverPlayerShot();
        this.sweepHeld = true;
      } else if (key === 'a' || key === 'd') {
        this.aim.spin = key === 'a' ? -1 : 1;
        this.updatePrediction();
      } else if (key === 'arrowup' || key === 'arrowdown') {
        event.preventDefault();
        this.aim.weightTrim = clamp(
          this.aim.weightTrim + (key === 'arrowup' ? 0.012 : -0.012), -0.22, 0.22);
        this.updatePrediction();
      } else if (['1', '2', '3', '4', '5'].includes(key)) {
        this.aim.type = SHOT_PRESETS[Number(key) - 1].type;
        this.aim.weightTrim = 0;
        this.updatePrediction();
      } else if (['7', '8', '9'].includes(key)) {
        this.difficulty = Number(key) - 6;
        this.setCallout(`AI SKIP DIFFICULTY ${this.difficulty}`);
      } else if (key === 'p') {
        this.paused = !this.paused;
      } else if (key === 'h') {
        this.showHelp = !this.showHelp;
      } else if (key === 'm') {
        this.audio.setMuted(!this.audio.muted);
        this.setCallout(this.audio.muted ? 'SOUND OFF' : 'SOUND ON');
      } else if (key === 'r') {
        this.resetMatch();
        this.setCallout('NEW MATCH — GOOD CURLING!');
      }
    });
    window.addEventListener('keyup', (event) => {
      if (event.key === ' ') this.sweepHeld = false;
    });
  }
}

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

const canvas = document.getElementById('arena');
if (canvas) new ButtonKingsGame(canvas);

export { ButtonKingsGame, otherTeam };
