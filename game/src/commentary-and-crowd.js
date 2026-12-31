// Broadcast voice for Button Kings: a two-person commentary desk that reacts
// to what actually happened on the ice, plus a crowd meter that swells on
// take-outs and shot stones and settles between deliveries. Lines are picked
// from the real shot result, never scripted ahead of the play.

const TEAM_NAME = { red: 'Red', yellow: 'Yellow' };

const LINES = {
  'shot-stone': [
    'Right on the button! The house belongs to {team}.',
    'Buried on the pin — that is championship touch.',
    'Shot stone, and the crowd knows it!',
  ],
  'knocked-out-1': [
    'Take-out! {team} clears the counting stone.',
    'Granite on granite — that one is gone!',
    'The hit is made and the house flips.',
  ],
  'knocked-out-2': [
    'Double take-out! Two stones vanish in one shot!',
    'What a clearance — {team} empties the house!',
  ],
  'hog-line-removal': [
    'Too light — it never crosses the hog line.',
    'The sweepers could not save that one. Hogged.',
  ],
  'free-guard-restore': [
    'Free-guard zone! That guard goes back where it was.',
    'Protected stone — the thrown rock is removed.',
  ],
  draw: [
    'Draw weight, curling in late…',
    'They are sweeping it home to the house.',
    'Touch weight, reading the ice beautifully.',
  ],
  guard: [
    'A guard goes up in front of the house.',
    'Protecting the counting stone — smart curling.',
  ],
  freeze: [
    'Freezing right against it. No room to move that.',
    'Nestled in tight — that stone is not going anywhere.',
  ],
  raise: [
    'The raise taps it into the house!',
    'Promoted from guard to counting stone.',
  ],
  takeout: [
    'Here comes the heat!',
    'Take-out weight — hold on to your seats.',
  ],
  peel: [
    'Peeling the guard away and rolling out.',
    'Clearing the front, opening the house up.',
  ],
  blank: [
    'A blank end — the hammer stays where it is.',
    'Nothing counts. We go again.',
  ],
  score: [
    '{team} scores {points} in the end!',
    'That is {points} on the board for {team}.',
  ],
  steal: [
    'A steal! {team} scores without the hammer!',
    'Stolen end — the pressure tells.',
  ],
  welcome: [
    'Welcome to Button Kings, championship curling under the lights.',
    'Eight ends, sixteen stones a side of granite and nerve.',
  ],
  ice: [
    'Ice report: {ice}. {note}.',
    'The sheet is {ice} tonight — {note}.',
  ],
  hammer: [
    'Last rock advantage — the hammer is live.',
    'Everything rides on the final stone of the end.',
  ],
};

export class CommentaryDesk {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.ticker = [];
    this.crowd = 34; // 0..100, the arena noise level
    this.say('welcome');
  }

  say(kind, fill = {}) {
    const pool = LINES[kind] ?? LINES.draw;
    let line = pool[Math.floor(this.rng() * pool.length)];
    for (const [key, value] of Object.entries(fill)) {
      line = line.replaceAll(`{${key}}`, String(value));
    }
    this.ticker.push(line);
    if (this.ticker.length > 6) this.ticker.shift();
    return line;
  }

  get latest() {
    return this.ticker[this.ticker.length - 1] ?? '';
  }

  excite(amount) {
    this.crowd = Math.min(100, this.crowd + amount);
  }

  // Called once per rendered frame with elapsed seconds.
  settle(dt) {
    this.crowd = Math.max(26, this.crowd - dt * 7);
  }

  reactToShot(team, shotType, result) {
    const fill = { team: TEAM_NAME[team] };
    if (result.notes.includes('free-guard-restore')) {
      this.say('free-guard-restore', fill);
      this.excite(10);
      return;
    }
    if (result.notes.includes('hog-line-removal')) {
      this.say('hog-line-removal', fill);
      return;
    }
    const double = result.notes.find((n) => n.startsWith('knocked-out-') && n !== 'knocked-out-1');
    if (double) {
      this.say('knocked-out-2', fill);
      this.excite(38);
      return;
    }
    if (result.notes.includes('knocked-out-1')) {
      this.say('knocked-out-1', fill);
      this.excite(26);
      return;
    }
    if (result.notes.includes('shot-stone')) {
      this.say('shot-stone', fill);
      this.excite(30);
      return;
    }
    this.say(shotType ?? 'draw', fill);
    this.excite(8);
  }

  reactToEnd(summary, hammerTeam) {
    if (!summary.score) {
      this.say('blank');
      return;
    }
    const { team, points } = summary.score;
    if (team !== hammerTeam) this.say('steal', { team: TEAM_NAME[team] });
    else this.say('score', { team: TEAM_NAME[team], points });
    this.excite(18 + points * 8);
  }
}

export { TEAM_NAME };
