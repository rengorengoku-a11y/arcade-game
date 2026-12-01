// Sound with no assets: short WebAudio blips synthesized in code. Every effect is one
// oscillator swept in pitch with a quick fade, so the game needs no sound files and
// stays silent until the player first interacts (browsers block audio before that).

export function createAudio() {
  let context = null;
  let enabled = true;

  function ensure() {
    if (context !== null) return context;
    try {
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      context = Ctor ? new Ctor() : null;
    } catch {
      context = null;
    }
    return context;
  }

  /** Unlock audio on the first gesture; call from any input handler. */
  function unlock() {
    const ctx = ensure();
    if (ctx !== null && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function blip(from, to, seconds, type, gainValue) {
    if (!enabled) return;
    const ctx = ensure();
    if (ctx === null) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), now + seconds);
    gain.gain.setValueAtTime(gainValue, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  return {
    unlock,
    toggle() {
      enabled = !enabled;
      return enabled;
    },
    shoot() { blip(880, 320, 0.09, 'square', 0.05); },
    kill() { blip(220, 40, 0.22, 'sawtooth', 0.09); },
    shard() { blip(660, 1320, 0.08, 'sine', 0.06); },
    power() { blip(440, 880, 0.16, 'triangle', 0.08); },
    hit() { blip(180, 50, 0.3, 'sawtooth', 0.12); },
    wave() { blip(330, 990, 0.28, 'triangle', 0.08); },
    over() { blip(320, 60, 0.7, 'sawtooth', 0.1); },
  };
}
