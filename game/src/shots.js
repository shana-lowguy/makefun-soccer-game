// Fixed scenes for the entry's screenshots (?shot=cover|goal|end&seed=1).
// Each one sets the match to a real, reachable state through the same public
// functions a live match uses (scoreGoal, endMatch, resetKickoff), then
// places the players where a real rally would have them, so every frame is
// a render of the game's own code, not a mock-up.
import { FORMATION, PITCH } from './config.js';
import { endMatch, scoreGoal, stepMatch } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

/** Run the match forward a few seconds with a simple autopilot so the
 *  players and the ball sit where a real rally leaves them. */
function rally(match, seconds, input) {
  const steps = Math.floor(seconds / (1 / 60));
  for (let i = 0; i < steps; i += 1) {
    // Autopilot: steer the controlled player at the ball.
    const controlled = match.controlled;
    if (controlled && input) {
      const dx = match.ball.x - controlled.x;
      const dy = match.ball.y - controlled.y;
      const dist = Math.hypot(dx, dy);
      input.setDirection(dist > 4 ? { x: dx / dist, y: dy / dist } : { x: 0, y: 0 });
    }
    stepMatch(match, input, 0);
    if (match.phase === 'celebrate' || match.phase === 'fulltime') break;
  }
  if (input) input.setDirection({ x: 0, y: 0 });
}

/** Set `match` to the named scene and return the screen to draw over it. */
export function stageShot(name, match, input) {
  if (name === 'goal') {
    rally(match, 18, input);
    // The home striker finishes from close range, through the real path.
    const striker = match.home.players[4];
    striker.x = PITCH.x + PITCH.width - 190;
    striker.y = PITCH.y + PITCH.height / 2 - 30;
    match.ball.x = PITCH.x + PITCH.width - 60;
    match.ball.y = PITCH.y + PITCH.height / 2 + 10;
    match.ball.vx = 300;
    match.ball.vy = 40;
    match.phase = 'play';
    match.score.home = 1;
    match.score.away = 1;
    match.clock = 74;
    match.stats.home.shots = 6;
    match.stats.away.shots = 4;
    match.stats.home.passes = 11;
    match.stats.away.passes = 9;
    scoreGoal(match, 'home'); // 2-1, celebration starts
    match.phaseTime = 2.6; // mid-celebration, crowd bouncing
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    rally(match, 30, input);
    match.score.home = 3;
    match.score.away = 2;
    match.clock = 0;
    match.stats.home.shots = 9;
    match.stats.away.shots = 7;
    match.stats.home.passes = 18;
    match.stats.away.passes = 15;
    endMatch(match);
    return { screen: SCREEN_OVER, best: 1 };
  }
  // Cover: mid-match, 1-0, ball at the home striker's feet on the attack.
  // The rally leaves the players where a real rally would; then they are
  // set back to their formation shape so both halves of the pitch read.
  rally(match, 24, input);
  for (const team of [match.home, match.away]) {
    for (const player of team.players) {
      const spot = FORMATION[player.slot];
      const fx = team.attackRight ? spot.x : 1 - spot.x;
      player.x = PITCH.x + fx * PITCH.width;
      player.y = PITCH.y + spot.y * PITCH.height;
      player.facing = team.attackRight ? 0 : Math.PI;
    }
  }
  match.score.home = 1;
  match.score.away = 0;
  match.clock = 83;
  match.phase = 'play';
  match.stats.home.shots = 4;
  match.stats.away.shots = 3;
  match.stats.home.passes = 8;
  match.stats.away.passes = 7;
  const striker = match.home.players[4];
  striker.x = PITCH.x + PITCH.width * 0.62;
  striker.y = PITCH.y + PITCH.height * 0.42;
  striker.facing = -0.3;
  // Two Rovers close in on the striker, as a real press would.
  const presser = match.away.players[1];
  presser.x = striker.x + 110;
  presser.y = striker.y - 95;
  const presser2 = match.away.players[3];
  presser2.x = striker.x + 150;
  presser2.y = striker.y + 120;
  match.ball.x = striker.x + 26;
  match.ball.y = striker.y - 8;
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.possession = 'home';
  match.controlled = striker;
  return { screen: SCREEN_PLAY, best: 0 };
}
