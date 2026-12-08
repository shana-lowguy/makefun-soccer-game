// Decisions for every player the human does not control: where to run,
// when to press, pass or shoot. Each function answers one question, so the
// shape of a move — a defender holding shape, a striker timing a run —
// lives in one readable place.
import {
  AI_SPEED, FORMATION, GK_SPEED, PASS_SPEED, PITCH, SHOT_SPEED, SHOT_SPREAD, TIRED_BELOW,
} from './config.js';
import { angleTo, distance, kickBall } from './physics.js';

/** The goal a team attacks (the far end from its own keeper). */
function attackGoal(team) {
  const x = team.attackRight ? PITCH.x + PITCH.width : PITCH.x;
  return { x, y: PITCH.y + PITCH.height / 2 };
}

/** The goal a team defends. */
function defendGoal(team) {
  const x = team.attackRight ? PITCH.x : PITCH.x + PITCH.width;
  return { x, y: PITCH.y + PITCH.height / 2 };
}

function homeSpot(player, team) {
  const spot = FORMATION[player.slot];
  const fx = team.attackRight ? spot.x : 1 - spot.x;
  return {
    x: PITCH.x + fx * PITCH.width,
    y: PITCH.y + spot.y * PITCH.height,
  };
}

/** Where this player wants to be right now, given who has the ball. */
export function desiredPosition(player, team, match) {
  const spot = homeSpot(player, team);
  const ball = match.ball;
  const ownGoal = defendGoal(team);
  const hasBall = match.possession === team.key;

  if (player.role === 'keeper') {
    // Track the ball along the goal line, stepping out when it comes close.
    const t = Math.max(0, Math.min(1, (ball.y - PITCH.y) / PITCH.height));
    const guardX = team.attackRight ? PITCH.x + 34 : PITCH.x + PITCH.width - 34;
    const distToBall = Math.abs(ball.x - ownGoal.x);
    // A shot flying at the keeper's goal: rush to where it will cross the line.
    const incoming = team.attackRight
      ? ball.vx < -120 && ball.x < PITCH.x + 460
      : ball.vx > 120 && ball.x > PITCH.x + PITCH.width - 460;
    if (incoming) {
      const goalX = team.attackRight ? PITCH.x : PITCH.x + PITCH.width;
      const timeToGoal = Math.abs((goalX - ball.x) / (ball.vx || 1));
      const predictedY = ball.y + ball.vy * timeToGoal;
      // A keeper reads the shot but never perfectly: the dive is off by up
      // to 60 units either way, so a well-placed corner beats them.
      const diveY = predictedY + (match.rng.next() - 0.5) * 120;
      return {
        x: guardX + (team.attackRight ? 1 : -1) * 44,
        y: Math.max(PITCH.y + 40, Math.min(PITCH.y + PITCH.height - 40, diveY)),
      };
    }
    return {
      x: guardX + (team.attackRight ? 1 : -1) * (distToBall < 300 ? 26 : 0),
      y: PITCH.y + 60 + t * (PITCH.height - 120),
    };
  }

  if (hasBall) {
    // Off the ball: push up and spread out so a pass has somewhere to go.
    const push = team.attackRight ? 90 : -90;
    const lane = player.slot % 2 === 0 ? -70 : 70;
    return { x: spot.x + push, y: spot.y + lane * 0.6 };
  }

  // Defending: the closest outfield player presses the carrier; the rest
  // fall back between the ball and their own goal.
  const mates = team.players.filter((p) => p.role !== 'keeper');
  const closest = mates.reduce((best, p) => (distance(p, ball) < distance(best, ball) ? p : best), mates[0]);
  if (player === closest) return { x: ball.x, y: ball.y };
  const midX = (ball.x + ownGoal.x) / 2;
  const midY = (ball.y + ownGoal.y) / 2;
  return { x: (spot.x + midX) / 2, y: (spot.y + midY) / 2 };
}

/** Move a player toward a point at up to `speed`, facing the way it goes. */
export function moveToward(player, target, speed, dt) {
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 2) return;
  const step = Math.min(dist, speed * dt);
  player.x += (dx / dist) * step;
  player.y += (dy / dist) * step;
  player.facing = Math.atan2(dy, dx);
}

/**
 * What the ball carrier does: dribble toward the opposing goal, shoot when
 * in range, or pass when a teammate is better placed and a defender is close.
 * Returns 'shoot' | 'pass' | null.
 */
export function carrierDecision(player, team, match, rng) {
  const oppGoal = attackGoal(team);
  const distGoal = distance(player, oppGoal);
  const tired = player.stamina < TIRED_BELOW;
  const pressers = (team === match.home ? match.away : match.home).players
    .filter((p) => distance(p, player) < 90).length;

  if (distGoal < 200) return 'shoot';
  if (distGoal < 320 && (rng.next() < 0.5 || pressers > 0)) return 'shoot';
  if (pressers >= 2 && rng.next() < 0.5) return 'pass';
  if (distGoal < 170) return 'shoot';
  if (pressers > 0 && distGoal < 420 && rng.next() < 0.3) return 'shoot';
  if (tired && distGoal < 380 && rng.next() < 0.25) return 'shoot';
  return null;
}

/** Shoot at the opposing goal, aiming for a corner, with tired legs less true. */
export function shootAtGoal(player, team, match, rng) {
  const oppGoal = attackGoal(team);
  const corner = rng.next() < 0.5 ? -0.7 : 0.7;
  const aimY = oppGoal.y + corner * 48;
  const base = angleTo(player, { x: oppGoal.x, y: aimY });
  const tired = player.stamina < TIRED_BELOW;
  const spread = SHOT_SPREAD * (tired ? 2.2 : 1) * (rng.next() - 0.5) * 2;
  kickBall(match.ball, player, base + spread, SHOT_SPEED * (tired ? 0.85 : 1));
  match.possession = null;
  match.lastTouch = team.key;
}

/** Pass to the teammate in the best space ahead of the carrier. */
export function passToTeammate(player, team, match, rng) {
  const mates = team.players.filter((p) => p !== player && p.role !== 'keeper');
  if (mates.length === 0) return false;
  const oppGoal = attackGoal(team);
  const ahead = team.attackRight ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const forward = (mate.x - player.x) * ahead;
    const openness = nearestOpponentDistance(mate, match, team);
    const score = forward * 0.6 + openness * 1.4 + rng.next() * 30;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (!best) return false;
  const target = {
    x: best.x + (oppGoal.x - best.x) * 0.05,
    y: best.y,
  };
  kickBall(match.ball, player, angleTo(player, target), PASS_SPEED);
  match.possession = null;
  match.lastTouch = team.key;
  return true;
}

function nearestOpponentDistance(player, match, team) {
  const foes = team === match.home ? match.away.players : match.home.players;
  return Math.min(...foes.map((f) => distance(f, player)));
}

/** Keeper speed: a keeper rushes out faster than an outfield player walks. */
export function playerSpeed(player, sprinting) {
  const tired = player.stamina < TIRED_BELOW;
  const base = player.role === 'keeper' ? GK_SPEED : AI_SPEED;
  if (!sprinting) return base * (tired ? 0.8 : 1);
  return base * 1.35 * (tired ? 0.75 : 1);
}
