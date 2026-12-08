// Synthesised sound: every effect is built from oscillators and filtered
// noise, so the game ships no audio files and makes no network request.
// The context is created lazily on the first user gesture.
export function createAudio() {
  let context = null;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      return null;
    }
    return context;
  }

  function tone(freq, duration, type, gainValue, slideTo) {
    const ctx = ensure();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
      gain.gain.setValueAtTime(gainValue, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {
      // Sound is garnish; a blocked context never stops the game.
    }
  }

  function noise(duration, gainValue, filterFreq) {
    const ctx = ensure();
    if (!ctx) return;
    try {
      const length = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq;
      const gain = ctx.createGain();
      gain.gain.value = gainValue;
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start();
    } catch {
      // See tone(): sound never blocks play.
    }
  }

  return {
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    kick() {
      tone(140, 0.09, 'sine', 0.25, 60);
      noise(0.05, 0.12, 900);
    },
    pass() {
      tone(320, 0.07, 'triangle', 0.14, 240);
    },
    bounce() {
      tone(90, 0.05, 'sine', 0.12, 70);
    },
    whistle(blasts) {
      for (let i = 0; i < blasts; i += 1) {
        setTimeout(() => tone(2350, 0.22, 'square', 0.07), i * 260);
      }
    },
    goalCheer() {
      noise(1.4, 0.22, 1100);
      tone(523, 0.5, 'triangle', 0.12, 784);
      setTimeout(() => tone(659, 0.5, 'triangle', 0.12, 988), 120);
    },
    tackle() {
      noise(0.08, 0.15, 500);
    },
  };
}
