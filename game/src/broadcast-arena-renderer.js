// Broadcast renderer for Button Kings: the whole arena in one 1280x720
// frame — crowd stands, sponsor boards, the full sheet from hack to house,
// glossy granite, sweepers working the brush trail, a scorebug up top and
// the per-end scoreboard, shot-call panel and crowd meter along the bottom.
// Everything is drawn with canvas shapes; there are no image assets.

import { SHEET } from './shot-physics-and-collisions.js';

export const VIEW = { width: 1280, height: 720 };
export const LAYOUT = {
  topBarBottom: 78,
  crowdTop: [82, 150],
  boardsTop: [150, 182],
  ice: [182, 538],
  boardsBottom: [538, 570],
  crowdBottom: [570, 622],
  bottomPanel: [622, 720],
  sheetLeftPx: 36,
  sheetRightPx: 1244,
  worldLeft: -12.6,
  worldRight: 3.4,
  centreY: 360,
};
export const PX_PER_METRE =
  (LAYOUT.sheetRightPx - LAYOUT.sheetLeftPx) / (LAYOUT.worldRight - LAYOUT.worldLeft);

export function worldToPx(x, y) {
  return [
    LAYOUT.sheetLeftPx + (x - LAYOUT.worldLeft) * PX_PER_METRE,
    LAYOUT.centreY + y * PX_PER_METRE,
  ];
}

const COLOURS = {
  navy: '#0b1e3a',
  navyDeep: '#07142a',
  gold: '#f5b921',
  iceTop: '#eef6fd',
  iceBottom: '#d7e9f7',
  houseBlue: '#1d5fc4',
  houseRed: '#d92b2b',
  red: '#d92b2b',
  yellow: '#f5b921',
  ink: '#10233f',
};
const TEAM_COLOUR = { red: COLOURS.red, yellow: COLOURS.yellow };
const BOARD_ADS = [
  ['BUTTON KINGS', '#0b1e3a', '#ffffff'],
  ['SWEEP HARD!', '#d92b2b', '#ffffff'],
  ['GRANITE & GLORY', '#f5b921', '#10233f'],
  ['ICE-COLD COLA', '#1d5fc4', '#ffffff'],
  ['HAMMER TIME', '#123a6d', '#f5b921'],
  ['DRAW WEIGHT', '#ffffff', '#d92b2b'],
  ['HOUSE PARTY', '#0e7a5f', '#ffffff'],
  ['PEBBLE POWER', '#5b2ea6', '#ffffff'],
];

function seededDots(count, seed) {
  let a = seed;
  const dots = [];
  for (let i = 0; i < count; i++) {
    a = (a * 1103515245 + 12345) % 2147483648;
    const u = a / 2147483648;
    a = (a * 1103515245 + 12345) % 2147483648;
    const v = a / 2147483648;
    dots.push([u, v]);
  }
  return dots;
}
const CROWD_DOTS = seededDots(900, 987654);
const CROWD_SHIRTS = ['#e8e3d8', '#c94f4f', '#4f7ac9', '#e8b84b', '#7ac94f', '#9b6dd6', '#e8e8e8', '#3a3a4a'];
const PEBBLE = seededDots(1400, 13579);

export function drawArena(ctx, state) {
  drawStandsAndBoards(ctx);
  drawIceSheet(ctx);
  drawBrushTrail(ctx, state.live?.trail ?? state.lastTrail);
  if (state.phase === 'aiming' && state.predictedPath) drawPredictedPath(ctx, state);
  drawStones(ctx, state.match.stones, state);
  drawCurlers(ctx, state);
  drawTopBar(ctx, state);
  drawBottomPanels(ctx, state);
  if (state.callout) drawCallout(ctx, state.callout);
  if (state.overlay) drawOverlay(ctx, state);
}

