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

  function noise({ at = 0, length = 0.2, volume = 0.2, freq = 1200, slide = 1, type = 'lowpass' } = {}) {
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
    filter.frequency.setValueAtTime(freq, start);
    filter.frequency.exponentialRampToValueAtTime(freq * slide, start + length);
    source.connect(filter).connect(envelope(start, length, volume, 0.005));
    source.start(start);
    source.stop(start + length + 0.02);
  }

  const semitone = (base, steps) => base * 2 ** (steps / 12);
  const arpeggio = (notes, gap, options) => notes.forEach((n, i) => tone(semitone(440, n), { at: i * gap, ...options }));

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
