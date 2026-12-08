// Ball and body physics: friction, wall bounces, goal detection and the
// simple circle collisions that keep players out of each other and the ball
// honest. Pure functions over plain state, so the game and the screenshot
// scenes step the same code.
import {
  BALL_FRICTION, BALL_RADIUS, BALL_STOP, GOAL, PITCH, PLAYER_RADIUS,
} from './config.js';

export const EVENT_NONE = 0;
export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_BOUNCE = 4;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** Move the ball one step; returns events (goal / wall bounce). */
export function stepBall(ball, dt) {
  let events = EVENT_NONE;
  const decay = Math.exp(-BALL_FRICTION * dt);
  ball.vx *= decay;
  ball.vy *= decay;
  if (Math.hypot(ball.vx, ball.vy) < BALL_STOP) {
    ball.vx = 0;
    ball.vy = 0;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  const top = PITCH.y + BALL_RADIUS;
  const bottom = PITCH.y + PITCH.height - BALL_RADIUS;
  const left = PITCH.x + BALL_RADIUS;
  const right = PITCH.x + PITCH.width - BALL_RADIUS;
  const goalTop = PITCH.y + PITCH.height / 2 - GOAL.halfHeight;
  const goalBottom = PITCH.y + PITCH.height / 2 + GOAL.halfHeight;

  if (ball.y < top || ball.y > bottom) {
    ball.y = clamp(ball.y, top, bottom);
    ball.vy = -ball.vy * 0.55;
    events |= EVENT_BOUNCE;
  }
  const inMouth = ball.y > goalTop && ball.y < goalBottom;
  if (ball.x < left) {
    if (inMouth && ball.vx < 0) return events | EVENT_GOAL_AWAY;
    ball.x = left;
    ball.vx = -ball.vx * 0.55;
    events |= EVENT_BOUNCE;
  } else if (ball.x > right) {
    if (inMouth && ball.vx > 0) return events | EVENT_GOAL_HOME;
    ball.x = right;
    ball.vx = -ball.vx * 0.55;
    events |= EVENT_BOUNCE;
  }
  return events;
}

/** Keep a player inside the pitch (keepers may step into their goal mouth). */
export function clampToPitch(player) {
  player.x = clamp(player.x, PITCH.x + PLAYER_RADIUS, PITCH.x + PITCH.width - PLAYER_RADIUS);
  player.y = clamp(player.y, PITCH.y + PLAYER_RADIUS, PITCH.y + PITCH.height - PLAYER_RADIUS);
}

/** Push two overlapping players apart so the pack never stacks on one spot. */
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = PLAYER_RADIUS * 2 - 2;
      if (dist > 0 && dist < min) {
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

/** A carrier dribbles: the ball sticks a short way ahead of the player. */
export function carryBall(ball, player) {
  const angle = player.facing;
  ball.x = player.x + Math.cos(angle) * (PLAYER_RADIUS + BALL_RADIUS + 2);
  ball.y = player.y + Math.sin(angle) * (PLAYER_RADIUS + BALL_RADIUS + 2);
  ball.vx = Math.cos(angle) * 40;
  ball.vy = Math.sin(angle) * 40;
}

/** Kick the ball from a player toward an angle at a speed. */
export function kickBall(ball, from, angle, speed) {
  ball.x = from.x + Math.cos(angle) * (PLAYER_RADIUS + BALL_RADIUS + 3);
  ball.y = from.y + Math.sin(angle) * (PLAYER_RADIUS + BALL_RADIUS + 3);
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
}

/** A fast ball that runs into a player's body is blocked: it bounces off
 *  with most of its pace lost. The carried ball sits 26 units from its
 *  carrier, so it never triggers this (the overlap band ends at 22). */
export function deflectBall(ball, player) {
  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  const dist = Math.hypot(dx, dy);
  const min = PLAYER_RADIUS + BALL_RADIUS - 5;
  if (dist >= min || dist === 0) return false;
  const nx = dx / dist;
  const ny = dy / dist;
  ball.x = player.x + nx * min;
  ball.y = player.y + ny * min;
  const dot = ball.vx * nx + ball.vy * ny;
  if (dot < 0) {
    ball.vx = (ball.vx - 2 * dot * nx) * 0.55;
    ball.vy = (ball.vy - 2 * dot * ny) * 0.55;
  }
  return true;
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function angleTo(from, to) {
  return Math.atan2(to.y - from.y, to.x - from.x);
}
