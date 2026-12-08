// The match itself: teams, players, the ball, the clock, goals, stamina
// and possession. One fixed-step function advances everything; the renderer
// only reads this state, and the screenshot scenes set it through the same
// public functions a real match uses.
import {
  BALL_RADIUS, DRIBBLE_PUSH, FORMATION, GOAL_CELEBRATION_SECONDS, KICKOFF_PAUSE_SECONDS,
  MATCH_SECONDS, PASS_SPEED, PLAYER_RADIUS, PITCH, SHOT_SPEED, SHOT_SPREAD, SPRINT_DRAIN,
  SPRINT_SPEED, STAMINA_MAX, STAMINA_REGEN, STEP, TACKLE_COOLDOWN, TACKLE_RADIUS, TEAMS,
  TIRED_BELOW, WALK_SPEED,
} from './config.js';
import { angleTo, carryBall, clampToPitch, deflectBall, distance, EVENT_BOUNCE, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, kickBall, separatePlayers, stepBall } from './physics.js';
import { ACTION_PASS, ACTION_SHOOT, ACTION_SWITCH } from './input.js';
import { carrierDecision, desiredPosition, moveToward, passToTeammate, playerSpeed, shootAtGoal } from './ai.js';

export const EVENT_NONE = 0;
export const EVENT_GOAL = 1;
export const EVENT_FULL_TIME = 2;
export const EVENT_TACKLE = 4;
export const EVENT_KICK = 8;

function makePlayer(teamKey, slot, rng) {
  const spot = FORMATION[slot];
  return {
    team: teamKey,
    slot,
    role: spot.role,
    number: slot + 1,
    x: 0,
    y: 0,
    facing: 0,
    stamina: STAMINA_MAX,
    tackleCooldown: 0,
    decideAt: rng.range(0, 0.4),
  };
}

function makeTeam(key) {
  const team = { ...TEAMS[key], players: [] };
  return team;
}

function placeTeam(team, rng) {
  for (const player of team.players) {
    const spot = FORMATION[player.slot];
    const fx = team.attackRight ? spot.x : 1 - spot.x;
    player.x = PITCH.x + fx * PITCH.width;
    player.y = PITCH.y + spot.y * PITCH.height + rng.range(-8, 8);
    player.facing = team.attackRight ? 0 : Math.PI;
    player.stamina = STAMINA_MAX;
  }
}

export function createMatch(rng) {
  const match = {
    rng,
    home: makeTeam('home'),
    away: makeTeam('away'),
    ball: { x: 0, y: 0, vx: 0, vy: 0 },
    score: { home: 0, away: 0 },
    clock: MATCH_SECONDS,
    phase: 'kickoff', // kickoff | play | celebrate | fulltime
    phaseTime: KICKOFF_PAUSE_SECONDS,
    possession: 'home',
    lastTouch: 'home',
    controlled: null,
    scorer: null,
    stats: { home: { shots: 0, passes: 0 }, away: { shots: 0, passes: 0 } },
    log: [],
  };
  for (const team of [match.home, match.away]) {
    for (let slot = 0; slot < FORMATION.length; slot += 1) {
      team.players.push(makePlayer(team.key, slot, rng));
    }
  }
  match.controlled = match.home.players[4]; // the home striker starts on the ball
  resetKickoff(match, 'home');
  return match;
}

export function resetKickoff(match, teamKey) {
  placeTeam(match.home, match.rng);
  placeTeam(match.away, match.rng);
  const taker = (teamKey === 'home' ? match.home : match.away).players[4];
  match.ball.x = PITCH.x + PITCH.width / 2;
  match.ball.y = PITCH.y + PITCH.height / 2;
  match.ball.vx = 0;
  match.ball.vy = 0;
  taker.x = match.ball.x - (teamKey === 'home' ? 26 : -26);
  taker.y = match.ball.y;
  taker.facing = teamKey === 'home' ? 0 : Math.PI;
  match.possession = teamKey;
  match.lastTouch = teamKey;
  match.controlled = teamKey === 'home' ? taker : match.home.players[4];
  match.phase = 'kickoff';
  match.phaseTime = KICKOFF_PAUSE_SECONDS;
}