function drawStandsAndBoards(ctx) {
  // Crowd tiers top and bottom, darker toward the back rows.
  for (const [y0, y1] of [LAYOUT.crowdTop, LAYOUT.crowdBottom]) {
    const grad = ctx.createLinearGradient(0, y0, 0, y1);
    grad.addColorStop(0, '#16294d');
    grad.addColorStop(1, '#24365e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y0, VIEW.width, y1 - y0);
  }
  CROWD_DOTS.forEach(([u, v], i) => {
    const top = i % 2 === 0;
    const [y0, y1] = top ? LAYOUT.crowdTop : LAYOUT.crowdBottom;
    const x = u * VIEW.width;
    const y = y0 + 8 + v * (y1 - y0 - 16);
    ctx.fillStyle = CROWD_SHIRTS[i % CROWD_SHIRTS.length];
    ctx.beginPath();
    ctx.arc(x, y, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8c39a';
    ctx.beginPath();
    ctx.arc(x, y - 5, 3.1, 0, Math.PI * 2);
    ctx.fill();
  });
  // Hand-painted fan banners in the top tier.
  drawBanner(ctx, 150, 96, 'GO RED!', COLOURS.red);
  drawBanner(ctx, 1030, 96, 'YELLOW ARMY', '#b97e06');
  drawBoards(ctx, LAYOUT.boardsTop);
  drawBoards(ctx, LAYOUT.boardsBottom);
}

function drawBanner(ctx, x, y, text, colour) {
  ctx.fillStyle = '#f4ecd8';
  ctx.fillRect(x, y, 150, 30);
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, 150, 30);
  ctx.fillStyle = colour;
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, x + 75, y + 22);
}

function drawBoards(ctx, [y0, y1]) {
  const panelW = VIEW.width / 4;
  for (let i = 0; i < 4; i++) {
    const [text, bg, fg] = BOARD_ADS[(i + (y0 > 400 ? 4 : 0)) % BOARD_ADS.length];
    ctx.fillStyle = bg;
    ctx.fillRect(i * panelW, y0, panelW, y1 - y0);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(i * panelW, y0, panelW, 4);
    ctx.fillStyle = fg;
    ctx.font = 'bold 21px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, i * panelW + panelW / 2, y0 + 22);
  }
}

function drawIceSheet(ctx) {
  const [iceTop, iceBottom] = LAYOUT.ice;
  const grad = ctx.createLinearGradient(0, iceTop, 0, iceBottom);
  grad.addColorStop(0, COLOURS.iceTop);
  grad.addColorStop(0.5, '#e3f0fb');
  grad.addColorStop(1, COLOURS.iceBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, iceTop, VIEW.width, iceBottom - iceTop);

  // Pebble texture and faint skate scuffs.
  ctx.fillStyle = 'rgba(90,140,190,0.20)';
  for (const [u, v] of PEBBLE) {
    ctx.fillRect(u * VIEW.width, iceTop + v * (iceBottom - iceTop), 2, 2);
  }
  ctx.strokeStyle = 'rgba(120,170,220,0.16)';
  ctx.lineWidth = 7;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.ellipse(240 + i * 140, 300 + (i % 3) * 70, 150, 26, 0.12, 0, Math.PI * 2);
    ctx.stroke();
  }

  const [hogPx] = worldToPx(SHEET.hogLineX, 0);
  const [teePx] = worldToPx(SHEET.teeX, 0);
  const [backPx] = worldToPx(SHEET.backLineX, 0);
  const [hackPx] = worldToPx(SHEET.releaseX, 0);

  // Side lines and centre line.
  ctx.strokeStyle = 'rgba(29,95,196,0.55)';
  ctx.lineWidth = 3;
  for (const y of [iceTop + 3, iceBottom - 3]) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(VIEW.width, y); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(29,95,196,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, LAYOUT.centreY); ctx.lineTo(VIEW.width, LAYOUT.centreY); ctx.stroke();
  // Painted arena logo under the ice at centre sheet.
  ctx.strokeStyle = 'rgba(120,170,220,0.5)';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.ellipse(330, LAYOUT.centreY, 145, 78, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(110,160,215,0.55)';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BUTTON', 330, LAYOUT.centreY - 4);
  ctx.fillText('KINGS', 330, LAYOUT.centreY + 36);

  drawHouse(ctx, teePx);

  // Hog line, tee line, back line.
  ctx.fillStyle = COLOURS.houseRed;
  ctx.fillRect(hogPx - 3, iceTop, 6, iceBottom - iceTop);
  ctx.fillStyle = 'rgba(16,35,63,0.65)';
  ctx.fillRect(teePx - 1.5, iceTop, 3, iceBottom - iceTop);
  ctx.fillRect(backPx - 1.5, iceTop, 3, iceBottom - iceTop);

  // The hack: two rubber footholds the deliverer pushes from.
  ctx.fillStyle = '#33475f';
  ctx.fillRect(hackPx - 26, LAYOUT.centreY - 34, 12, 26);
  ctx.fillRect(hackPx - 26, LAYOUT.centreY + 8, 12, 26);

  // Sheet labels sit in quiet ice, never under stones or other text.
  ctx.fillStyle = 'rgba(16,35,63,0.72)';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HOG LINE', hogPx, iceBottom - 12);
  ctx.fillText('BACK LINE', backPx + 36, iceTop + 22);
  ctx.fillText('THE HACK', hackPx, iceBottom - 12);
  ctx.fillText('HOUSE', teePx - 175, iceTop + 22);
}

