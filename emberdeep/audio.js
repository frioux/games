// Tiny synthesised sounds and haptics. The AudioContext is created on the first user gesture.

export function createAudio(isMuted) {
  let ctx = null;
  let out = null;
  let noiseBuffer = null;
  let lastGem = 0;
  let gemRun = 0;

  let stale = false;

  // ?audiodebug shows what the audio is doing. Adding &nosession or &direct switches off the iOS
  // audio session setting or the gain and compressor, to find which one a phone cannot hear.
  const flags = new URLSearchParams(location.search);
  const debug = flags.has('audiodebug');
  const useSession = !(debug && flags.has('nosession'));
  const useChain = !(debug && flags.has('direct'));
  const seen = { event: '-', resume: '-', played: 0, skipped: 0, why: '-', rebuilt: 0 };
  let meter = null;

  function build(Context) {
    // There are only sound effects here, so "ambient" lets them mix with the player's own music.
    // The price on iOS is that the ringer switch silences them; only "playback", which stops
    // the music, ignores the switch.
    try {
      if (useSession && navigator.audioSession) navigator.audioSession.type = 'ambient';
    } catch {}
    ctx = new Context();
    out = ctx.createGain();
    let last = out;
    if (useChain) {
      out.gain.value = 2.2;
      last = out.connect(ctx.createDynamicsCompressor());
    }
    last.connect(ctx.destination);
    if (debug) {
      meter = ctx.createAnalyser();
      meter.fftSize = 32768;
      last.connect(meter);
    }
  }

  // iOS starts audio only from a tap (touchend/click) or a key, never from a swipe, so keep trying
  // on every one until the context is running.
  function unlock(event) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context || isMuted()) return;
    seen.event = event.type;
    // After a spell in the background the context is replaced on the next tap (not a swipe:
    // a context made during a swipe could not start).
    if (stale && navigator.userActivation?.isActive !== false) {
      ctx.close().catch(() => {});
      ctx = null;
      stale = false;
      seen.rebuilt++;
    }
    if (!ctx) build(Context);
    if (ctx.state === 'running') return;
    seen.resume = `${event.type} pending`;
    ctx.resume().then(
      () => (seen.resume = `${event.type} ok`),
      (error) => (seen.resume = `${event.type} ${error.name}`),
    );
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
  // so pause on the way out, resume on the way back (enough when only swipes follow), and replace
  // the context on the next real tap.
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) {
      ctx.suspend().catch(() => {});
      return;
    }
    stale = true;
    ctx.resume().catch(() => {});
  });

  function envelope(start, length, volume, attack = 0.012) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    gain.connect(out);
    return gain;
  }

  function tone(freq, { at = 0, length = 0.12, type = 'sine', volume = 0.14, slide = 1, attack } = {}) {
    const start = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(freq * slide, start + length);
    osc.connect(envelope(start, length, volume, attack));
    osc.start(start);
    osc.stop(start + length + 0.02);
  }

  function noise({ at = 0, length = 0.2, volume = 0.2, freq = 1200, slide = 1, type = 'lowpass', q = 1, attack = 0.005 } = {}) {
    if (!noiseBuffer) {
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = noiseBuffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    const start = ctx.currentTime + at;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, start);
    filter.frequency.exponentialRampToValueAtTime(freq * slide, start + length);
    source.connect(filter).connect(envelope(start, length, volume, attack));
    source.start(start);
    source.stop(start + length + 0.02);
  }

  const semitone = (base, steps) => base * 2 ** (steps / 12);
  const arpeggio = (notes, gap, options) => notes.forEach((n, i) => tone(semitone(440, n), { at: i * gap, ...options }));
  const chord = (notes, options) => notes.forEach((n) => tone(semitone(440, n), options));
  // A struck bell: the fundamental and one out-of-tune partial that dies sooner.
  function bell(freq, { at = 0, length = 0.4, volume = 0.12 } = {}) {
    tone(freq, { at, length, volume, attack: 0.004 });
    tone(freq * 2.76, { at, length: length * 0.4, volume: volume * 0.35, attack: 0.003 });
  }
  // Short bursts of noise at uneven gaps: crackles, rattles and links of chain.
  function crackle(count, gap, { at = 0, ...options } = {}) {
    for (let i = 0; i < count; i++) noise({ ...options, at: at + i * gap + Math.random() * gap * 0.5 });
  }

  const sounds = {
    step: () => noise({ length: 0.06, volume: 0.07, freq: 700, slide: 0.5 }),
    bump: () => tone(110, { length: 0.08, type: 'triangle', slide: 0.7, volume: 0.16 }),
    hit: () => {
      noise({ length: 0.08, volume: 0.16, freq: 2200, slide: 0.3 });
      tone(220, { length: 0.1, type: 'square', slide: 0.5, volume: 0.07 });
    },
    hurt: () => {
      tone(300, { length: 0.22, type: 'sawtooth', slide: 0.35, volume: 0.13 });
      noise({ length: 0.12, volume: 0.14, freq: 900 });
    },
    kill: () => {
      tone(520, { length: 0.14, type: 'triangle', slide: 0.4 });
      noise({ at: 0.02, length: 0.14, volume: 0.1, freq: 3000, type: 'highpass' });
    },
    gem: () => {
      const now = performance.now();
      gemRun = now - lastGem < 1400 ? Math.min(gemRun + 1, 10) : 0;
      lastGem = now;
      const root = semitone(880, gemRun * 2);
      tone(root, { length: 0.1 });
      tone(root * 1.5, { at: 0.06, length: 0.18 });
    },
    key: () => arpeggio([12, 19, 24], 0.055, { length: 0.12, type: 'square', volume: 0.05 }),
    heal: () => arpeggio([0, 4, 7], 0.06, { length: 0.16 }),
    door: () => {
      noise({ length: 0.22, volume: 0.14, freq: 400, slide: 1.8 });
      tone(90, { length: 0.2, type: 'triangle', slide: 1.3 });
    },
    chest: () => arpeggio([-5, 0, 4, 7, 12], 0.05, { length: 0.16, type: 'triangle' }),
    item: () => arpeggio([5, 12], 0.06, { length: 0.12, type: 'triangle' }),
    potion: () => {
      for (let i = 0; i < 4; i++) tone(300 + i * 70, { at: i * 0.06, length: 0.09, slide: 1.6, volume: 0.1 });
    },
    bomb: () => {
      noise({ length: 0.5, volume: 0.34, freq: 1500, slide: 0.08 });
      tone(120, { length: 0.4, type: 'sawtooth', slide: 0.3, volume: 0.14 });
    },
    knife: () => noise({ length: 0.14, volume: 0.14, freq: 1800, slide: 3, type: 'bandpass' }),
    blink: () => {
      tone(300, { length: 0.2, slide: 4, volume: 0.1 });
      tone(1500, { at: 0.08, length: 0.18, slide: 0.5, volume: 0.07 });
    },
    frost: () => arpeggio([24, 19, 22, 17, 26], 0.045, { length: 0.3, volume: 0.07 }),
    tick: () => {
      tone(1250, { length: 0.05, type: 'square', volume: 0.04 });
      tone(1250, { at: 0.08, length: 0.05, type: 'square', volume: 0.04 });
    },
    stairs: () => arpeggio([-9, -5, -2, 3], 0.09, { length: 0.2, type: 'triangle' }),
    boon: () => arpeggio([0, 7, 12, 16, 19], 0.07, { length: 0.4, type: 'triangle', volume: 0.11 }),
    star: (i = 0) => tone(semitone(660, i * 4), { length: 0.3, type: 'triangle', volume: 0.18 }),
    death: () => arpeggio([-2, -5, -9, -14], 0.2, { length: 0.4, type: 'triangle', volume: 0.18 }),
    victory: () => arpeggio([3, 7, 10, 15, 10, 15, 19, 22], 0.11, { length: 0.3, type: 'triangle' }),
    tap: () => tone(520, { length: 0.05, type: 'triangle', volume: 0.08, slide: 1.3 }),

    // Knocking foes about.
    thud: () => {
      // The triangle carries the weight on phone speakers, which lose the sine underneath.
      tone(115, { length: 0.24, slide: 0.4, volume: 0.4, attack: 0.004 });
      tone(230, { length: 0.13, type: 'triangle', slide: 0.35, volume: 0.28, attack: 0.003 });
      noise({ length: 0.2, volume: 0.34, freq: 900, slide: 0.15 });
      noise({ length: 0.045, volume: 0.32, freq: 2800, type: 'bandpass', q: 0.8, attack: 0.002 });
    },
    shove: () => noise({ length: 0.14, volume: 0.28, freq: 500, slide: 2.6, type: 'bandpass', attack: 0.03 }),
    fall: () => {
      tone(1400, { length: 0.42, slide: 0.22, volume: 0.1, attack: 0.04 });
      noise({ at: 0.46, length: 0.11, volume: 0.07, freq: 500, slide: 0.4 });
    },
    impale: () => {
      noise({ length: 0.09, volume: 0.2, freq: 3500, slide: 2, type: 'highpass', attack: 0.002 });
      tone(2350, { length: 0.22, type: 'square', volume: 0.035, attack: 0.002 });
      tone(3140, { length: 0.18, volume: 0.07, attack: 0.002 });
      tone(160, { at: 0.02, length: 0.1, type: 'triangle', slide: 0.5, volume: 0.14 });
    },
    clang: () => {
      noise({ length: 0.04, volume: 0.18, freq: 4000, type: 'highpass', attack: 0.002 });
      tone(523, { length: 0.3, type: 'square', volume: 0.05, attack: 0.003 });
      tone(787, { length: 0.24, type: 'square', volume: 0.035, attack: 0.003 });
      tone(1403, { length: 0.34, volume: 0.09, attack: 0.003 });
    },
    ward: () => {
      tone(420, { length: 0.09, slide: 2.6, volume: 0.17, attack: 0.004 });
      noise({ at: 0.07, length: 0.05, volume: 0.14, freq: 2500, type: 'bandpass', q: 2 });
      bell(1760, { at: 0.08, length: 0.22, volume: 0.06 });
    },

    // Fire.
    ignite: () => {
      noise({ length: 0.36, volume: 0.22, freq: 300, slide: 7, attack: 0.09 });
      crackle(6, 0.045, { at: 0.08, length: 0.03, volume: 0.13, freq: 3000, type: 'highpass' });
    },
    burn: () => noise({ length: 0.1, volume: 0.1, freq: 5000, slide: 0.6, type: 'highpass' }),
    roll: () => {
      for (let i = 0; i < 5; i++) {
        tone(150 - i * 6, { at: i * 0.075, length: 0.07, type: 'triangle', slide: 0.6, volume: 0.17 });
        noise({ at: i * 0.075, length: 0.06, volume: 0.1, freq: 600, slide: 0.5 });
      }
    },
    ember: (n = 1) => {
      const note = [0, 2, 4, 7, 9, 12, 14, 16, 19][Math.max(0, Math.min(n, 9) - 1)];
      bell(semitone(523, note), { length: 0.45, volume: 0.13 });
    },
    emberFull: () => {
      [7, 10, 15, 19].forEach((n, i) => bell(semitone(440, n), { at: i * 0.025, length: 0.55, volume: 0.085 }));
      noise({ length: 0.4, volume: 0.08, freq: 600, slide: 5, attack: 0.15 });
    },

    // Chaining kills.
    combo: (n = 2) => {
      const step = Math.max(0, Math.min(n, 10) - 2);
      const root = semitone(392, step * 2);
      tone(root, { length: 0.16, type: 'sawtooth', volume: 0.055 + step * 0.002 });
      tone(root * 1.5, { at: 0.03, length: 0.18, type: 'square', volume: 0.04 });
      tone(root * 2, { at: 0.06, length: 0.22, type: 'triangle', volume: 0.12 });
      noise({ length: 0.06, volume: 0.06 + step * 0.01, freq: 2000 + step * 500, type: 'highpass' });
    },
    free: () => {
      noise({ length: 0.12, volume: 0.18, freq: 900, slide: 5, type: 'bandpass', q: 2, attack: 0.04 });
      tone(700, { length: 0.11, slide: 2.2, volume: 0.07, attack: 0.02 });
    },

    // Hero skills.
    heave: () => {
      tone(95, { length: 0.18, type: 'sawtooth', slide: 1.9, volume: 0.13, attack: 0.05 });
      noise({ at: 0.13, length: 0.24, volume: 0.28, freq: 350, slide: 4, type: 'bandpass', attack: 0.07 });
    },
    dash: () => {
      noise({ length: 0.2, volume: 0.24, freq: 700, slide: 5, type: 'bandpass', q: 1.5, attack: 0.04 });
      noise({ at: 0.1, length: 0.09, volume: 0.13, freq: 5000, slide: 1.5, type: 'highpass' });
    },
    bolt: () => {
      noise({ length: 0.48, volume: 0.3, freq: 2400, slide: 0.25, attack: 0.02 });
      tone(90, { length: 0.42, type: 'sawtooth', slide: 2.4, volume: 0.1, attack: 0.03 });
      tone(137, { length: 0.42, type: 'sawtooth', slide: 2.2, volume: 0.07, attack: 0.03 });
      crackle(7, 0.05, { at: 0.04, length: 0.025, volume: 0.1, freq: 3500, type: 'highpass' });
    },
    flare: () => {
      noise({ length: 0.34, volume: 0.24, freq: 800, slide: 6, type: 'bandpass', q: 0.6, attack: 0.02 });
      chord([12, 16, 19, 24], { length: 0.36, type: 'triangle', volume: 0.06, slide: 1.06, attack: 0.02 });
    },
    hook: () => {
      crackle(6, 0.032, { length: 0.022, volume: 0.22, freq: 3200, type: 'bandpass', q: 5 });
      tone(900, { at: 0.2, length: 0.12, type: 'square', slide: 0.6, volume: 0.05 });
      tone(180, { at: 0.2, length: 0.12, type: 'triangle', slide: 0.6, volume: 0.15 });
    },
    swap: () => {
      tone(440, { length: 0.16, slide: 2, volume: 0.11 });
      tone(880, { length: 0.16, slide: 0.5, volume: 0.09 });
      tone(659, { at: 0.16, length: 0.14, type: 'triangle', volume: 0.12 });
      tone(988, { at: 0.24, length: 0.2, type: 'triangle', volume: 0.12 });
    },
    whirl: () => {
      for (let i = 0; i < 3; i++) {
        noise({ at: i * 0.11, length: 0.13, volume: 0.22, freq: 900 + i * 250, slide: 3, type: 'bandpass', q: 2, attack: 0.05 });
      }
      tone(1900, { at: 0.08, length: 0.3, volume: 0.035, slide: 1.2, attack: 0.08 });
    },
    lure: () => {
      [15, 18, 14].forEach((n, i) => {
        tone(semitone(440, n), { at: i * 0.11, length: 0.26, volume: 0.09 });
        tone(semitone(440, n) * 1.012, { at: i * 0.11, length: 0.26, volume: 0.07 });
      });
    },

    // Foes and bosses.
    burrow: () => {
      crackle(5, 0.065, { length: 0.07, volume: 0.2, freq: 650, slide: 0.5 });
      tone(80, { length: 0.34, type: 'triangle', slide: 0.8, volume: 0.1, attack: 0.04 });
    },
    erupt: () => {
      noise({ length: 0.38, volume: 0.28, freq: 250, slide: 8, attack: 0.03 });
      tone(70, { length: 0.22, type: 'triangle', slide: 2.5, volume: 0.22 });
      crackle(4, 0.05, { at: 0.14, length: 0.05, volume: 0.12, freq: 1600, type: 'bandpass' });
    },
    chain: () => {
      crackle(7, 0.05, { length: 0.035, volume: 0.24, freq: 1700, type: 'bandpass', q: 6 });
      tone(120, { length: 0.4, type: 'sawtooth', slide: 0.7, volume: 0.09, attack: 0.06 });
      tone(310, { at: 0.32, length: 0.2, type: 'square', slide: 0.9, volume: 0.05 });
    },
    gust: () => {
      noise({ length: 0.24, volume: 0.24, freq: 900, slide: 0.25, attack: 0.08 });
      noise({ at: 0.2, length: 0.4, volume: 0.3, freq: 250, slide: 4, type: 'bandpass', q: 0.8, attack: 0.16 });
    },
    roar: () => {
      tone(130, { length: 0.9, type: 'sawtooth', slide: 0.55, volume: 0.12, attack: 0.12 });
      tone(137, { length: 0.9, type: 'sawtooth', slide: 0.5, volume: 0.11, attack: 0.12 });
      tone(65, { length: 0.9, type: 'square', slide: 0.7, volume: 0.07, attack: 0.1 });
      noise({ length: 0.85, volume: 0.2, freq: 1100, slide: 0.35, type: 'bandpass', q: 0.9, attack: 0.18 });
    },
    raise: () => {
      [520, 610, 560, 720, 840].forEach((freq, i) => {
        tone(freq, { at: i * 0.07, length: 0.05, type: 'square', slide: 0.7, volume: 0.05, attack: 0.003 });
        noise({ at: i * 0.07, length: 0.035, volume: 0.14, freq: 2400, type: 'bandpass', q: 3 });
      });
      tone(110, { length: 0.45, type: 'triangle', slide: 1.8, volume: 0.1, attack: 0.1 });
    },
    hex: () => {
      tone(233, { length: 0.34, type: 'square', slide: 1.5, volume: 0.04, attack: 0.08 });
      tone(330, { length: 0.34, type: 'triangle', slide: 1.5, volume: 0.09, attack: 0.08 });
      bell(988, { at: 0.2, length: 0.24, volume: 0.07 });
    },

    // Progress, the shop and curses.
    clear: () => {
      arpeggio([3, 7, 10, 15], 0.085, { length: 0.2, type: 'triangle', volume: 0.13 });
      [10, 15, 19].forEach((n) => tone(semitone(440, n), { at: 0.36, length: 0.55, type: 'triangle', volume: 0.075 }));
      bell(semitone(440, 27), { at: 0.36, length: 0.55, volume: 0.05 });
    },
    coin: () => {
      tone(988, { length: 0.07, type: 'square', volume: 0.045 });
      tone(1319, { at: 0.06, length: 0.2, type: 'square', volume: 0.045 });
    },
    buy: () => {
      noise({ length: 0.05, volume: 0.1, freq: 3000, type: 'highpass' });
      bell(1047, { at: 0.02, length: 0.2, volume: 0.09 });
      bell(1568, { at: 0.11, length: 0.32, volume: 0.1 });
    },
    deny: () => {
      tone(165, { length: 0.09, type: 'square', volume: 0.07 });
      tone(139, { at: 0.11, length: 0.16, type: 'square', volume: 0.07 });
    },
    bite: () => {
      for (const at of [0, 0.11]) {
        noise({ at, length: 0.06, volume: 0.26, freq: 1400, slide: 0.3, attack: 0.002 });
        tone(190, { at, length: 0.09, type: 'sawtooth', slide: 0.45, volume: 0.12, attack: 0.003 });
      }
    },
    curse: () => {
      // A low diminished chord that sags.
      chord([-24, -21, -18, -12], { length: 0.9, type: 'sawtooth', slide: 0.94, volume: 0.045, attack: 0.08 });
      noise({ length: 0.7, volume: 0.1, freq: 900, slide: 0.2, attack: 0.1 });
    },
    unlock: () => {
      const brass = (n, at, length, volume) => {
        tone(semitone(440, n), { at, length, type: 'triangle', volume });
        tone(semitone(440, n), { at, length, type: 'square', volume: volume * 0.22 });
      };
      [3, 3, 3].forEach((n, i) => brass(n, i * 0.09, 0.09, 0.12));
      brass(10, 0.28, 0.2, 0.13);
      [10, 15, 19].forEach((n) => brass(n, 0.48, 0.55, 0.075));
      bell(semitone(440, 27), { at: 0.56, length: 0.45, volume: 0.05 });
    },

    // Mood.
    heartbeat: () => {
      for (const [at, volume] of [[0, 0.24], [0.17, 0.17]]) {
        tone(105, { at, length: 0.13, slide: 0.55, volume, attack: 0.02 });
        tone(210, { at, length: 0.09, type: 'triangle', slide: 0.55, volume: volume * 0.35, attack: 0.015 });
      }
    },
    tension: () => chord([-17, -16, -11], { length: 0.3, type: 'sawtooth', volume: 0.055, slide: 0.98, attack: 0.025 }),
  };

  if (debug) {
    const panel = document.createElement('div');
    panel.style.cssText =
      'position:fixed;left:0;right:0;top:env(safe-area-inset-top);z-index:999;padding:4px 6px;pointer-events:none;' +
      'font:11px/1.35 ui-monospace,monospace;white-space:pre-wrap;background:rgba(0,0,0,.85);color:#7f7';
    const lines = document.createElement('div');
    const beep = document.createElement('button');
    beep.textContent = 'beep';
    beep.style.cssText = 'pointer-events:auto;font:inherit;padding:8px 24px;margin-top:4px;color:#000;background:#7f7';
    beep.addEventListener('click', () => {
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 440;
      gain.gain.value = 0.3;
      osc.connect(gain).connect(out);
      osc.start();
      osc.stop(ctx.currentTime + 0.5);
    });
    panel.append(lines, beep);
    document.body.append(panel);

    let peak = 0;
    setInterval(() => {
      if (meter) {
        const samples = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(samples);
        peak = samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), peak);
      }
      const activation = navigator.userActivation;
      lines.textContent = [
        `v3 ctx ${ctx ? ctx.state : 'none'} t=${ctx ? ctx.currentTime.toFixed(2) : '-'} session=${navigator.audioSession?.type ?? 'n/a'}`,
        `activation active=${activation?.isActive ?? 'n/a'} ever=${activation?.hasBeenActive ?? 'n/a'}`,
        `unlock=${seen.event} resume=${seen.resume}`,
        `played=${seen.played} skipped=${seen.skipped} (${seen.why})`,
        `peak=${peak.toFixed(2)} rebuilt=${seen.rebuilt} chain=${useChain ? 'on' : 'direct'}${useSession ? '' : ' nosession'}`,
      ].join('\n');
    }, 250);
  }

  return {
    // Call from the tap that turns sound on or off. Resolves once sounds can play, or at once if muted.
    async sync() {
      if (isMuted()) return release();
      unlock({ type: 'sync' });
      await ctx?.resume().catch(() => {});
    },
    play(name, arg) {
      const why = isMuted() ? 'muted' : !ctx ? 'no ctx' : ctx.state !== 'running' ? ctx.state : null;
      if (why) {
        seen.skipped++;
        seen.why = why;
        return;
      }
      seen.played++;
      sounds[name](arg);
    },
    buzz(pattern) {
      if (isMuted() || !navigator.userActivation?.hasBeenActive) return;
      navigator.vibrate?.(pattern);
    },
  };
}
