// Frostline Ridge — synthesised WebAudio sounds, no audio files.
// Every sound is built from oscillators and filtered noise at call time, so
// the game ships zero audio assets and never touches the network.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let windNodes = null;

  function ensure() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    const ac = ensure();
    if (!ac || muted) return;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ac.currentTime + dur);
    g.gain.setValueAtTime(vol, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    o.connect(g).connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + dur + 0.02);
  }

  function noiseBurst(dur, vol, filterFreq) {
    const ac = ensure();
    if (!ac || muted) return;
    const len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = filterFreq;
    const g = ac.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(ac.destination);
    src.start();
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    pickup() { tone(660, 0.12, 'sine', 0.16, 990); },
    chop() { noiseBurst(0.09, 0.25, 900); tone(140, 0.08, 'square', 0.08, 90); },
    build() { tone(220, 0.18, 'triangle', 0.18, 330); noiseBurst(0.12, 0.12, 500); },
    eat() { tone(520, 0.1, 'sine', 0.14, 700); tone(780, 0.12, 'sine', 0.1, 900); },
    hurt() { tone(180, 0.25, 'sawtooth', 0.2, 70); },
    swing() { noiseBurst(0.14, 0.14, 2400); },
    wolfHit() { tone(320, 0.2, 'square', 0.16, 120); },
    howl() { tone(420, 1.1, 'sine', 0.1, 640); tone(630, 0.9, 'sine', 0.06, 840); },
    dawn() { tone(392, 0.4, 'triangle', 0.14); tone(523, 0.5, 'triangle', 0.14); tone(659, 0.6, 'triangle', 0.12); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle', 0.16), i * 160)); },
    lose() { [330, 262, 196, 131].forEach((f, i) => setTimeout(() => tone(f, 0.55, 'triangle', 0.15), i * 200)); },
    // Looping wind bed, quieter by day, louder in a whiteout night.
    startWind() {
      const ac = ensure();
      if (!ac || windNodes) return;
      const len = ac.sampleRate * 2;
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { last = (last + (Math.random() * 2 - 1) * 0.02) * 0.98; d[i] = last * 3; }
      const src = ac.createBufferSource();
      src.buffer = buf; src.loop = true;
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.6;
      const g = ac.createGain(); g.gain.value = 0.05;
      src.connect(f).connect(g).connect(ac.destination);
      src.start();
      windNodes = { src, gain: g };
    },
    setWind(level) { if (windNodes) windNodes.gain.gain.value = 0.02 + level * 0.09; },
  };
}