function drawHouse(ctx, teePx) {
  const rings = [
    [SHEET.houseRadius, COLOURS.houseBlue],
    [1.22, '#ffffff'],
    [0.61, COLOURS.houseRed],
    [0.2, '#ffffff'],
  ];
  for (const [radiusM, colour] of rings) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(teePx, LAYOUT.centreY, radiusM * PX_PER_METRE, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(16,35,63,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(teePx, LAYOUT.centreY, SHEET.houseRadius * PX_PER_METRE, 0, Math.PI * 2);
  ctx.stroke();
  // The button itself.
  ctx.fillStyle = COLOURS.navy;
  ctx.beginPath();
  ctx.arc(teePx, LAYOUT.centreY, 7, 0, Math.PI * 2);
  ctx.fill();
}

function drawBrushTrail(ctx, trail) {
  if (!trail || trail.length < 2) return;
  // A wide polished band where the brushes have worked, with hatch strokes.
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1];
    const b = trail[i];
    if (!b.sweeping && !a.sweeping) continue;
    const [ax, ay] = worldToPx(a.x, a.y);
    const [bx, by] = worldToPx(b.x, b.y);
    const fade = i / trail.length;
    ctx.strokeStyle = `rgba(120,190,245,${0.16 + fade * 0.3})`;
    ctx.lineWidth = 30;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${0.25 + fade * 0.45})`;
    ctx.lineWidth = 3;
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * 13;
    const ny = (dx / len) * 13;
    ctx.beginPath();
    ctx.moveTo(bx - nx, by - ny);
    ctx.lineTo(bx + nx, by + ny);
    ctx.stroke();
  }
}

function drawPredictedPath(ctx, state) {
  const path = state.predictedPath;
  ctx.fillStyle = 'rgba(16,35,63,0.75)';
  path.forEach((point, i) => {
    if (i % 2) return;
    const [x, y] = worldToPx(point.x, point.y);
    ctx.beginPath();
    ctx.arc(x, y, 3.4, 0, Math.PI * 2);
    ctx.fill();
  });
  const last = path[path.length - 1];
  if (last) {
    const [x, y] = worldToPx(last.x, last.y);
    ctx.strokeStyle = TEAM_COLOUR[state.match.teamToThrow ?? 'red'];
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

export function drawStone(ctx, stone, highlight = false) {
  const [x, y] = worldToPx(stone.x, stone.y);
  const r = 16;
  // Soft shadow, then the granite body with a lit upper-left shoulder.
  ctx.fillStyle = 'rgba(20,50,90,0.28)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 6, r, r * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
  const body = ctx.createRadialGradient(x - 6, y - 7, 3, x, y, r + 2);
  body.addColorStop(0, '#f2f5f8');
  body.addColorStop(0.55, '#c3ccd6');
  body.addColorStop(1, '#77879a');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,60,85,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Coloured top disc and the handle the skip reads the turn from.
  ctx.fillStyle = TEAM_COLOUR[stone.team];
  ctx.beginPath();
  ctx.arc(x, y, r * 0.66, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(stone.angle ?? 0);
  ctx.fillStyle = 'rgba(10,20,40,0.85)';
  ctx.fillRect(-r * 0.52, -3, r * 1.04, 6);
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(x - 6, y - 8, 3.4, 0, Math.PI * 2);
  ctx.fill();
  if (highlight) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, r + 5, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawStones(ctx, stones, state) {
  const counting = state.match.countingStone();
  const sorted = [...stones].filter((s) => s.inPlay).sort((a, b) => a.y - b.y);
  for (const stone of sorted) {
    drawStone(ctx, stone, counting && stone.id === counting.id && state.phase !== 'aiming');
  }
}

// Stylised curlers: two sweepers flanking a sliding stone, the skip holding
// the broom as a target beside the house, the deliverer in the hack.
function drawCurler(ctx, x, y, team, pose, brushAngle) {
  const colour = TEAM_COLOUR[team];
  ctx.lineCap = 'round';
  // Legs and sliders.
  ctx.strokeStyle = '#22344f';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(x, y - 26);
  ctx.lineTo(x - 11, y);
  ctx.moveTo(x, y - 26);
  ctx.lineTo(x + 13, y - 2);
  ctx.stroke();
  ctx.fillStyle = '#101c30';
  ctx.fillRect(x - 18, y - 3, 15, 5);
  ctx.fillRect(x + 7, y - 5, 15, 5);
  // Torso leaning into the work.
  ctx.strokeStyle = colour;
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.moveTo(x, y - 26);
  ctx.lineTo(x + (pose === 'sweep' ? 7 : 2), y - 52);
  ctx.stroke();
  // Head with team cap.
  ctx.fillStyle = '#e8c39a';
  ctx.beginPath();
  ctx.arc(x + (pose === 'sweep' ? 9 : 3), y - 62, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(x + (pose === 'sweep' ? 9 : 3), y - 65, 9, Math.PI, Math.PI * 2);
  ctx.fill();
  // Arms down the brush shaft to the ice.
  const handX = x + 16;
  const handY = y - 34;
  const brushX = x + Math.cos(brushAngle) * 46;
  const brushY = y + Math.sin(brushAngle) * 10;
  ctx.strokeStyle = '#8a5a33';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(handX, handY);
  ctx.lineTo(brushX, brushY);
  ctx.stroke();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x + 5, y - 48);
  ctx.lineTo(handX, handY);
  ctx.stroke();
  // Brush head with bristles on the ice.
  ctx.fillStyle = '#f0d060';
  ctx.fillRect(brushX - 12, brushY - 3, 24, 7);
}

function drawCurlers(ctx, state) {
  const match = state.match;
  const team = state.live?.team ?? match.teamToThrow ?? 'red';
  // Skip with the target broom beside the house.
  drawCurler(ctx, 1152, 532, team, 'skip', Math.PI);
  if (state.live && state.live.thrown.inPlay && state.live.thrown.moving) {
    const stone = state.live.thrown;
    const [sx, sy] = worldToPx(stone.x, stone.y);
    const bob = Math.sin(state.frame * 0.55) * 3;
    drawCurler(ctx, sx - 6, sy - 44 + bob, team, 'sweep', 0.5);
    drawCurler(ctx, sx - 6, sy + 96 - bob, team, 'sweep', -0.5);
  } else if (state.phase === 'aiming') {
    const [hackX, hackY] = worldToPx(SHEET.releaseX, 0);
    drawCurler(ctx, hackX - 34, hackY + 34, team, 'deliver', 0.9);
  }
}

function drawTopBar(ctx, state) {
  const match = state.match;
  const grad = ctx.createLinearGradient(0, 0, 0, LAYOUT.topBarBottom);
  grad.addColorStop(0, '#12294f');
  grad.addColorStop(1, COLOURS.navyDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, LAYOUT.topBarBottom);
  ctx.fillStyle = COLOURS.gold;
  ctx.fillRect(0, LAYOUT.topBarBottom, VIEW.width, 4);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 37px Arial, sans-serif';
  ctx.fillText('BUTTON KINGS', 26, 42);
  ctx.fillStyle = COLOURS.gold;
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText('CHAMPIONSHIP CURLING', 28, 66);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px Arial, sans-serif';
  const endLabel = match.extraEnd ? 'EXTRA END' : `END ${Math.min(match.endNumber, 8)} / 8`;
  ctx.fillText(endLabel, 640, 40);
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.fillStyle = TEAM_COLOUR[match.hammer];
  ctx.fillText(`HAMMER: ${match.hammer.toUpperCase()}`, 640, 66);

  // Scorebug, right side.
  ctx.textAlign = 'right';
  ctx.font = 'bold 40px Arial, sans-serif';
  ctx.fillStyle = COLOURS.red;
  ctx.fillText(`RED ${match.totals.red}`, 1010, 46);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('–', 1052, 46);
  ctx.fillStyle = COLOURS.yellow;
  ctx.fillText(`${match.totals.yellow} YEL`, 1254, 46);
  const counting = match.scoreHouseNow();
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.fillStyle = '#cfe2f5';
  const stonesText = `stones left  RED ${match.stonesLeft('red')} · YEL ${match.stonesLeft('yellow')}`;
  const countingText = counting
    ? `${counting.team.toUpperCase()} counting ${counting.points}`
    : 'house is blank';
  ctx.fillText(`${countingText}   ·   ${stonesText}`, 1254, 70);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,26,52,0.92)';
  ctx.strokeStyle = 'rgba(245,185,33,0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 9);
  ctx.fill();
  ctx.stroke();
}

function drawBottomPanels(ctx, state) {
  const [panelTop] = LAYOUT.bottomPanel;
  ctx.fillStyle = COLOURS.navyDeep;
  ctx.fillRect(0, panelTop, VIEW.width, VIEW.height - panelTop);

  // Commentary ticker across the top of the bottom strip.
  ctx.textAlign = 'left';
  ctx.fillStyle = COLOURS.gold;
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText('LIVE', 26, panelTop + 21);
  ctx.fillStyle = '#eaf3fd';
  ctx.font = 'italic 17px Arial, sans-serif';
  ctx.fillText(state.commentary.latest, 76, panelTop + 21);

  const y = panelTop + 30;
  const h = 62;
  drawScoreboard(ctx, 20, y, 520, h, state);
  drawShotCall(ctx, 556, y, 380, h, state);
  drawCrowdAndStats(ctx, 952, y, 308, h, state);
}

function drawScoreboard(ctx, x, y, w, h, state) {
  panel(ctx, x, y, w, h);
  const match = state.match;
  const ends = 8;
  const labelW = 62;
  const cellW = (w - labelW - 52) / ends;
  ctx.textAlign = 'center';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.fillStyle = '#9db9d9';
  for (let e = 0; e < ends; e++) {
    ctx.fillText(String(e + 1), x + labelW + cellW * e + cellW / 2, y + 16);
  }
  ctx.fillText('TOT', x + w - 26, y + 16);
  ['red', 'yellow'].forEach((team, row) => {
    const rowY = y + 38 + row * 20;
    ctx.textAlign = 'left';
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillStyle = TEAM_COLOUR[team];
    ctx.fillText(team === 'red' ? 'RED' : 'YEL', x + 12, rowY);
    if (match.hammer === team) {
      ctx.fillStyle = COLOURS.gold;
      ctx.fillText('H', x + 46, rowY);
    }
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px Arial, sans-serif';
    for (let e = 0; e < ends; e++) {
      const score = match.scoresByEnd[e];
      const isCurrent = e === match.endNumber - 1 && !match.matchOver;
      ctx.fillStyle = isCurrent ? COLOURS.gold : '#eaf3fd';
      ctx.fillText(score ? String(score[team]) : isCurrent ? '·' : '–',
        x + labelW + cellW * e + cellW / 2, rowY);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px Arial, sans-serif';
    ctx.fillText(String(match.totals[team]), x + w - 26, rowY);
  });
}

function drawShotCall(ctx, x, y, w, h, state) {
  panel(ctx, x, y, w, h);
  const call = state.shotCall;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9db9d9';
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.fillText('SHOT CALL', x + 14, y + 17);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText(call.headline, x + 14, y + 44);
  ctx.fillStyle = '#cfe2f5';
  ctx.font = '14px Arial, sans-serif';
  ctx.fillText(call.detail, x + 14, y + 59);
  // Weight meter on the right of the panel.
  const meterX = x + w - 118;
  ctx.fillStyle = '#9db9d9';
  ctx.font = 'bold 11px Arial, sans-serif';
  ctx.fillText('WEIGHT', meterX, y + 17);
  ctx.fillStyle = '#22365a';
  ctx.fillRect(meterX, y + 24, 104, 12);
  ctx.fillStyle = COLOURS.gold;
  ctx.fillRect(meterX, y + 24, 104 * Math.max(0, Math.min(1, call.weight01)), 12);
  ctx.fillStyle = '#cfe2f5';
  ctx.font = '13px Arial, sans-serif';
  ctx.fillText(call.spinLabel, meterX, y + 54);
}

function drawCrowdAndStats(ctx, x, y, w, h, state) {
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9db9d9';
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.fillText('CROWD', x + 14, y + 17);
  ctx.fillStyle = '#22365a';
  ctx.fillRect(x + 14, y + 23, 150, 11);
  const crowd = state.commentary.crowd;
  ctx.fillStyle = crowd > 70 ? COLOURS.red : COLOURS.gold;
  ctx.fillRect(x + 14, y + 23, 150 * (crowd / 100), 11);
  const stats = state.match.stats.red;
  ctx.fillStyle = '#cfe2f5';
  ctx.font = '13px Arial, sans-serif';
  ctx.fillText(`take-outs ${stats.takeouts} · shot stones ${stats.shotStones}`, x + 14, y + 54);
  ctx.fillStyle = '#9db9d9';
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.fillText('ICE', x + 196, y + 17);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.fillText(state.match.ice.name, x + 196, y + 38);
  ctx.fillStyle = '#cfe2f5';
  ctx.font = '12px Arial, sans-serif';
  ctx.fillText(state.match.ice.note, x + 196, y + 54);
}

function drawCallout(ctx, callout) {
  ctx.save();
  ctx.globalAlpha = Math.min(1, callout.ttl);
  ctx.font = 'bold 34px Arial, sans-serif';
  const w = ctx.measureText(callout.text).width + 56;
  const x = (VIEW.width - w) / 2;
  const y = 196;
  ctx.fillStyle = 'rgba(7,20,42,0.92)';
  ctx.strokeStyle = COLOURS.gold;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 54, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(callout.text, VIEW.width / 2, y + 38);
  ctx.restore();
}

function drawOverlay(ctx, state) {
  const overlay = state.overlay;
  ctx.fillStyle = 'rgba(5,14,30,0.62)';
  ctx.fillRect(0, LAYOUT.crowdTop[0], VIEW.width, LAYOUT.bottomPanel[0] - LAYOUT.crowdTop[0]);
  const w = 640;
  const h = 300;
  const x = (VIEW.width - w) / 2;
  const y = 210;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.gold;
  ctx.font = 'bold 40px Arial, sans-serif';
  ctx.fillText(overlay.title, VIEW.width / 2, y + 62);
  ctx.fillStyle = '#eaf3fd';
  ctx.font = '19px Arial, sans-serif';
  overlay.lines.forEach((line, i) => {
    ctx.fillText(line, VIEW.width / 2, y + 108 + i * 30);
  });
  if (overlay.footer) {
    ctx.fillStyle = '#9db9d9';
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.fillText(overlay.footer, VIEW.width / 2, y + h - 26);
  }
}
