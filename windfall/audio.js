// Tiny synthesised sounds and haptics. The AudioContext is created on the first user gesture.
//
// audio = createAudio(isMuted)
//   audio.play(name)      one-shot sound; safe to call for every event, repeats are rate-limited
//   audio.wind(flying)    soft wind loop; safe to call every frame, fades in and out
//   audio.buzz(pattern)   vibrate, where the phone can
//
// Sound names:
//   menus:    tap card buy nope
//   weapons:  sling gullwing catch (the boomerang returns) zap (storm rod) blade (whirl cut)
//             gourd (lob) burst (gourd lands) lance
//   combat:   hit crit die bigdie hurt aegis warn (telegraph tick) spawn (spawn warning)
//   movement: dash liftoff land fell (swept back) vent
//   pickups:  mote (pitch climbs when collected quickly) heart chest
//   run:      wave wake (a camp stirs) cleared gate boss phase strike (lightning) death victory
//   finds:    legend (a legendary find) revive (Phoenix Feather)

export function createAudio(isMuted) {
  let ctx = null;
  let out = null;
  let noiseBuffer = null;
  let lastMote = 0;
  let moteRun = 0;
  let bed = null;
  const lastPlayed = {};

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
    // Without "playback", iOS mutes Web Audio when the ringer switch is off.
    // It is set afresh for every context so that a rebuild also renews the session.
    try {
      if (useSession && navigator.audioSession) {
        navigator.audioSession.type = 'auto';
        navigator.audioSession.type = 'playback';
      }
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
    if (!Context) return;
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

  function whiteNoise() {
    if (!noiseBuffer) {
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = noiseBuffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    return noiseBuffer;
  }

  function noise({ at = 0, length = 0.2, volume = 0.2, freq = 1200, slide = 1, type = 'lowpass' } = {}) {
    const start = ctx.currentTime + at;
    const source = ctx.createBufferSource();
    source.buffer = whiteNoise();
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, start);
    filter.frequency.exponentialRampToValueAtTime(freq * slide, start + length);
    source.connect(filter).connect(envelope(start, length, volume, 0.005));
    source.start(start);
    source.stop(start + length + 0.02);
  }

  const semitone = (base, steps) => base * 2 ** (steps / 12);
  const arpeggio = (notes, gap, { at = 0, ...options } = {}) =>
    notes.forEach((n, i) => tone(semitone(440, n), { at: at + i * gap, ...options }));
  // A slightly different pitch each time, so a sound heard many times a second does not grate.
  const vary = (freq) => freq * (0.94 + Math.random() * 0.12);

  const sounds = {
    tap: () => tone(700, { length: 0.05, type: 'triangle', volume: 0.08, slide: 1.3 }),
    card: () => arpeggio([7, 14, 19], 0.045, { length: 0.18, type: 'triangle', volume: 0.1 }),
    buy: () => arpeggio([12, 16, 24], 0.05, { length: 0.14, volume: 0.1 }),
    nope: () => arpeggio([-10, -14], 0.09, { length: 0.1, type: 'triangle', volume: 0.12 }),

    // Weapons fire constantly, so these are the quietest sounds in the game.
    sling: () => tone(vary(620), { length: 0.06, type: 'triangle', slide: 0.55, volume: 0.05 }),
    gullwing: () => noise({ length: 0.16, volume: 0.07, freq: vary(900), slide: 2.6, type: 'bandpass' }),
    catch: () => tone(vary(760), { length: 0.07, slide: 1.5, volume: 0.06 }),
    zap: () => {
      tone(vary(1500), { length: 0.09, type: 'sawtooth', slide: 0.3, volume: 0.035 });
      noise({ length: 0.07, volume: 0.07, freq: vary(4500), slide: 0.6, type: 'highpass' });
    },
    blade: () => noise({ length: 0.07, volume: 0.06, freq: vary(3200), slide: 1.8, type: 'bandpass' }),
    gourd: () => tone(vary(230), { length: 0.16, slide: 2.1, volume: 0.09 }),
    burst: () => {
      noise({ length: 0.28, volume: 0.2, freq: vary(1800), slide: 0.12 });
      tone(vary(140), { length: 0.22, type: 'triangle', slide: 0.45, volume: 0.13 });
    },
    lance: () => {
      tone(vary(880), { length: 0.13, type: 'square', slide: 2.2, volume: 0.035 });
      noise({ length: 0.12, volume: 0.07, freq: vary(2400), slide: 2, type: 'bandpass' });
    },

    hit: () => noise({ length: 0.05, volume: 0.09, freq: vary(2600), slide: 0.3 }),
    crit: () => {
      noise({ length: 0.06, volume: 0.12, freq: vary(3200), slide: 0.3 });
      tone(vary(1320), { length: 0.12, type: 'triangle', slide: 1.25, volume: 0.09 });
    },
    die: () => tone(vary(480), { length: 0.1, type: 'triangle', slide: 2.2, volume: 0.09 }),
    bigdie: () => {
      noise({ length: 0.35, volume: 0.2, freq: 2000, slide: 0.1 });
      tone(vary(200), { length: 0.3, type: 'triangle', slide: 0.4, volume: 0.15 });
      arpeggio([7, 12, 19], 0.06, { at: 0.1, length: 0.16, volume: 0.08 });
    },
    hurt: () => {
      tone(340, { length: 0.22, type: 'sawtooth', slide: 0.35, volume: 0.13 });
      noise({ length: 0.12, volume: 0.14, freq: 900 });
    },
    aegis: () => {
      tone(990, { length: 0.3, slide: 0.8, volume: 0.13 });
      tone(1485, { length: 0.25, slide: 0.8, volume: 0.08 });
    },
    warn: () => tone(1180, { length: 0.04, type: 'square', volume: 0.03 }),
    spawn: () => tone(vary(300), { length: 0.18, slide: 1.7, volume: 0.06 }),

    dash: () => noise({ length: 0.16, volume: 0.13, freq: 700, slide: 4, type: 'bandpass' }),
    liftoff: () => {
      noise({ length: 0.3, volume: 0.11, freq: 500, slide: 4, type: 'bandpass' });
      tone(330, { length: 0.25, slide: 2, volume: 0.08 });
    },
    land: () => {
      noise({ length: 0.09, volume: 0.12, freq: 700, slide: 0.4 });
      tone(150, { length: 0.09, type: 'triangle', slide: 0.6, volume: 0.1 });
    },
    fell: () => {
      tone(700, { length: 0.45, slide: 0.2, volume: 0.13 });
      noise({ length: 0.4, volume: 0.09, freq: 2000, slide: 0.2, type: 'bandpass' });
    },
    vent: () => noise({ length: 0.55, volume: 0.15, freq: 350, slide: 5, type: 'bandpass' }),

    mote: () => {
      const now = performance.now();
      moteRun = now - lastMote < 900 ? Math.min(moteRun + 1, 14) : 0;
      lastMote = now;
      tone(semitone(880, moteRun), { length: 0.09, volume: 0.06 });
    },
    heart: () => arpeggio([3, 7, 10, 15], 0.055, { length: 0.16, volume: 0.11 }),
    chest: () => arpeggio([-5, 0, 4, 7, 12], 0.05, { length: 0.16, type: 'triangle' }),

    wave: () => arpeggio([-2, 5], 0.11, { length: 0.18, type: 'triangle', volume: 0.11 }),
    wake: () => {
      tone(vary(330), { length: 0.1, type: 'square', slide: 1.5, volume: 0.05 });
      tone(vary(495), { at: 0.09, length: 0.16, type: 'square', slide: 1.2, volume: 0.05 });
    },
    legend: () => arpeggio([3, 10, 15, 19, 22, 27], 0.09, { length: 0.4, type: 'triangle', volume: 0.12 }),
    revive: () => {
      noise({ length: 0.7, volume: 0.16, freq: 300, slide: 9, type: 'bandpass' });
      arpeggio([-9, -2, 3, 10, 15, 22], 0.08, { at: 0.1, length: 0.4, type: 'triangle', volume: 0.14 });
    },
    cleared: () => arpeggio([3, 7, 10, 15, 10, 15], 0.08, { length: 0.24, type: 'triangle', volume: 0.12 }),
    gate: () => {
      noise({ length: 0.35, volume: 0.1, freq: 600, slide: 3, type: 'bandpass' });
      arpeggio([0, 7, 12], 0.07, { length: 0.22, volume: 0.09 });
    },
    boss: () => {
      for (let i = 0; i < 3; i++) tone(147, { at: i * 0.24, length: 0.22, type: 'sawtooth', slide: 0.9, volume: 0.12 });
      tone(110, { at: 0.72, length: 0.7, type: 'sawtooth', slide: 1.5, volume: 0.13 });
    },
    phase: () => {
      noise({ length: 0.6, volume: 0.16, freq: 300, slide: 8, type: 'bandpass' });
      tone(130, { length: 0.6, type: 'sawtooth', slide: 3, volume: 0.1 });
    },
    strike: () => {
      noise({ length: 0.07, volume: 0.25, freq: 3500, type: 'highpass' });
      noise({ at: 0.03, length: 0.4, volume: 0.22, freq: 1200, slide: 0.1 });
    },
    death: () => arpeggio([-2, -5, -9, -14], 0.18, { length: 0.4, type: 'triangle', volume: 0.18 }),
    victory: () => arpeggio([3, 7, 10, 15, 10, 15, 19, 22], 0.11, { length: 0.3, type: 'triangle' }),
  };

  // Shortest gap in milliseconds between two plays of one sound, so that thirty hits in one frame
  // sound once instead of stacking into a clipped roar.
  const gaps = {
    sling: 70, gullwing: 90, catch: 90, zap: 80, blade: 90, gourd: 90, burst: 90, lance: 90,
    hit: 50, crit: 70, die: 55, bigdie: 150, mote: 40, warn: 90, spawn: 120, strike: 100, wake: 400,
  };
  const DEFAULT_GAP = 30;

  function startWind() {
    const source = ctx.createBufferSource();
    source.buffer = whiteNoise();
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 600;
    filter.Q.value = 0.8;
    // A slow wobble of the filter makes plain noise sound like gusts.
    const gust = ctx.createOscillator();
    gust.frequency.value = 0.4;
    const depth = ctx.createGain();
    depth.gain.value = 220;
    gust.connect(depth).connect(filter.frequency);
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(0.045, ctx.currentTime, 0.15);
    source.connect(filter).connect(gain).connect(out);
    source.start();
    gust.start();
    return { ctx, source, gust, gain };
  }

  function stopWind() {
    bed.gain.gain.setTargetAtTime(0, bed.ctx.currentTime, 0.08);
    // By then the fade is far below hearing, so stopping cannot click.
    bed.source.stop(bed.ctx.currentTime + 0.6);
    bed.gust.stop(bed.ctx.currentTime + 0.6);
    bed = null;
  }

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
    play(name) {
      const why = isMuted() ? 'muted' : !ctx ? 'no ctx' : ctx.state !== 'running' ? ctx.state : null;
      if (why) {
        seen.skipped++;
        seen.why = why;
        return;
      }
      const now = performance.now();
      if (now - lastPlayed[name] < (gaps[name] ?? DEFAULT_GAP)) return;
      lastPlayed[name] = now;
      seen.played++;
      sounds[name]();
    },
    wind(flying) {
      // A rebuilt context takes its nodes with it.
      if (bed && bed.ctx !== ctx) bed = null;
      const wanted = flying && !isMuted() && ctx?.state === 'running';
      if (wanted && !bed) bed = startWind();
      else if (!wanted && bed) stopWind();
    },
    buzz(pattern) {
      if (isMuted() || !navigator.userActivation?.hasBeenActive) return;
      navigator.vibrate?.(pattern);
    },
  };
}
