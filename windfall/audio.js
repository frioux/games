// Tiny synthesised sounds, generative music and haptics. The AudioContext is created on the first
// user gesture.
//
// audio = createAudio(isMuted)
//   audio.play(name, step = 0)  one-shot sound; safe to call for every event, repeats are
//                               rate-limited. `step` is an integer that only the sounds marked
//                               (step) below use.
//   audio.music(scene)          safe to call every frame. scene is null (fade out and stop) or
//                               { mood: 'dawn'|'storm'|'night', level: 0..4, boss: boolean }.
//                               level is the flow tier: 0 pad and plucks, 1 + bass, 2 + light
//                               percussion, 3 + hats and counter-melody, 4 + lead, a touch faster.
//                               Layers change on the beat; mood, boss and tempo on the bar.
//   audio.duck()                dip the music for about 0.6 s (slow motion, big hits)
//   audio.wind(flying)          soft wind loop; safe to call every frame, fades in and out
//   audio.buzz(pattern)         vibrate, where the phone can
//
// Sound names:
//   menus:    tap card buy nope evolve (transformation fanfare) bargain scrap reroll
//             unlock (purchase fanfare) feat (achievement) family (set bonus)
//             feather (step: one tick while counting up currency, climbing)
//   weapons:  sling gullwing catch (the boomerang returns) zap (storm rod) blade (whirl cut)
//             gourd (lob) burst (gourd lands) lance slash (sickle) plant (seed) beam (about 6 a
//             second) thud (flail) boom (evolved weapons and surges)
//   combat:   hit crit die (step: the kill streak, rising up to 15) bigdie hurt aegis
//             warn (telegraph tick) spawn (spawn warning)
//   skill:    perfect (perfect dodge) graze shove plummet (a foe falls off the island)
//   flow:     tierup (step 1..4) tierdown streak (step 1..6)
//   surge:    surgeready surge
//   world:    gust rumble crumble crack eclipse tick (countdown) trap beamwarn slam stun freeze
//   movement: dash liftoff land fell (swept back) vent
//   pickups:  mote (pitch climbs when collected quickly) heart chest
//   run:      wave wake (a camp stirs) cleared gate boss phase strike (lightning) death victory
//   finds:    legend (a legendary find) revive (Phoenix Feather)

// The music: 7-note scales and one chord (a scale degree) per bar.
const MOODS = {
  dawn: { root: 60, bpm: 104, scale: [0, 2, 4, 5, 7, 9, 11], chords: [0, 5, 3, 4, 0, 2, 3, 4], pentatonic: true },
  storm: { root: 62, bpm: 116, scale: [0, 2, 3, 5, 7, 9, 10], chords: [0, 0, 3, 3, 0, 6, 3, 4] },
  night: { root: 53, bpm: 98, scale: [0, 2, 4, 6, 7, 9, 11], chords: [0, 1, 0, 6, 5, 1, 2, 1] },
};
// A boss keeps the mood's key but turns it harmonic minor.
const BOSS = { scale: [0, 2, 3, 5, 7, 8, 11], chords: [0, 0, 5, 5, 0, 0, 3, 4] };
// Phrases are [sixteenth of the bar, scale steps above the chord root, length in sixteenths].
const PLUCKS = [
  [[0, 0, 3], [6, 4, 3], [10, 2, 3]],
  [[0, 4, 3], [4, 2, 3], [12, 7, 3]],
  [[2, 0, 3], [8, 4, 3], [11, 2, 3]],
  [[0, 7, 3], [6, 4, 3], [14, 2, 2]],
  [[4, 2, 3], [10, 4, 3]],
];
const COUNTERS = [
  [[4, 2, 4], [12, 4, 4]],
  [[0, 4, 6], [8, 2, 7]],
  [[2, 0, 4], [8, 1, 2], [10, 2, 5]],
  [[6, 4, 5], [12, 5, 3]],
];
const LEADS = [
  [[0, 4, 3], [3, 2, 1], [4, 4, 2], [6, 7, 5], [12, 5, 2], [14, 4, 2]],
  [[0, 7, 5], [6, 4, 2], [8, 2, 4], [12, 3, 2], [14, 4, 2]],
  [[2, 0, 2], [4, 2, 2], [6, 4, 2], [8, 7, 7]],
  [[0, 9, 3], [3, 7, 3], [6, 4, 4], [10, 2, 2], [12, 4, 4]],
  [[0, 2, 2], [2, 3, 2], [4, 4, 6], [12, 7, 4]],
];
// The level from which each layer plays.
const LAYERS = { bass: 1, drums: 2, hats: 3, counter: 3, lead: 4 };
const MUSIC_GAIN = 0.32;
const LOOK_AHEAD = 0.25;
const MAX_VOICES = 14;

