// Small wet synthesised sounds. The AudioContext is created on the first user gesture.
//
// audio = createAudio(isMuted)
//   audio.play(name, size, streak)   the names are the keys of `sounds` below. `size` is the meal's
//                            radius as a share of the player's and `streak` the meals in a row, for
//                            'eat'; for 'star' and 'pick' `size` is which of the three

const SCALE = [0, 2, 4, 7, 9]; // semitones

export function createAudio(isMuted) {
  let ctx = null;
  let out = null;
  let noiseBuffer = null;
  let stale = false;

  function build(Context) {
    // There are only sound effects here, so "ambient" lets them mix with the player's own music.
    // The price on iOS is that the ringer switch silences them; only "playback", which stops
    // the music, ignores the switch.
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'ambient';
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
    // A streak climbs a scale on top of it, a step a meal.
    eat: (size = 0.3, streak = 1) => {
      const pitch = 430 / (0.6 + size * 1.9);
      if (streak > 1) {
        const step = Math.min(streak - 2, 14);
        const note = 523.25 * 2 ** ((SCALE[step % 5] + 12 * Math.floor(step / 5)) / 12);
        tone(note, { at: 0.02, length: 0.13, type: 'triangle', volume: 0.05 });
      }
      if (size > 0.7) tone(70, { length: 0.3, slide: 0.6, volume: 0.2 });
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
    lunge: () => {
      noise({ length: 0.24, volume: 0.2, freq: 500, slide: 4, q: 1.5 });
      tone(150, { length: 0.2, slide: 2.6, volume: 0.13 });
    },
    // Nothing to lunge with yet.
    dud: () => tone(130, { length: 0.09, type: 'triangle', slide: 0.8, volume: 0.06 }),
    ready: () => tone(880, { length: 0.07, slide: 1.2, volume: 0.025 }),
    tear: () => {
      noise({ length: 0.22, volume: 0.24, freq: 900, slide: 0.3, q: 2 });
      tone(180, { length: 0.18, type: 'sawtooth', slide: 0.5, volume: 0.08 });
    },
    shell: () => {
      tone(190, { length: 0.35, type: 'triangle', slide: 0.6, volume: 0.24 });
      tone(1318.5, { at: 0.03, length: 0.3, volume: 0.05 });
      noise({ length: 0.12, volume: 0.16, freq: 1200, slide: 0.4 });
    },
    burst: () => noise({ length: 0.5, volume: 0.13, freq: 3200, slide: 0.35, q: 0.8 }),
    frenzy: () => {
      [0, 4, 7, 12, 16, 19].forEach((n, i) => tone(392 * 2 ** (n / 12), { at: i * 0.05, length: 0.22, type: 'triangle', volume: 0.08 }));
      noise({ length: 0.5, volume: 0.08, freq: 600, slide: 6 });
    },
    calm: () => tone(392, { length: 0.35, type: 'triangle', slide: 0.6, volume: 0.05 }),
    treat: () => [1046.5, 1318.5, 1568, 2093].forEach((f, i) => tone(f, { at: i * 0.06, length: 0.35, volume: 0.06 })),
    steal: () => [740, 622.3].forEach((f, i) => tone(f, { at: i * 0.12, length: 0.18, type: 'triangle', volume: 0.07 })),
    offer: () => [523.25, 698.5, 880].forEach((f, i) => tone(f, { at: i * 0.07, length: 0.4, type: 'triangle', volume: 0.06 })),
    pick: () => {
      tone(330, { length: 0.4, slide: 3, volume: 0.1 });
      noise({ length: 0.3, volume: 0.05, freq: 700, slide: 4, q: 4 });
      tone(1318.5, { at: 0.2, length: 0.4, type: 'triangle', volume: 0.06 });
    },
    // The tables turn on something that used to hunt you.
    turn: () => {
      tone(98, { length: 0.6, type: 'sawtooth', slide: 1.5, volume: 0.09 });
      [392, 523.25, 784].forEach((f, i) => tone(f, { at: 0.06 + i * 0.09, length: 0.5 - i * 0.05, type: 'triangle', volume: 0.1 }));
    },
    boss: () => {
      [98, 92.5, 65.4].forEach((f, i) => tone(f, { at: i * 0.22, length: 0.5, type: 'sawtooth', slide: 0.9, volume: 0.12 }));
      noise({ length: 0.8, volume: 0.07, freq: 200, slide: 0.5 });
    },
    close: () => [659.25, 987.8].forEach((f, i) => tone(f, { at: i * 0.06, length: 0.2, type: 'triangle', volume: 0.07 })),
    rival: () => {
      tone(130, { length: 0.4, slide: 0.5, volume: 0.2 });
      [523.25, 659.25, 1046.5].forEach((f, i) => tone(f, { at: 0.1 + i * 0.08, length: 0.3, type: 'triangle', volume: 0.08 }));
    },
    world: () => [261.6, 329.6, 392, 523.25, 659.25].forEach((f, i) => tone(f, { at: i * 0.12, length: 0.8, volume: 0.07 })),
    regrow: () => [196, 233.1, 293.7].forEach((f, i) => tone(f, { at: 0.35 + i * 0.12, length: 0.4, type: 'triangle', volume: 0.09 })),
    star: (n = 0) => tone(659.25 * 2 ** (n * 4 / 12), { length: 0.35, type: 'triangle', volume: 0.09 }),
    // One double thump of a worried heart; the caller repeats it for as long as the chase lasts.
    beat: () => {
      tone(78, { length: 0.11, slide: 0.7, volume: 0.13 });
      tone(66, { at: 0.16, length: 0.12, slide: 0.7, volume: 0.09 });
    },
  };

  return {
    // Call from the tap that turns sound on or off.
    sync() {
      if (isMuted()) release();
      else unlock();
    },
    play(name, size, streak) {
      if (!isMuted() && ctx?.state === 'running') sounds[name](size, streak);
    },
  };
}
