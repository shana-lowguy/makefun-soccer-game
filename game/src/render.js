// All drawing: the pitch and its markings, the goals, the crowd in the
// stands, the players and the ball, the scoreboard and clock, and every
// screen (title, pause, goal banner, full time). The canvas is a fixed
// 1280x720; the page scales it to the window.
import { BALL_RADIUS, GOAL, MATCH_SECONDS, PITCH, PLAYER_RADIUS, VIEW } from './config.js';
import { distance } from './physics.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CROWD_COLORS = ['#ffd23f', '#ff8a5c', '#7fd4ff', '#ff6b9d', '#b8ff9d', '#ffffff', '#c9a7ff'];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;

  // The crowd is fixed per canvas: each dot has a seat, a colour and a phase.
  const crowd = [];
  for (let row = 0; row < 2; row += 1) {
    for (let i = 0; i < 150; i += 1) {
      crowd.push({
        x: 30 + (i % 75) * 16.4 + (row % 2) * 6,
        y: row === 0 ? 74 + Math.floor(i / 75) * 16 : 684 + Math.floor(i / 75) * 14,
        top: row === 0,
        color: CROWD_COLORS[i % CROWD_COLORS.length],
        phase: (i * 0.7) % (Math.PI * 2),
      });
    }
  }

  function drawCrowd(time, excited) {
    for (const dot of crowd) {
      const bounce = excited ? Math.abs(Math.sin(time * 9 + dot.phase)) * 7 : Math.sin(time * 1.5 + dot.phase) * 1.2;
      ctx.fillStyle = dot.color;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - bounce, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    // Grass with mowing stripes.
    ctx.fillStyle = '#2e8b3a';
    ctx.fillRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    for (let i = 0; i < 8; i += 1) {
      if (i % 2 === 0) continue;
      ctx.fillStyle = '#359740';
      ctx.fillRect(PITCH.x + (i * PITCH.width) / 8, PITCH.y, PITCH.width / 8, PITCH.height);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty areas and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width - 150;
      ctx.strokeRect(x0, PITCH.y + PITCH.height / 2 - 130, 150, 260);
      const x1 = side === 0 ? PITCH.x : PITCH.x + PITCH.width - 62;
      ctx.strokeRect(x1, PITCH.y + PITCH.height / 2 - 78, 62, 156);
      // Penalty spot and arc.
      const spotX = side === 0 ? PITCH.x + 104 : PITCH.x + PITCH.width - 104;
      ctx.beginPath();
      ctx.arc(spotX, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(spotX, PITCH.y + PITCH.height / 2, 52, side === 0 ? -0.9 : Math.PI - 0.9, side === 0 ? 0.9 : Math.PI + 0.9);
      ctx.stroke();
    }
    // Corner arcs.
    for (const [cx, cy, a0, a1] of [
      [PITCH.x, PITCH.y, 0, Math.PI / 2],
      [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2, Math.PI],
      [PITCH.x, PITCH.y + PITCH.height, -Math.PI / 2, 0],
      [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI, Math.PI * 1.5],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 18, a0, a1);
      ctx.stroke();
    }
  }

  function drawGoals() {
    const cy = PITCH.y + PITCH.height / 2;
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
      ctx.fillStyle = '#e8e8e8';
      ctx.fillRect(gx, cy - GOAL.halfHeight, GOAL.depth, GOAL.halfHeight * 2);
      // Net mesh.
      ctx.strokeStyle = 'rgba(90,90,90,0.7)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i += 1) {
        ctx.beginPath();
        ctx.moveTo(gx, cy - GOAL.halfHeight + (i * GOAL.halfHeight * 2) / 5);
        ctx.lineTo(gx + GOAL.depth, cy - GOAL.halfHeight + (i * GOAL.halfHeight * 2) / 5);
        ctx.stroke();
      }
      for (let i = 1; i < 3; i += 1) {
        ctx.beginPath();
        ctx.moveTo(gx + (i * GOAL.depth) / 3, cy - GOAL.halfHeight);
        ctx.lineTo(gx + (i * GOAL.depth) / 3, cy + GOAL.halfHeight);
        ctx.stroke();
      }
      // Posts.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(side === 0 ? PITCH.x - 4 : PITCH.x + PITCH.width, cy - GOAL.halfHeight - 3, 4, 6);
      ctx.fillRect(side === 0 ? PITCH.x - 4 : PITCH.x + PITCH.width, cy + GOAL.halfHeight - 3, 4, 6);
    }
  }

  function drawPlayer(player, team, isControlled, time) {
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + PLAYER_RADIUS - 2, PLAYER_RADIUS, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Control ring under the human's player.
    if (isControlled) {
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER_RADIUS + 7 + Math.sin(time * 5) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Shirt, with a facing tick so direction reads at a glance.
    ctx.fillStyle = team.shirt;
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(player.x + Math.cos(player.facing) * (PLAYER_RADIUS - 2), player.y + Math.sin(player.facing) * (PLAYER_RADIUS - 2));
    ctx.stroke();
    // Number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.number), player.x, player.y + 0.5);
    // Stamina bar above the controlled player only.
    if (isControlled) {
      const w = 40;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, player.x - w / 2, player.y - PLAYER_RADIUS - 14, w, 6, 3);
      ctx.fill();
      ctx.fillStyle = player.stamina < 30 ? '#ff5c5c' : '#7dff8a';
      roundRect(ctx, player.x - w / 2, player.y - PLAYER_RADIUS - 14, (w * player.stamina) / 100, 6, 3);
      ctx.fill();
    }
  }

  function drawBall(ball, prevBall) {
    // Motion trail so the ball reads at speed.
    if (prevBall) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(prevBall.x, prevBall.y);
      ctx.lineTo(ball.x, ball.y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + BALL_RADIUS, BALL_RADIUS, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#222222';
    ctx.beginPath();
    ctx.arc(ball.x - 2, ball.y - 2, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x + 4, ball.y + 3, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(match, time) {
    const barY = 8;
    const barH = 48;
    ctx.fillStyle = 'rgba(10,16,32,0.92)';
    roundRect(ctx, VIEW.width / 2 - 330, barY, 660, barH, 10);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Home side.
    ctx.fillStyle = '#2f7de1';
    roundRect(ctx, VIEW.width / 2 - 322, barY + 6, 120, barH - 12, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText('HAR', VIEW.width / 2 - 262, barY + barH / 2);
    // Score on the left of the middle block, clock on the right.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(`${match.score.home} - ${match.score.away}`, VIEW.width / 2 - 105, barY + barH / 2);
    // Clock.
    const lowTime = match.clock <= 15 && match.phase !== 'fulltime';
    ctx.fillStyle = lowTime && Math.sin(time * 6) > 0 ? '#ff6b6b' : '#ffd23f';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(formatClock(match.clock), VIEW.width / 2 + 105, barY + barH / 2);
    // Away side.
    ctx.fillStyle = '#d8443c';
    roundRect(ctx, VIEW.width / 2 + 202, barY + 6, 120, barH - 12, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText('CLI', VIEW.width / 2 + 262, barY + barH / 2);
    // Match label and half.
    ctx.fillStyle = '#cfe0ff';
    ctx.font = '15px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Harbor Lights vs Cliff Rovers', 24, barY + 18);
    ctx.fillText(match.phase === 'fulltime' ? 'Full time' : '2:00 match', 24, barY + 38);
    ctx.textAlign = 'right';
    ctx.fillText(`Shots ${match.stats.home.shots} - ${match.stats.away.shots}`, VIEW.width - 24, barY + 18);
    ctx.fillText(`Passes ${match.stats.home.passes} - ${match.stats.away.passes}`, VIEW.width - 24, barY + 38);
  }

  function drawBanner(text, sub, color) {
    ctx.fillStyle = 'rgba(8,12,26,0.72)';
    ctx.fillRect(0, VIEW.height / 2 - 78, VIEW.width, 156);
    ctx.fillStyle = color;
    ctx.font = 'bold 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, VIEW.width / 2, VIEW.height / 2 - 18);
    if (sub) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '24px sans-serif';
      ctx.fillText(sub, VIEW.width / 2, VIEW.height / 2 + 40);
    }
  }

  function drawTitle(match) {
    ctx.fillStyle = 'rgba(6,10,24,0.78)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 58px sans-serif';
    ctx.fillText('HARBOR LIGHTS SOCCER', VIEW.width / 2, 190);
    ctx.fillStyle = '#ffffff';
    ctx.font = '26px sans-serif';
    ctx.fillText('Five-a-side under the floodlights — Harbor Lights vs Cliff Rovers', VIEW.width / 2, 240);
    ctx.font = '20px sans-serif';
    ctx.fillStyle = '#cfe0ff';
    const lines = [
      'WASD / Arrow keys — move    SHIFT — sprint (uses stamina)',
      'SPACE — pass to a teammate    CLICK or X — shoot at goal',
      'TAB — switch player    P — pause    First to the final whistle wins',
      '',
      'A 2:00 match. Score more than the Cliff Rovers before the clock runs out.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 310 + i * 34));
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('Press ENTER or click to kick off', VIEW.width / 2, 560);
    ctx.fillStyle = '#9fb4d8';
    ctx.font = '16px sans-serif';
    ctx.fillText('Original game — no real teams, players or leagues.', VIEW.width / 2, 610);
  }

  function drawFullTime(match, best) {
    ctx.fillStyle = 'rgba(6,10,24,0.82)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const home = match.score.home;
    const away = match.score.away;
    const result = home > away ? 'HARBOR LIGHTS WIN' : home < away ? 'CLIFF ROVERS WIN' : 'IT IS A DRAW';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText('FULL TIME', VIEW.width / 2, 180);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 84px sans-serif';
    ctx.fillText(`${home}  -  ${away}`, VIEW.width / 2, 290);
    ctx.fillStyle = home > away ? '#7dff8a' : home < away ? '#ff8a7d' : '#ffffff';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(result, VIEW.width / 2, 370);
    ctx.fillStyle = '#cfe0ff';
    ctx.font = '22px sans-serif';
    ctx.fillText(`Shots ${match.stats.home.shots} - ${match.stats.away.shots}      Passes ${match.stats.home.passes} - ${match.stats.away.passes}`, VIEW.width / 2, 430);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('Press ENTER to play again', VIEW.width / 2, 510);
    if (best > 0) {
      ctx.fillStyle = '#9fb4d8';
      ctx.font = '18px sans-serif';
      ctx.fillText(`Best winning margin this visit: ${best} goal${best === 1 ? '' : 's'}`, VIEW.width / 2, 560);
    }
  }

  function draw(match, screen, best, time, prevBall) {
    ctx.fillStyle = '#0d1526';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const excited = match.phase === 'celebrate';
    // Stands above and below the pitch.
    ctx.fillStyle = '#1b2b4a';
    ctx.fillRect(0, 64, VIEW.width, 50);
    ctx.fillRect(0, 668, VIEW.width, 52);
    drawCrowd(time, excited);
    drawPitch();
    drawGoals();
    for (const player of match.home.players) {
      drawPlayer(player, match.home, screen === SCREEN_PLAY && player === match.controlled, time);
    }
    for (const player of match.away.players) {
      drawPlayer(player, match.away, false, time);
    }
    drawBall(match.ball, prevBall);
    drawScoreboard(match, time);

    if (screen === SCREEN_TITLE) drawTitle(match);
    else if (screen === SCREEN_PAUSED) drawBanner('PAUSED', 'Press P to resume', '#ffffff');
    else if (screen === SCREEN_OVER) drawFullTime(match, best);
    else if (match.phase === 'celebrate') {
      const scorerName = match.scorer === 'home' ? 'HARBOR LIGHTS' : 'CLIFF ROVERS';
      drawBanner('GOAL!', `${scorerName} — ${match.score.home} - ${match.score.away}`, '#ffd23f');
    } else if (match.phase === 'kickoff' && match.clock >= MATCH_SECONDS - 0.05) {
      drawBanner('KICK OFF', 'Harbor Lights to start', '#ffffff');
    }
  }

  return { draw, formatClock };
}