/** A goal through the real path: score, celebration, then a kickoff. */
export function scoreGoal(match, teamKey) {
  match.score[teamKey] += 1;
  match.scorer = teamKey;
  match.phase = 'celebrate';
  match.phaseTime = GOAL_CELEBRATION_SECONDS;
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.possession = null;
  match.log.unshift(`${teamKey === 'home' ? 'Harbor Lights' : 'Cliff Rovers'} score — ${match.score.home}–${match.score.away}`);
  match.log = match.log.slice(0, 4);
}

export function endMatch(match) {
  match.phase = 'fulltime';
  match.phaseTime = 0;
  match.possession = null;
}

export function winner(match) {
  if (match.score.home > match.score.away) return 'home';
  if (match.score.away > match.score.home) return 'away';
  return 'draw';
}

function nearestToBall(team, ball) {
  return team.players.reduce((best, p) => (distance(p, ball) < distance(best, ball) ? p : best), team.players[0]);
}

/** The human's pass: toward the mouse when it is on the pitch, else ahead. */
export function humanPass(match, mouse) {
  const player = match.controlled;
  if (!player || match.possession !== 'home') return false;
  const team = match.home;
  if (mouse && mouse.inside && mouse.x > PITCH.x && mouse.x < PITCH.x + PITCH.width
    && mouse.y > PITCH.y && mouse.y < PITCH.y + PITCH.height) {
    // Pass toward the click: pick the teammate nearest that point.
    const mates = team.players.filter((p) => p !== player && p.role !== 'keeper');
    const target = mates.reduce((best, p) => (distance(p, mouse) < distance(best, mouse) ? p : best), mates[0]);
    if (target) {
      kickBall(match.ball, player, angleTo(player, target), PASS_SPEED);
      match.possession = null;
      match.lastTouch = 'home';
      match.stats.home.passes += 1;
      return true;
    }
  }
  const ok = passToTeammate(player, team, match, match.rng);
  if (ok) match.stats.home.passes += 1;
  return ok;
}

/** The human's shot: at the goal mouth, steered by where the mouse points. */
export function humanShoot(match, mouse) {
  const player = match.controlled;
  if (!player || match.possession !== 'home') return false;
  const goalX = PITCH.x + PITCH.width;
  const goalTop = PITCH.y + PITCH.height / 2 - 40;
  const goalBottom = PITCH.y + PITCH.height / 2 + 40;
  let aimY = PITCH.y + PITCH.height / 2;
  if (mouse && mouse.inside) {
    aimY = Math.max(goalTop, Math.min(goalBottom, mouse.y));
  }
  const tired = player.stamina < TIRED_BELOW;
  const spread = SHOT_SPREAD * (tired ? 2.2 : 1) * (match.rng.next() - 0.5) * 2;
  const angle = Math.atan2(aimY - player.y, goalX - player.x) + spread;
  kickBall(match.ball, player, angle, SHOT_SPEED * (tired ? 0.85 : 1));
  match.possession = null;
  match.lastTouch = 'home';
  match.stats.home.shots += 1;
  return true;
}

function switchControl(match) {
  if (match.possession === 'home') {
    const carrier = nearestToBall(match.home, match.ball);
    match.controlled = carrier.role === 'keeper' ? match.home.players[4] : carrier;
  } else {
    match.controlled = nearestToBall(match.home, match.ball);
  }
}

