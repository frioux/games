// Tiny synthesised sounds and haptics. The AudioContext is created on the first user gesture.

export function createAudio(isMuted) {
  let ctx = null;

  let out = null;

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

  function tone(freq, { at = 0, length = 0.12, type = 'sine', volume = 0.14, slide = 1 } = {}) {
    const start = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(freq * slide, start + length);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(gain).connect(out);
    osc.start(start);
    osc.stop(start + length + 0.02);
  }

  const semitone = (base, steps) => base * 2 ** (steps / 12);
  const arpeggio = (notes, gap, options) => notes.forEach((n, i) => tone(semitone(440, n), { at: i * gap, ...options }));

  const sounds = {
    swap: () => tone(330, { length: 0.09, slide: 1.5 }),
    bad: () => tone(180, { length: 0.16, type: 'triangle', slide: 0.6, volume: 0.2 }),
    match: (cascade = 1) => {
      const root = semitone(392, Math.min(cascade - 1, 8) * 2);
      tone(root, { length: 0.14, type: 'triangle' });
      tone(root * 1.5, { at: 0.04, length: 0.14 });
    },
    special: () => arpeggio([0, 4, 7, 12], 0.04, { length: 0.14, type: 'triangle' }),
    blast: () => {
      tone(160, { length: 0.3, type: 'sawtooth', slide: 0.3, volume: 0.12 });
      tone(900, { length: 0.22, slide: 0.35, volume: 0.08 });
    },
    star: (i = 0) => tone(semitone(660, i * 4), { length: 0.3, type: 'triangle', volume: 0.18 }),
    win: () => arpeggio([3, 7, 10, 15, 10, 15], 0.11, { length: 0.25, type: 'triangle' }),
    lose: () => arpeggio([3, 0, -4, -9], 0.17, { length: 0.3 }),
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
    // Call from the tap that turns sound on or off.
    sync() {
      if (isMuted()) release();
      else unlock({ type: 'sync' });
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
