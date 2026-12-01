// Frostline Ridge — day/night cycle and mountain weather.
// One clock drives the whole rhythm: day for gathering, dusk as the warning,
// night for wolves and cold, dawn as the reward. Phases and light levels are
// pure functions of elapsed time, so staged screenshots can pick any moment.
import { CONFIG } from './config.js';
import { clamp, lerp } from './random.js';

export const PHASES = ['dawn', 'day', 'dusk', 'night'];

export function createDayNight() {
  const state = {
    day: 1,
    time: 0.32, // fraction of the day, 0 = dawn. Start mid-morning.
    phase: 'day',
    whiteout: 0, // 0..1 blizzard strength, grows at night
    aurora: 0, // 0..1 aurora shimmer, night only
  };

  function phaseAt(t) {
    if (t < 0.08) return 'dawn';
    if (t < 0.62) return 'day';
    if (t < 0.74) return 'dusk';
    return 'night';
  }

  // 0 = pitch dark, 1 = full daylight. Dusk sits in between on purpose:
  // the cover frame reads as day AND night at once.
  function lightAt(t) {
    if (t < 0.08) return lerp(0.25, 0.9, t / 0.08);
    if (t < 0.62) return 1;
    if (t < 0.74) return lerp(1, 0.22, (t - 0.62) / 0.12);
    if (t < 0.92) return 0.22;
    return lerp(0.22, 0.25, (t - 0.92) / 0.08);
  }

  function update(dt, onDawn, onDusk) {
    const prevPhase = state.phase;
    state.time += dt / CONFIG.dayLengthSec;
    if (state.time >= 1) {
      state.time -= 1;
      state.day += 1;
      if (onDawn) onDawn(state.day);
    }
    state.phase = phaseAt(state.time);
    if (state.phase !== prevPhase) {
      if (state.phase === 'dusk' && onDusk) onDusk(state.day);
      if (state.phase === 'dawn' && onDawn) onDawn(state.day);
    }
    const targetWhiteout = state.phase === 'night' ? 0.55 : state.phase === 'dusk' ? 0.15 : 0.05;
    state.whiteout = lerp(state.whiteout, targetWhiteout, dt * 0.25);
    state.aurora = state.phase === 'night' ? lerp(state.aurora, 0.8, dt * 0.1) : lerp(state.aurora, 0, dt * 0.2);
  }

  return {
    state,
    update,
    phaseAt,
    lightAt,
    light() { return lightAt(state.time); },
    isNight() { return state.phase === 'night'; },
    isDay() { return state.phase === 'day' || state.phase === 'dawn'; },
    // Sun and moon positions on the sky arc, for the render and the HUD dial.
    sunPos() {
      const t = clamp((state.time - 0.08) / 0.66, 0, 1);
      return { x: 0.08 + t * 0.84, y: 0.62 - Math.sin(t * Math.PI) * 0.42 };
    },
    moonPos() {
      const t = clamp((state.time - 0.74) / 0.26, 0, 1);
      return { x: 0.1 + t * 0.8, y: 0.58 - Math.sin(t * Math.PI) * 0.36 };
    },
    label() {
      const cap = state.phase[0].toUpperCase() + state.phase.slice(1);
      return `Day ${state.day} — ${cap}`;
    },
    setTime(day, time) { state.day = day; state.time = time; state.phase = phaseAt(time); },
  };
}
