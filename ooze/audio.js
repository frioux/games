// Small wet synthesised sounds. The AudioContext is created on the first user gesture.
//
// audio = createAudio(isMuted)
//   audio.play(name, size)   'spit', 'eat', 'bump', 'unlock', 'gulp', 'hurt', 'die', 'win', 'fail' or 'beat';
//                            `size` is the meal's radius as a share of the player's, for 'eat'

export function createAudio(isMuted) {
  let ctx = null;
  let out = null;
  let noiseBuffer = null;
  let stale = false;

  function build(Context) {
    // Without "playback", iOS mutes Web Audio when the ringer switch is off.
    // It is set afresh for every context so that a rebuild also renews the session.
    try {
      if (navigator.audioSession) {
        navigator.audioSession.type = 'auto';
        navigator.audioSession.type = 'playback';
      }
    } catch {}
    ctx = new Context();
    noiseBuffer = null;
    out = ctx.createGain();
    out.gain.value = 2.2;
    out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
  }

  // iOS starts audio only from a tap (touchend/click) or a key, never from a swipe, so keep trying
  // on every one until the context is running.
  function unlock() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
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

  function noise({ at = 0, length, volume, freq, slide, q = 1 }) {
    if (!noiseBuffer) {
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = noiseBuffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    const start = ctx.currentTime + at;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, start);
    filter.frequency.exponentialRampToValueAtTime(freq * slide, start + length);
    source.connect(filter).connect(envelope(start, length, volume));
    source.start(start, Math.random() * 0.4);
    source.stop(start + length + 0.02);
  }

  const sounds = {
    // A tiny squelch. It can come eight times a second, so it stays very quiet and never quite repeats.
    spit: () => {
      const vary = 0.8 + Math.random() * 0.45;
      noise({ length: 0.06, volume: 0.035, freq: 900 * vary, slide: 0.45, q: 4 });
      tone(210 * vary, { length: 0.05, volume: 0.018, slide: 0.6 });
    },
    // A gloopy rising pop, deeper for a bigger mouthful.
    eat: (size = 0.3) => {
      const pitch = 430 / (0.6 + size * 1.9);
      tone(pitch, { length: 0.11 + size * 0.1, slide: 2.3, volume: 0.1 + size * 0.06 });
      noise({ length: 0.07 + size * 0.08, volume: 0.06, freq: pitch * 2.5, slide: 1.8, q: 5 });
    },
    bump: () => {
      tone(110, { length: 0.14, slide: 0.55, volume: 0.17 });
      noise({ length: 0.07, volume: 0.07, freq: 240, slide: 0.6 });
    },
    unlock: () => {
      tone(784, { length: 0.14, type: 'triangle', volume: 0.08 });
      tone(1174.7, { at: 0.1, length: 0.3, type: 'triangle', volume: 0.08 });
    },
    gulp: () => tone(300, { length: 0.07, slide: 0.55, volume: 0.04 }),
    hurt: () => {
      noise({ length: 0.2, volume: 0.18, freq: 2200, slide: 0.3, q: 3 });
      tone(240, { length: 0.22, type: 'square', slide: 0.4, volume: 0.07 });
    },
    fail: () => [392, 311.1, 233.1].forEach((f, i) => tone(f, { at: i * 0.17, length: 0.4, type: 'triangle', volume: 0.09 })),
    die: () => {
      noise({ length: 0.32, volume: 0.22, freq: 1500, slide: 0.15, q: 2 });
      noise({ at: 0.09, length: 0.18, volume: 0.14, freq: 500, slide: 0.4, q: 6 });
      tone(330, { length: 0.55, type: 'sawtooth', slide: 0.22, volume: 0.09 });
    },
    win: () => {
      [523.25, 659.25, 784, 1046.5].forEach((f, i) => tone(f, { at: i * 0.11, length: 0.34, type: 'triangle', volume: 0.09 }));
      [523.25, 659.25, 784].forEach((f) => tone(f, { at: 0.48, length: 0.9, volume: 0.06 }));
    },
    // One double thump of a worried heart; the caller repeats it for as long as the chase lasts.
    beat: () => {
      tone(78, { length: 0.11, slide: 0.7, volume: 0.13 });
      tone(66, { at: 0.16, length: 0.12, slide: 0.7, volume: 0.09 });
    },
  };

  return {
    play(name, size) {
      if (!isMuted() && ctx?.state === 'running') sounds[name](size);
    },
  };
}
