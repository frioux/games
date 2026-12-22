// Tiny synthesised sounds and haptics. The AudioContext is created on the first user gesture.

export function createAudio(isMuted) {
  let ctx = null;

  let out = null;

  // iOS only starts audio from a finished tap (touchend/click), suspends it again when the page is
  // backgrounded, and mutes Web Audio with the ringer switch unless the session is "playback".
  function unlock() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    if (!ctx) {
      try {
        if (navigator.audioSession) navigator.audioSession.type = 'playback';
      } catch {}
      ctx = new Context();
      const squash = ctx.createDynamicsCompressor();
      out = ctx.createGain();
      out.gain.value = 2.2;
      out.connect(squash).connect(ctx.destination);
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
    window.addEventListener(type, unlock, { capture: true, passive: true });
  }
  document.addEventListener('visibilitychange', () => {
    if (ctx && !document.hidden && ctx.state !== 'running') ctx.resume().catch(() => {});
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

  return {
    play(name, arg) {
      if (isMuted() || !ctx || ctx.state !== 'running') return;
      sounds[name](arg);
    },
    buzz(pattern) {
      if (isMuted() || !navigator.userActivation?.hasBeenActive) return;
      navigator.vibrate?.(pattern);
    },
  };
}