// One run of the music, from fade-in to fade-out, on one context.
function createScore(ctx, out, noiseBuffer, scene) {
  const master = ctx.createGain();
  const dip = ctx.createGain();
  master.connect(dip).connect(out);
  master.gain.setValueAtTime(0, ctx.currentTime);
  master.gain.setTargetAtTime(MUSIC_GAIN, ctx.currentTime, 0.3);
  const soft = ctx.createBiquadFilter();
  soft.type = 'lowpass';
  soft.frequency.value = 1500;
  soft.connect(master);

  const names = Object.keys(LAYERS);
  const layers = {};
  const offAt = {};
  let level = scene.level | 0;
  for (const name of names) {
    layers[name] = ctx.createGain();
    layers[name].gain.value = level >= LAYERS[name] ? 1 : 0;
    layers[name].connect(master);
    offAt[name] = -10;
  }

  const sources = new Map(); // every source still to end, with its stop time
  const voiceEnds = new Float64Array(MAX_VOICES); // caps the oscillators alive at one time
  let dead = false;
  let next = ctx.currentTime + 0.05;
  let step = 0;
  let stepLength = 0.15;
  let mood = null;
  let boss = false;
  let key = null;
  let bar = 0;
  let chord = 0;
  let seed = (Math.random() * 1e9) | 0;
  let pluck = PLUCKS[0];
  let counter = COUNTERS[0];
  let lead = LEADS[0];
  const recalled = [];

  const random = (n) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 8) % n;
  };
  // Never the same phrase twice running.
  const pick = (phrases, last) => phrases[(phrases.indexOf(last) + 1 + random(phrases.length - 1)) % phrases.length];

  function frequency(degree, octave = 0) {
    const scale = boss ? BOSS.scale : key.scale;
    let d = degree;
    // Melodies in the dawn stay pentatonic: the 4th and 7th step down.
    if (key.pentatonic && !boss && (((d % 7) + 7) % 7 === 3 || ((d % 7) + 7) % 7 === 6)) d -= 1;
    const midi = key.root + scale[((d % 7) + 7) % 7] + 12 * (Math.floor(d / 7) + octave);
    return 440 * 2 ** ((midi - 69) / 12);
  }

  function run(source, gain, start, end) {
    source.start(start);
    source.stop(end);
    sources.set(source, end);
    source.onended = () => {
      sources.delete(source);
      source.disconnect();
      gain.disconnect();
      if (dead && !sources.size) dip.disconnect();
    };
  }

  function note(to, type, freq, start, length, volume, attack = 0.01, slide = 1) {
    const end = start + length + 0.02;
    let slot = 0;
    while (slot < MAX_VOICES && voiceEnds[slot] > start) slot++;
    if (slot === MAX_VOICES) return;
    voiceEnds[slot] = end;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slide !== 1) osc.frequency.exponentialRampToValueAtTime(freq * slide, start + length);
    gain.gain.value = 0;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(gain).connect(to);
    run(osc, gain, start, end);
  }

  function hiss(to, type, freq, start, length, volume) {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(filter).connect(gain).connect(to);
    run(source, gain, start, start + length + 0.02);
  }

  function startBar(wanted) {
    const nextMood = MOODS[wanted.mood] ? wanted.mood : 'dawn';
    if (nextMood !== mood || !!wanted.boss !== boss) {
      mood = nextMood;
      boss = !!wanted.boss;
      key = MOODS[mood];
      bar = 0;
    } else {
      bar = (bar + 1) % 8;
    }
    chord = (boss ? BOSS : key).chords[bar];
    const faster = (level >= 4 ? 1.06 : 1) * (boss ? 1.08 : 1);
    stepLength = 15 / (key.bpm * faster);
    // Bars 5 and 6 recall the phrases of bars 1 and 2, so that the cycle has a tune to it.
    if ((bar === 4 || bar === 5) && recalled[bar - 4]) [pluck, counter, lead] = recalled[bar - 4];
    else {
      pluck = pick(PLUCKS, pluck);
      counter = pick(COUNTERS, counter);
      lead = pick(LEADS, lead);
      if (bar < 2) recalled[bar] = [pluck, counter, lead];
    }
  }

  const sounding = (name, at) => level >= LAYERS[name] || at < offAt[name] + 1.2;

  function schedule(wanted, at) {
    const sixteenth = step % 16;
    if (step % 4 === 0) {
      const asked = Math.max(0, Math.min(4, wanted.level | 0));
      if (asked !== level) {
        for (const name of names) {
          const was = level >= LAYERS[name];
          const is = asked >= LAYERS[name];
          if (was === is) continue;
          if (!is) offAt[name] = at;
          layers[name].gain.setTargetAtTime(is ? 1 : 0, at, is ? 0.08 : 0.3);
        }
        level = asked;
      }
    }
    if (sixteenth === 0) {
      startBar(wanted);
      // The pad: the chord, held for the bar and a little over.
      const length = stepLength * 16 + 0.25;
      for (let i = 0; i < 3; i++) {
        note(soft, boss ? 'sawtooth' : 'triangle', frequency(chord + i * 2, i === 0 ? -1 : 0), at, length, boss ? 0.022 : 0.036, 0.35);
      }
    }

    if (sounding('drums', at)) {
      if (sixteenth % (boss ? 4 : 8) === 0 || (level >= 4 && sixteenth === 10)) {
        note(layers.drums, 'sine', 150, at, 0.16, 0.11, 0.005, 0.35);
      }
      if (sixteenth === 4 || sixteenth === 12) hiss(layers.drums, 'bandpass', 1900, at, boss ? 0.12 : 0.07, boss ? 0.1 : 0.06);
    }
    if (sounding('hats', at) && (level >= 4 || boss ? true : sixteenth % 2 === 0)) {
      hiss(layers.hats, 'highpass', 7000, at, sixteenth % 4 === 2 ? 0.07 : 0.03, sixteenth % 4 === 2 ? 0.05 : 0.025);
    }
    // A boss is urgent from the start: its bass pulses in eighths whatever the level.
    if (boss ? sixteenth % 2 === 0 : sounding('bass', at) && (sixteenth === 0 || sixteenth === 6 || sixteenth === 8 || sixteenth === 14)) {
      const degree = sixteenth === 14 ? chord + 4 : boss && sixteenth % 8 === 6 ? chord + 7 : chord;
      const length = stepLength * (boss ? 1.8 : sixteenth === 0 || sixteenth === 8 ? 5 : 2);
      note(boss ? soft : layers.bass, boss ? 'sawtooth' : 'triangle', frequency(degree, -2), at, length, boss ? 0.075 : 0.11);
    }
    if (sounding('lead', at)) {
      for (const [when, degree, length] of lead) {
        if (when !== sixteenth) continue;
        note(layers.lead, 'square', frequency(chord + degree, 1), at, stepLength * length, 0.02, 0.02);
      }
    }
    for (const [when, degree] of pluck) {
      if (when === sixteenth) note(master, 'sine', frequency(chord + degree, 1), at, 0.3, 0.06);
    }
    if (sounding('counter', at)) {
      for (const [when, degree, length] of counter) {
        if (when !== sixteenth) continue;
        note(layers.counter, 'triangle', frequency(chord + degree), at, stepLength * length, 0.045, 0.04);
      }
    }
  }

  return {
    ctx,
    update(wanted) {
      const now = ctx.currentTime;
      // After a pause in the frame loop, carry on from the next bar instead of catching up.
      if (next < now) {
        next = now + 0.05;
        step = Math.ceil(step / 16) * 16;
      }
      while (next < now + LOOK_AHEAD) {
        schedule(wanted, next);
        next += stepLength;
        step++;
      }
    },
    duck() {
      const now = ctx.currentTime;
      dip.gain.cancelScheduledValues(now);
      dip.gain.setTargetAtTime(0.3, now, 0.03);
      dip.gain.setTargetAtTime(1, now + 0.4, 0.1);
    },
    stop(fade) {
      const now = ctx.currentTime;
      dead = true;
      master.gain.cancelScheduledValues(now);
      if (fade) master.gain.setTargetAtTime(0, now, fade / 5);
      else master.gain.setValueAtTime(0, now);
      for (const [source, end] of sources) source.stop(Math.min(end, now + fade));
      if (!sources.size) dip.disconnect();
    },
  };
}

