// Tiny synthesised sounds. The AudioContext is created on the first user gesture.
//
// audio = createAudio(isMuted)
//   audio.play(name)   'flap', 'gate', 'dew' or 'die'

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

  function noise({ length, volume, freq, slide }) {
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
    // A soft brush of wings.
    flap: () => {
      noise({ length: 0.09, volume: 0.09, freq: 700, slide: 2.4 });
      tone(330 + Math.random() * 30, { length: 0.08, slide: 1.5, volume: 0.04 });
    },
    gate: () => {
      tone(880, { length: 0.1, type: 'triangle', volume: 0.09 });
      tone(1318.5, { at: 0.07, length: 0.18, type: 'triangle', volume: 0.09 });
    },
    dew: () => [1568, 2093, 2637, 3136].forEach((f, i) => tone(f, { at: i * 0.05, length: 0.22, volume: 0.07 })),
    die: () => {
      noise({ length: 0.3, volume: 0.22, freq: 900, slide: 0.2 });
      tone(392, { length: 0.5, type: 'triangle', slide: 0.3, volume: 0.16 });
    },
  };

  return {
    // Call from the tap that turns sound on or off.
    sync() {
      if (isMuted()) release();
      else unlock();
    },
    play(name) {
      if (!isMuted() && ctx?.state === 'running') sounds[name]();
    },
  };
}
