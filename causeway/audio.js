// Tiny synthesised sounds. The AudioContext is created on the first user gesture.
//
// audio = createAudio(isMuted)
//   audio.play(name)   one of the names in `sounds` below; the busy ones are rationed

export function createAudio(isMuted) {
  let ctx = null;
  let out = null;
  let noiseBuffer = null;
  let stale = false;
  let heard = {}; // when each sound last played, on the context's clock

  function build(Context) {
    // There are only sound effects here, so "ambient" lets them mix with the player's own music.
    // The price on iOS is that the ringer switch silences them; only "playback", which stops
    // the music, ignores the switch.
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'ambient';
    } catch {}
    ctx = new Context();
    noiseBuffer = null;
    // A new context's clock starts again at nought, so times kept from the old one would
    // silence every sound until the new clock caught up with them.
    heard = {};
    out = ctx.createGain();
    out.gain.value = 2.2;
    out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
  }

  // iOS starts audio only from a tap (touchend/click) or a key, never from a swipe, so keep trying
  // on every one until the context is running.
  function unlock() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context || isMuted()) return;
    // After a spell in the background the context is replaced on the next tap (not a swipe:
    // a context made during a swipe could not start).
    if (stale && navigator.userActivation?.isActive !== false) {
      ctx.close().catch(() => {});
      ctx = null;
      stale = false;
    }
    if (!ctx) build(Context);
    if (ctx.state === 'running') return;
    ctx.resume().catch(() => {});
    // Older iOS also wants a sound started inside the gesture.
    const silence = ctx.createBufferSource();
    silence.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    silence.connect(ctx.destination);
    silence.start();
  }
  // Muted, the game keeps no context and no session, so that other apps can play.
  function release() {
    if (!ctx) return;
    ctx.close().catch(() => {});
    ctx = null;
    stale = false;
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'auto';
    } catch {}
  }
  for (const type of ['pointerup', 'touchend', 'click', 'keydown']) {
    window.addEventListener(type, unlock, { capture: true, passive: true });
  }
  // iOS Safari can return from the background with a context that says it is running, and whose
  // clock advances, but which no longer reaches the speaker. Nothing in the page can detect that,
  // so pause on the way out, resume on the way back, and replace the context on the next real tap.
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) {
      ctx.suspend().catch(() => {});
      return;
    }
    stale = true;
    ctx.resume().catch(() => {});
  });

  function envelope(start, length, volume) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    gain.connect(out);
    return gain;
  }

  function tone(freq, { at = 0, length = 0.12, type = 'sine', volume = 0.14, slide = 1 } = {}) {
    const start = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(freq * slide, start + length);
    osc.connect(envelope(start, length, volume));
    osc.start(start);
    osc.stop(start + length + 0.02);
  }

  function noise({ length, volume, freq, slide = 1 }) {
    if (!noiseBuffer) {
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = noiseBuffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    const start = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, start);
    filter.frequency.exponentialRampToValueAtTime(freq * slide, start + length);
    source.connect(filter).connect(envelope(start, length, volume));
    source.start(start);
    source.stop(start + length + 0.02);
  }

  const sounds = {
    shoot: () => noise({ length: 0.04, volume: 0.025, freq: 2600, slide: 0.6 }),
    kill: () => tone(240 + Math.random() * 120, { length: 0.07, type: 'triangle', slide: 0.5, volume: 0.05 }),
    chip: () => tone(900 + Math.random() * 200, { length: 0.04, type: 'square', volume: 0.02 }),
    gain: () => {
      tone(784, { length: 0.08, type: 'triangle', volume: 0.08 });
      tone(1175, { at: 0.06, length: 0.14, type: 'triangle', volume: 0.08 });
    },
    pearls: () => [1568, 2093, 2637].forEach((f, i) => tone(f, { at: i * 0.05, length: 0.18, volume: 0.06 })),
    bite: () => {
      noise({ length: 0.12, volume: 0.16, freq: 300, slide: 0.4 });
      tone(120, { length: 0.14, type: 'sawtooth', slide: 0.5, volume: 0.08 });
    },
    guard: () => tone(1400, { length: 0.08, type: 'square', slide: 0.7, volume: 0.04 }),
    boom: () => noise({ length: 0.22, volume: 0.14, freq: 500, slide: 0.2 }),
    vault: () => {
      noise({ length: 0.4, volume: 0.24, freq: 1200, slide: 0.15 });
      [523, 659, 784, 1047].forEach((f, i) => tone(f, { at: 0.05 + i * 0.07, length: 0.2, type: 'triangle', volume: 0.09 }));
    },
    relic: () => [659, 880, 1109, 1319, 1760].forEach((f, i) => tone(f, { at: i * 0.06, length: 0.3, volume: 0.08 })),
    boss: () => {
      tone(98, { length: 0.9, type: 'sawtooth', slide: 0.7, volume: 0.16 });
      tone(147, { at: 0.25, length: 0.8, type: 'sawtooth', slide: 0.7, volume: 0.12 });
    },
    bossdown: () => {
      noise({ length: 0.6, volume: 0.26, freq: 700, slide: 0.1 });
      [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, { at: 0.1 + i * 0.09, length: 0.3, type: 'triangle', volume: 0.11 }));
    },
    clear: () => [523, 659, 784].forEach((f, i) => tone(f, { at: i * 0.09, length: 0.22, type: 'triangle', volume: 0.1 })),
    card: () => {
      tone(660, { length: 0.08, type: 'triangle', volume: 0.09 });
      tone(990, { at: 0.07, length: 0.16, type: 'triangle', volume: 0.09 });
    },
    buy: () => [880, 1319].forEach((f, i) => tone(f, { at: i * 0.07, length: 0.15, type: 'triangle', volume: 0.09 })),
    no: () => tone(160, { length: 0.12, type: 'square', volume: 0.05 }),
    rally: () => [392, 494, 587, 784].forEach((f, i) => tone(f, { at: i * 0.08, length: 0.35, type: 'sawtooth', volume: 0.08 })),
    over: () => {
      noise({ length: 0.5, volume: 0.2, freq: 600, slide: 0.15 });
      [392, 330, 262, 196].forEach((f, i) => tone(f, { at: i * 0.16, length: 0.4, type: 'triangle', volume: 0.13 }));
    },
  };

  // Seconds that must pass before a busy sound is heard again.
  const GAP = { shoot: 0.11, kill: 0.05, chip: 0.07, boom: 0.09, bite: 0.08, guard: 0.08, gain: 0.07 };
  return {
    // Call from the tap that turns sound on or off.
    sync() {
      if (isMuted()) release();
      else unlock();
    },
    play(name) {
      if (isMuted() || ctx?.state !== 'running' || !sounds[name]) return;
      const now = ctx.currentTime;
      if (now - (heard[name] ?? -1) < (GAP[name] ?? 0)) return;
      heard[name] = now;
      sounds[name]();
    },
  };
}