export function createAudio(isMuted) {
  let ctx = null;
  let out = null;
  let noiseBuffer = null;
  let lastMote = 0;
  let moteRun = 0;
  let bed = null;
  let score = null;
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
    // "playback" stops whatever else the phone is playing, which suits a game with its own score, and
    // is heard even when the ringer switch is off. It is set afresh for every context so that a
    // rebuild also renews the session.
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
    // Silent until the envelope starts: a source can begin a sample ahead of it, which clicks.
    gain.gain.value = 0;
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

  function whiteNoise() {
    if (!noiseBuffer) {
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = noiseBuffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    return noiseBuffer;
  }

  function noise({ at = 0, length = 0.2, volume = 0.2, freq = 1200, slide = 1, type = 'lowpass', attack = 0.005 } = {}) {
    const start = ctx.currentTime + at;
    const source = ctx.createBufferSource();
    source.buffer = whiteNoise();
    source.loop = length > 0.95;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, start);
    filter.frequency.exponentialRampToValueAtTime(freq * slide, start + length);
    source.connect(filter).connect(envelope(start, length, volume, attack));
    source.start(start);
    source.stop(start + length + 0.02);
  }

  const semitone = (base, steps) => base * 2 ** (steps / 12);
  const arpeggio = (notes, gap, { at = 0, ...options } = {}) =>
    notes.forEach((n, i) => tone(semitone(440, n), { at: at + i * gap, ...options }));
  // A slightly different pitch each time, so a sound heard many times a second does not grate.
  const vary = (freq) => freq * (0.94 + Math.random() * 0.12);
  // The nth note up a major pentatonic scale, for runs that climb.
  const climb = (base, n) => semitone(base, 12 * Math.floor(n / 5) + [0, 2, 4, 7, 9][n % 5]);
  const clamp = (n, low, high) => Math.max(low, Math.min(high, n | 0));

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
    die: (step) => {
      const note = climb(523, clamp(step, 0, 15));
      noise({ length: 0.07, volume: 0.13, freq: vary(1500), slide: 0.25 });
      tone(vary(190), { length: 0.08, type: 'triangle', slide: 0.5, volume: 0.1 });
      tone(note, { length: 0.16, type: 'triangle', volume: 0.09 });
      tone(note * 2, { at: 0.02, length: 0.09, volume: 0.025 });
    },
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

    slash: () => noise({ length: 0.15, volume: 0.1, freq: vary(1400), slide: 3, type: 'bandpass', attack: 0.04 }),
    plant: () => tone(vary(340), { length: 0.08, slide: 0.45, volume: 0.075 }),
    beam: () => tone(vary(2100), { length: 0.05, type: 'sawtooth', slide: 0.85, volume: 0.022 }),
    thud: () => {
      tone(vary(170), { length: 0.14, type: 'triangle', slide: 0.4, volume: 0.14 });
      noise({ length: 0.08, volume: 0.12, freq: vary(900), slide: 0.3 });
    },
    boom: () => {
      noise({ length: 0.65, volume: 0.25, freq: vary(2200), slide: 0.07 });
      tone(vary(110), { length: 0.55, type: 'triangle', slide: 0.35, volume: 0.2 });
      tone(vary(220), { length: 0.3, type: 'sawtooth', slide: 0.3, volume: 0.06 });
    },

    perfect: () => {
      noise({ length: 0.2, volume: 0.07, freq: 3000, slide: 3, type: 'highpass', attack: 0.17 });
      [1319, 1661, 1976, 2489].forEach((freq, i) => {
        tone(freq, { at: i * 0.012, length: 0.5, volume: 0.05, attack: 0.09 });
        tone(freq * 1.006, { at: 0.1 + i * 0.035, length: 0.3, volume: 0.035 });
      });
    },
    graze: () => tone(vary(2600), { length: 0.035, slide: 1.3, volume: 0.035 }),
    shove: () => {
      noise({ length: 0.2, volume: 0.14, freq: vary(1100), slide: 0.3, attack: 0.03 });
      tone(vary(210), { length: 0.18, slide: 0.5, volume: 0.1 });
    },
    plummet: () => {
      tone(vary(1700), { length: 0.45, slide: 0.3, volume: 0.065, attack: 0.04 });
      tone(vary(260), { at: 0.5, length: 0.07, type: 'triangle', slide: 2, volume: 0.07 });
      noise({ at: 0.5, length: 0.05, volume: 0.06, freq: 1200 });
    },

    tierup: (step) => {
      const tier = clamp(step, 1, 4);
      const notes = [0, 4, 7, 12, 16, 19, 24].slice(0, tier + 2).map((n) => n + tier * 2 - 2);
      arpeggio(notes, 0.05, { length: 0.22 + tier * 0.03, type: 'triangle', volume: 0.09 + tier * 0.008 });
      noise({ length: 0.2 + tier * 0.07, volume: 0.04 + tier * 0.012, freq: 900, slide: 5, type: 'bandpass', attack: 0.1 });
    },
    tierdown: () => {
      tone(523, { length: 0.4, slide: 0.66, volume: 0.07, attack: 0.05 });
      noise({ length: 0.35, volume: 0.04, freq: 1500, slide: 0.3, attack: 0.08 });
    },
    streak: (step) => {
      const size = clamp(step, 1, 6);
      const base = climb(440, size);
      for (let i = 0; i < 2; i++) {
        tone(base, { at: i * 0.08, length: 0.1 + i * 0.1, type: 'square', volume: 0.03 + size * 0.003 });
        tone(base * 1.5, { at: i * 0.08, length: 0.1 + i * 0.1, type: 'triangle', volume: 0.07 + size * 0.006 });
      }
      for (let i = 2; i < size; i++) tone(climb(base * 2, i - 2), { at: 0.1 + i * 0.045, length: 0.14, volume: 0.07 });
    },

    surgeready: () => arpeggio([10, 17], 0.13, { length: 0.45, volume: 0.1 }),
    surge: () => {
      tone(180, { length: 0.9, slide: 0.22, volume: 0.3 });
      noise({ length: 0.55, volume: 0.2, freq: 250, slide: 14, type: 'bandpass', attack: 0.4 });
      noise({ at: 0.45, length: 1, volume: 0.25, freq: 3000, slide: 0.08 });
      tone(110, { at: 0.45, length: 0.8, type: 'sawtooth', slide: 0.6, volume: 0.1 });
      arpeggio([-9, -2, 3, 7, 10, 15], 0.015, { at: 0.45, length: 1.1, type: 'triangle', volume: 0.09 });
    },

    gust: () => {
      noise({ length: 1.1, volume: 0.17, freq: 300, slide: 4, type: 'bandpass', attack: 0.55 });
      noise({ at: 0.2, length: 0.8, volume: 0.06, freq: 2400, slide: 0.5, type: 'bandpass', attack: 0.35 });
    },
    rumble: () => {
      noise({ length: 1.4, volume: 0.26, freq: 420, slide: 0.3, attack: 0.15 });
      noise({ at: 0.45, length: 0.9, volume: 0.17, freq: 700, slide: 0.2, attack: 0.08 });
      tone(75, { length: 1.1, type: 'triangle', slide: 0.7, volume: 0.1, attack: 0.2 });
    },
    crumble: () => {
      for (let i = 0; i < 6; i++) {
        noise({ at: i * 0.07 + Math.random() * 0.04, length: 0.11, volume: 0.14, freq: vary(1300 - i * 130), slide: 0.3 });
      }
      tone(vary(95), { length: 0.5, type: 'triangle', slide: 0.6, volume: 0.09 });
    },
    crack: () => {
      for (let i = 0; i < 3; i++) {
        noise({ at: i * 0.09, length: 0.045, volume: 0.15 + i * 0.03, freq: vary(2000), type: 'bandpass' });
        tone(vary(420 - i * 60), { at: i * 0.09, length: 0.05, type: 'square', slide: 0.5, volume: 0.045 });
      }
    },
    eclipse: () => {
      for (const freq of [110, 116.5, 164.8]) tone(freq, { length: 1.8, type: 'sawtooth', slide: 0.85, volume: 0.04, attack: 0.8 });
      noise({ length: 1.8, volume: 0.1, freq: 900, slide: 0.2, attack: 0.9 });
    },
    tick: () => tone(1320, { length: 0.07, type: 'square', volume: 0.05 }),
    trap: () => {
      noise({ length: 0.045, volume: 0.17, freq: 3800, type: 'highpass' });
      tone(vary(900), { length: 0.08, type: 'square', slide: 0.35, volume: 0.05 });
    },
    beamwarn: () => {
      tone(420, { length: 0.7, type: 'sawtooth', slide: 3.4, volume: 0.06, attack: 0.55 });
      tone(428, { length: 0.7, type: 'sawtooth', slide: 3.4, volume: 0.04, attack: 0.55 });
    },
    slam: () => {
      noise({ length: 0.5, volume: 0.27, freq: 1600, slide: 0.08 });
      tone(130, { length: 0.45, slide: 0.3, volume: 0.24 });
      tone(260, { length: 0.14, type: 'square', slide: 0.4, volume: 0.06 });
    },
    stun: () => {
      [1.6, 0.7, 1.45, 0.8].forEach((slide, i) =>
        tone(i % 2 ? 470 : 300, { at: i * 0.09, length: 0.12, type: 'triangle', slide, volume: 0.11 - i * 0.015 }),
      );
    },
    freeze: () => {
      for (let i = 0; i < 6; i++) {
        noise({ at: i * 0.04 + Math.random() * 0.02, length: 0.03, volume: 0.09, freq: vary(5500), type: 'highpass' });
      }
      tone(vary(2300), { length: 0.3, slide: 1.2, volume: 0.04 });
      tone(vary(3100), { at: 0.06, length: 0.25, slide: 1.1, volume: 0.03 });
    },

    evolve: () => {
      noise({ length: 0.75, volume: 0.13, freq: 400, slide: 9, type: 'bandpass', attack: 0.65 });
      tone(131, { length: 0.75, type: 'sawtooth', slide: 2, volume: 0.07, attack: 0.6 });
      arpeggio([-9, -5, -2, 3, 7, 10, 15, 19], 0.08, { length: 0.22, type: 'triangle', volume: 0.1 });
      arpeggio([3, 7, 10, 15, 22], 0.012, { at: 0.72, length: 0.85, type: 'triangle', volume: 0.08 });
      noise({ at: 0.72, length: 0.5, volume: 0.09, freq: 5000, type: 'highpass' });
    },
    bargain: () => {
      for (const n of [-24, -17, -11]) tone(semitone(440, n), { length: 1, type: 'sawtooth', volume: 0.05, attack: 0.2 });
      tone(semitone(440, 13), { at: 0.35, length: 0.5, volume: 0.06 });
      tone(semitone(440, 18), { at: 0.45, length: 0.55, volume: 0.045 });
    },
    scrap: () => {
      noise({ length: 0.14, volume: 0.17, freq: 1800, slide: 0.3 });
      noise({ at: 0.05, length: 0.08, volume: 0.1, freq: 900 });
      arpeggio([19, 24, 22, 27], 0.05, { at: 0.12, length: 0.09, volume: 0.07 });
    },
    reroll: () => {
      for (let i = 0; i < 6; i++) noise({ at: i * 0.045, length: 0.04, volume: 0.13, freq: vary(2200 + i * 250), type: 'bandpass' });
    },
    unlock: () => {
      arpeggio([-9, -2, 3, 7], 0.07, { length: 0.3, type: 'triangle', volume: 0.12 });
      arpeggio([10, 15, 19], 0.01, { at: 0.3, length: 0.55, type: 'triangle', volume: 0.09 });
    },
    feat: () => {
      arpeggio([10, 10, 15], 0.09, { length: 0.14, type: 'triangle', volume: 0.12 });
      arpeggio([19, 22], 0.02, { at: 0.3, length: 0.4, type: 'triangle', volume: 0.09 });
    },
    family: () => arpeggio([-9, -5, -2, 2, 7], 0.025, { length: 0.8, type: 'triangle', volume: 0.075, attack: 0.05 }),
    feather: (step) => {
      const note = climb(880, clamp(step, 0, 14));
      tone(note, { length: 0.07, volume: 0.06 });
      noise({ length: 0.02, volume: 0.03, freq: 5000, type: 'highpass' });
    },
  };

  // Shortest gap in milliseconds between two plays of one sound, so that thirty hits in one frame
  // sound once instead of stacking into a clipped roar.
  const gaps = {
    sling: 70, gullwing: 90, catch: 90, zap: 80, blade: 90, gourd: 90, burst: 90, lance: 90,
    hit: 50, crit: 70, die: 55, bigdie: 150, mote: 40, warn: 90, spawn: 120, strike: 100, wake: 400,
    slash: 100, plant: 80, beam: 120, thud: 100, boom: 180, perfect: 120, graze: 90, shove: 90,
    plummet: 130, tierup: 200, tierdown: 400, streak: 250, surgeready: 800, surge: 800, gust: 700,
    rumble: 900, crumble: 250, crack: 250, eclipse: 1500, tick: 200, trap: 100, beamwarn: 300,
    slam: 200, stun: 300, freeze: 150, evolve: 1000, bargain: 700, scrap: 100, reroll: 150,
    unlock: 300, feat: 500, family: 300, feather: 45,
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
    // Call from the tap that turns sound on or off. Resolves once sounds can play, or at once if muted.
    async sync() {
      if (isMuted()) return release();
      unlock({ type: 'sync' });
      await ctx?.resume().catch(() => {});
    },
    play(name, step = 0) {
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
      sounds[name](step);
    },
    music(scene) {
      // A rebuilt context takes its nodes with it.
      if (score && score.ctx !== ctx) score = null;
      const muted = isMuted();
      if (score && (muted || !scene)) {
        score.stop(muted ? 0 : 0.8);
        score = null;
      }
      if (muted || !scene || ctx?.state !== 'running') return;
      score ??= createScore(ctx, out, whiteNoise(), scene);
      score.update(scene);
    },
    duck() {
      if (score && score.ctx === ctx) score.duck();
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
