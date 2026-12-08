// Boot and the one loop: input is read every frame, the match advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=cover|goal|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, MATCH_SECONDS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createMatch, EVENT_FULL_TIME, EVENT_GOAL, EVENT_KICK, EVENT_TACKLE, stepMatch } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const match = createMatch(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

// A stand-in input for screenshot scenes: the autopilot steers through it.
function shotInput() {
  let dir = { x: 0, y: 0 };
  return {
    mouse: { x: 0, y: 0, inside: false },
    direction: () => dir,
    isSprinting: () => false,
    takeActions: () => 0,
    setDirection(next) {
      dir = next;
    },
  };
}

function runShot(name) {
  const scene = stageShot(name, match, shotInput());
  let painted = 0;
  function paint() {
    renderer.draw(match, scene.screen, scene.best, 1.2, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const demoInput = shotInput();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let prevBall = null;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    match.score.home = 0;
    match.score.away = 0;
    match.clock = MATCH_SECONDS;
    match.stats.home.shots = 0;
    match.stats.away.shots = 0;
    match.stats.home.passes = 0;
    match.stats.away.passes = 0;
    match.log = [];
    const fresh = createMatch(createRandom(Math.floor(Math.random() * 4294967296)));
    match.home = fresh.home;
    match.away = fresh.away;
    match.ball = fresh.ball;
    match.possession = fresh.possession;
    match.controlled = fresh.controlled;
    match.phase = fresh.phase;
    match.phaseTime = fresh.phaseTime;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Harbor Lights kick off. Two minutes on the clock.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.whistle(3);
    const margin = match.score.home - match.score.away;
    if (margin > best) {
      best = margin;
      saveBest(best);
    }
    announce(`Full time. Harbor Lights ${match.score.home}, Cliff Rovers ${match.score.away}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_GOAL) {
      audio.goalCheer();
      audio.whistle(1);
      announce(`Goal! ${match.score.home} - ${match.score.away}.`);
    } else if (events & EVENT_FULL_TIME) {
      endGame();
    } else if (events & EVENT_TACKLE) {
      audio.tackle();
    } else if (events & EVENT_KICK) {
      audio.kick();
    }
  }

  function handleActions(actions) {
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) return;
    prevBall = { x: match.ball.x, y: match.ball.y };
    const events = stepMatch(match, input, actions);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // One read of the action queue per frame: the first step of the frame
    // gets the presses, later steps in the same frame get none.
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_TITLE) {
      // Idle attract mode: the two teams knock the ball about behind the
      // title, the demo input steering the controlled player at the ball.
      if (match.phase === 'play') {
        const controlled = match.controlled;
        if (controlled) {
          const dx = match.ball.x - controlled.x;
          const dy = match.ball.y - controlled.y;
          const dist = Math.hypot(dx, dy);
          demoInput.setDirection(dist > 4 ? { x: dx / dist, y: dy / dist } : { x: 0, y: 0 });
        }
        prevBall = { x: match.ball.x, y: match.ball.y };
        stepMatch(match, demoInput, 0);
      } else if (match.phase === 'celebrate' || match.phase === 'fulltime') {
        const fresh = createMatch(createRandom(seed + 7));
        match.home = fresh.home;
        match.away = fresh.away;
        match.ball = fresh.ball;
        match.possession = fresh.possession;
        match.controlled = fresh.controlled;
        match.phase = fresh.phase;
        match.phaseTime = fresh.phaseTime;
      }
    } else if (screen === SCREEN_PLAY) {
      let firstStep = true;
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step(firstStep ? actions : 0);
        firstStep = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(match, screen, best, now / 1000, prevBall);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Harbor Lights Soccer. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