/** One fixed step of the match. Returns events for sound and announcements. */
export function stepMatch(match, input, actions) {
  let events = EVENT_NONE;
  const dt = STEP;

  if (match.phase === 'fulltime') return events;
  if (match.phase === 'celebrate') {
    match.phaseTime -= dt;
    stepBall(match.ball, dt);
    if (match.phaseTime <= 0) resetKickoff(match, match.scorer === 'home' ? 'away' : 'home');
    return events;
  }
  if (match.phase === 'kickoff') {
    match.phaseTime -= dt;
    if (match.phaseTime <= 0) match.phase = 'play';
    return events;
  }

  // The clock runs only while the ball is in play.
  match.clock -= dt;
  if (match.clock <= 0) {
    match.clock = 0;
    endMatch(match);
    return events | EVENT_FULL_TIME;
  }

  const controlled = match.controlled;
  const hasBall = match.possession === 'home';

  // --- human actions -------------------------------------------------
  if (actions && hasBall) {
    if (actions & ACTION_PASS) { // pass
      if (humanPass(match, input ? input.mouse : null)) events |= EVENT_KICK;
    } else if (actions & ACTION_SHOOT) { // shoot
      if (humanShoot(match, input ? input.mouse : null)) events |= EVENT_KICK;
    }
  }
  if (actions && actions & ACTION_SWITCH) switchControl(match);

  // --- move the controlled player ------------------------------------
  const move = input ? input.direction() : { x: 0, y: 0 };
  const sprinting = input ? input.isSprinting() : false;
  if (controlled) {
    const tired = controlled.stamina < TIRED_BELOW;
    const speed = sprinting
      ? SPRINT_SPEED * (tired ? 0.7 : 1)
      : WALK_SPEED * (tired ? 0.8 : 1);
    controlled.x += move.x * speed * dt;
    controlled.y += move.y * speed * dt;
    if (move.x !== 0 || move.y !== 0) controlled.facing = Math.atan2(move.y, move.x);
    if (sprinting && (move.x !== 0 || move.y !== 0)) {
      controlled.stamina = Math.max(0, controlled.stamina - SPRINT_DRAIN * dt);
    }
    clampToPitch(controlled);
  }

  // --- AI: every other player ----------------------------------------
  for (const team of [match.home, match.away]) {
    for (const player of team.players) {
      if (player === controlled) continue;
      player.tackleCooldown = Math.max(0, player.tackleCooldown - dt);
      const isCarrier = match.possession === team.key
        && distance(player, match.ball) < PLAYER_RADIUS + BALL_RADIUS + 6;
      if (isCarrier && player.role === 'keeper') {
        // A keeper who gathers the ball distributes it at once, never dribbles.
        if (passToTeammate(player, team, match, match.rng)) {
          match.stats[team.key].passes += 1;
          events |= EVENT_KICK;
        }
      } else if (isCarrier) {
        // Dribble up the pitch; sidestep a presser who gets too close so a
        // one-on-one can be beaten instead of always ending in a tackle.
        // Decide to shoot or pass on a short timer.
        const oppGoal = team.attackRight
          ? { x: PITCH.x + PITCH.width, y: PITCH.y + PITCH.height / 2 }
          : { x: PITCH.x, y: PITCH.y + PITCH.height / 2 };
        let dirX = oppGoal.x - player.x;
        let dirY = oppGoal.y - player.y;
        const dirLen = Math.hypot(dirX, dirY) || 1;
        dirX /= dirLen;
        dirY /= dirLen;
        const foes = team === match.home ? match.away.players : match.home.players;
        let nearestFoe = null;
        let nearestDist = Infinity;
        for (const foe of foes) {
          const d = distance(player, foe);
          if (d < nearestDist) {
            nearestDist = d;
            nearestFoe = foe;
          }
        }
        if (nearestFoe && nearestDist < 130) {
          // Sidestep around the presser: move perpendicular to the goal
          // direction, on the side away from the presser — never straight
          // back, or the carrier stalls against a keeper in the way.
          let perpX = -dirY;
          let perpY = dirX;
          const awayX = player.x - nearestFoe.x;
          const awayY = player.y - nearestFoe.y;
          if (perpX * awayX + perpY * awayY < 0) {
            perpX = -perpX;
            perpY = -perpY;
          }
          dirX = (dirX + perpX * 1.3) / 2;
          dirY = (dirY + perpY * 1.3) / 2;
          const blended = Math.hypot(dirX, dirY) || 1;
          dirX /= blended;
          dirY /= blended;
        }
        const dir = Math.atan2(dirY, dirX);
        const speed = playerSpeed(player, false) * 1.12;
        player.x += Math.cos(dir) * speed * dt;
        player.y += Math.sin(dir) * speed * dt;
        player.facing = dir;
        player.decideAt -= dt;
        if (player.decideAt <= 0) {
          player.decideAt = 0.45;
          const decision = carrierDecision(player, team, match, match.rng);
          if (decision === 'shoot') {
            shootAtGoal(player, team, match, match.rng);
            match.stats[team.key].shots += 1;
            events |= EVENT_KICK;
          } else if (decision === 'pass') {
            if (passToTeammate(player, team, match, match.rng)) {
              match.stats[team.key].passes += 1;
              events |= EVENT_KICK;
            }
          }
        }
      } else {
        const target = desiredPosition(player, team, match);
        let speed = playerSpeed(player, false);
        // A keeper rushes when the ball is in the danger zone by its goal.
        if (player.role === 'keeper') {
          const ownGoalX = team.attackRight ? PITCH.x : PITCH.x + PITCH.width;
          if (Math.abs(match.ball.x - ownGoalX) < 460) speed *= 1.25;
        }
        moveToward(player, target, speed, dt);
      }
      clampToPitch(player);
      if (!sprinting || player !== controlled) {
        player.stamina = Math.min(STAMINA_MAX, player.stamina + STAMINA_REGEN * dt);
      }
    }
  }

  // --- tackles: a defender close to the carrier can win the ball -----
  if (match.possession) {
    const carrierTeam = match.possession === 'home' ? match.home : match.away;
    const defendingTeam = carrierTeam === match.home ? match.away : match.home;
    const carrier = nearestToBall(carrierTeam, match.ball);
    if (distance(carrier, match.ball) <= PLAYER_RADIUS + BALL_RADIUS + 8) {
      for (const foe of defendingTeam.players) {
        if (foe.tackleCooldown > 0) continue;
        // A keeper smothers a carrier at close range; outfield tackles are weaker.
        const radius = foe.role === 'keeper' ? 44 : TACKLE_RADIUS;
        const chance = foe.role === 'keeper' ? 0.09 : 0.035;
        if (distance(foe, carrier) < radius && match.rng.next() < chance) {
          foe.tackleCooldown = TACKLE_COOLDOWN;
          match.possession = foe.team;
          match.lastTouch = foe.team;
          match.ball.vx = (match.rng.next() - 0.5) * 120;
          match.ball.vy = (match.rng.next() - 0.5) * 120;
          events |= EVENT_TACKLE;
          if (foe.team === 'home') switchControl(match);
          break;
        }
      }
    }
  }

  // --- the ball -------------------------------------------------------
  if (match.possession) {
    const carrierTeam = match.possession === 'home' ? match.home : match.away;
    const carrier = nearestToBall(carrierTeam, match.ball);
    if (distance(carrier, match.ball) < PLAYER_RADIUS + BALL_RADIUS + 10) {
      carryBall(match.ball, carrier);
    } else {
      match.possession = null;
    }
  }
  if (!match.possession) {
    // A loose ball can be picked up by whoever reaches it first.
    for (const team of [match.home, match.away]) {
      const near = nearestToBall(team, match.ball);
      if (distance(near, match.ball) < PLAYER_RADIUS + BALL_RADIUS + 4
        && Math.hypot(match.ball.vx, match.ball.vy) < DRIBBLE_PUSH + 120) {
        match.possession = team.key;
        match.lastTouch = team.key;
        if (team.key === 'home') match.controlled = near.role === 'keeper' ? match.home.players[4] : near;
        break;
      }
    }
  }
  const ballEvents = stepBall(match.ball, dt);
  if (ballEvents & EVENT_BOUNCE) events |= EVENT_KICK;
  if (ballEvents & EVENT_GOAL_HOME) {
    scoreGoal(match, 'home');
    return events | EVENT_GOAL;
  }
  if (ballEvents & EVENT_GOAL_AWAY) {
    scoreGoal(match, 'away');
    return events | EVENT_GOAL;
  }
  // A loose ball running into a body is blocked — this is how a keeper
  // saves a shot and how a defender blocks one.
  if (!match.possession) {
    let blocked = false;
    for (const team of [match.home, match.away]) {
      for (const player of team.players) {
        if (deflectBall(match.ball, player)) {
          match.lastTouch = player.team;
          events |= EVENT_KICK;
          blocked = true;
          break;
        }
      }
      if (blocked) break;
    }
  }

  separatePlayers([...match.home.players, ...match.away.players]);
  for (const team of [match.home, match.away]) {
    for (const player of team.players) clampToPitch(player);
  }
  return events;
}
