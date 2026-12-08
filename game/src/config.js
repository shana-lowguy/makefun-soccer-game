// Dimensions, teams, timings and tuning for Harbor Lights Soccer.
// Every number the rest of the game shares lives here so a tweak is one edit.
export const VIEW = { width: 1280, height: 720 };

// The pitch sits between the crowd stands; the HUD bar is above it.
export const PITCH = { x: 48, y: 118, width: 1184, height: 548 };
export const GOAL = { halfHeight: 62, depth: 26 };
export const BALL_RADIUS = 9;
export const PLAYER_RADIUS = 15;

export const STEP = 1 / 60;
export const MATCH_SECONDS = 120;
export const GOAL_CELEBRATION_SECONDS = 3;
export const KICKOFF_PAUSE_SECONDS = 1.2;

// Movement (pitch units per second).
export const WALK_SPEED = 205;
export const SPRINT_SPEED = 300;
export const AI_SPEED = 225;
export const GK_SPEED = 235;
export const BALL_FRICTION = 0.55; // per second, exponential decay of ball speed
export const BALL_STOP = 12;

// Shooting and passing.
export const PASS_SPEED = 430;
export const SHOT_SPEED = 580;
export const SHOT_SPREAD = 0.16; // radians of aim error, worse when tired
export const DRIBBLE_PUSH = 250; // ball speed while carried
export const TACKLE_RADIUS = 30;
export const TACKLE_COOLDOWN = 0.7;

// Stamina: 0..100. Sprint drains, everything else recovers.
export const STAMINA_MAX = 100;
export const SPRINT_DRAIN = 26;
export const STAMINA_REGEN = 11;
export const TIRED_BELOW = 30; // below this, speed and shot accuracy fall off

export const TEAMS = {
  home: {
    key: 'home',
    name: 'Harbor Lights',
    short: 'HAR',
    shirt: '#2f7de1',
    trim: '#ffffff',
    shorts: '#123a6b',
    attackRight: true,
  },
  away: {
    key: 'away',
    name: 'Cliff Rovers',
    short: 'CLI',
    shirt: '#d8443c',
    trim: '#ffd23f',
    shorts: '#5d1712',
    attackRight: false,
  },
};

// Formation spots (fractions of pitch width/height) for a 5-a-side side
// that attacks to the right; the away side mirrors them.
export const FORMATION = [
  { role: 'keeper', x: 0.04, y: 0.5 },
  { role: 'defender', x: 0.24, y: 0.28 },
  { role: 'defender', x: 0.24, y: 0.72 },
  { role: 'midfield', x: 0.48, y: 0.5 },
  { role: 'striker', x: 0.68, y: 0.5 },
];

export const BEST_KEY = 'harbor-lights-soccer-best';
