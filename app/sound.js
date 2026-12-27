// Every sound is made on the spot by Web Audio: oscillators, noise and filters, with a room of
// reverb made of noise. There are no recordings. The music is written for this game: a drive in
// D minor for the flight, and a darker, faster one for ORIGIN.
let ctx = null, out = null, sfxBus = null, musicBus = null, musicTone = null, wet = null, noise = null, on = true, music = null;
let volume = 0.8, musicLevel = 0.55;

export function startSound() {
  if (ctx) { ctx.resume(); return; }
  ctx = new AudioContext();
  const squash = ctx.createDynamicsCompressor();
  squash.threshold.value = -16; squash.knee.value = 12; squash.ratio.value = 4; squash.attack.value = 0.004; squash.release.value = 0.2;
  out = ctx.createGain(); out.gain.value = on ? volume : 0;
  out.connect(squash); squash.connect(ctx.destination);
  // A room: two seconds of noise that dies away, a little different in each ear.
  const n = ctx.sampleRate, room = ctx.createBuffer(2, n * 2.2, n);
  for (let c = 0; c < 2; c++) { const d = room.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2; }
  const verb = ctx.createConvolver(); verb.buffer = room;
  wet = ctx.createGain(); wet.gain.value = 0.28; wet.connect(verb); verb.connect(out);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(out);
  musicTone = ctx.createBiquadFilter(); musicTone.type = "lowpass"; musicTone.frequency.value = 18000; musicTone.Q.value = 0.5;
  musicBus = ctx.createGain(); musicBus.gain.value = musicLevel;
  musicBus.connect(musicTone); musicTone.connect(out);
  noise = ctx.createBuffer(1, n, n);
  const d = noise.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
}
export function setSound(yes) { on = yes; if (out) out.gain.setTargetAtTime(yes ? volume : 0, ctx.currentTime, 0.03); }
export const soundOn = () => on;
export function setVolume(v) { volume = v; if (out && on) out.gain.setTargetAtTime(v, ctx.currentTime, 0.03); }
export function setMusic(v) { musicLevel = v; if (musicBus) musicBus.gain.setTargetAtTime(v, ctx.currentTime, 0.05); }
/** Muffle the music, as through a wall: while paused, and while time runs slow. */
export function muffle(amount) { if (musicTone) musicTone.frequency.setTargetAtTime(18000 * (1 - amount) + 700 * amount, ctx.currentTime, 0.08); }
/** Duck the music under a big explosion. */
function duck(by = 0.5, time = 0.6) {
  if (!musicBus) return;
  const t = ctx.currentTime;
  musicBus.gain.cancelScheduledValues(t);
  musicBus.gain.setTargetAtTime(musicLevel * by, t, 0.02);
  musicBus.gain.setTargetAtTime(musicLevel, t + 0.08, time);
}

function voice({ type = "square", from, to = from, time = 0.1, gain = 0.2, at = 0, dest = sfxBus, attack = 0.002, pan = 0, detune = 0, filter = null, q = 1, filterTo = null, send = 0 }) {
  if (!ctx) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(from, t); o.detune.value = detune;
  if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + time);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + time);
  let node = o;
  if (filter) {
    const f = ctx.createBiquadFilter(); f.type = filter; f.Q.value = q; f.frequency.setValueAtTime(filter === "lowpass" ? (filterTo ? from * 8 : from * 4) : from, t);
    if (filterTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, filterTo), t + time);
    node.connect(f); node = f;
  }
  node.connect(g);
  let end = g;
  if (pan) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); end = p; }
  end.connect(dest);
  if (send) { const s = ctx.createGain(); s.gain.value = send; end.connect(s); s.connect(wet); }
  o.start(t); o.stop(t + time + 0.05);
}
function hiss({ time = 0.3, gain = 0.3, from = 3000, to = 200, at = 0, dest = sfxBus, q = 0.7, type = "lowpass", pan = 0, send = 0, attack = 0.002 }) {
  if (!ctx) return;
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + time);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + time);
  s.connect(f); f.connect(g);
  let end = g;
  if (pan) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); end = p; }
  end.connect(dest);
  if (send) { const w = ctx.createGain(); w.gain.value = send; end.connect(w); w.connect(wet); }
  s.start(t, Math.random()); s.stop(t + time + 0.05);
}

const A4 = 440, hz = (n) => A4 * 2 ** ((n - 69) / 12);
// D minor pentatonic, from D5: what a merge plays, a note for each kind of commit.
const PENTA = [74, 77, 79, 81, 84, 86, 89, 91, 93];
const KIND_NOTE = { feat: 0, fix: 1, perf: 2, test: 3, docs: 4, ci: 5, refactor: 6, merge: 7, chore: 8 };

let lastFire = 0, lastDing = 0, lastBubble = 0;
/** A sound for something that happened. `pan` is -1 (left) to 1 (right). */
export function sfx(what, o = {}) {
  if (!ctx || !on) return;
  const now = ctx.currentTime, pan = o.pan ?? 0;
  switch (what) {
    case "fire":
      if (now - lastFire < 0.045) return; lastFire = now;
      voice({ type: "sawtooth", from: 1900, to: 320, time: 0.09, gain: 0.05, filter: "bandpass", q: 2, pan });
      voice({ type: "square", from: 950, to: 240, time: 0.07, gain: 0.03, pan, detune: 7 });
      hiss({ time: 0.03, gain: 0.04, from: 9000, to: 4000, type: "highpass", pan });
      break;
    case "enemy-fire": voice({ type: "triangle", from: 640, to: 210, time: 0.16, gain: 0.05, pan, send: 0.2 }); break;
    case "boss-fire": voice({ type: "sawtooth", from: 180, to: 70, time: 0.35, gain: 0.08, filter: "lowpass", filterTo: 200 }); hiss({ time: 0.25, gain: 0.06, from: 2500, to: 300, send: 0.3 }); break;
    case "ding":
      if (now - lastDing < 0.03) return; lastDing = now;
      voice({ type: "sine", from: 2400, time: 0.05, gain: 0.035, pan }); voice({ type: "sine", from: 2400 * 2.76, time: 0.03, gain: 0.015, pan });
      break;
    case "bubble":
      if (now - lastBubble < 0.03) return; lastBubble = now;
      voice({ type: "sine", from: 1300 + Math.random() * 300, to: 2100, time: 0.08, gain: 0.03, send: 0.5 });
      break;
    case "boom": {
      const big = o.big;
      hiss({ time: big ? 1.4 : 0.55, gain: big ? 0.5 : 0.3, from: big ? 3200 : 5000, to: 60, pan, send: big ? 0.6 : 0.25 });
      voice({ type: "sine", from: big ? 110 : 160, to: 32, time: big ? 1.1 : 0.4, gain: big ? 0.6 : 0.35, pan });
      voice({ type: "square", from: big ? 70 : 110, to: 30, time: big ? 0.5 : 0.2, gain: 0.08, filter: "lowpass", filterTo: 90, pan });
      if (big) duck(0.4, 0.7);
      break;
    }
    case "hurt":
      hiss({ time: 0.3, gain: 0.32, from: 7000, to: 500, q: 3, type: "bandpass" });
      voice({ type: "sawtooth", from: 190, to: 55, time: 0.25, gain: 0.12, filter: "lowpass", filterTo: 300 });
      break;
    case "merged": {
      const k = KIND_NOTE[o.kind] ?? 0;
      [0, 2, 4].forEach((s, i) => voice({ type: "triangle", from: hz(PENTA[(k + s) % PENTA.length]), time: 0.22, gain: 0.07, at: i * 0.045, send: 0.35, pan: pan * 0.5 }));
      voice({ type: "sine", from: hz(PENTA[k] - 12), time: 0.3, gain: 0.05, send: 0.2 });
      break;
    }
    case "picked": [74, 79, 84, 89, 91].forEach((n, i) => voice({ type: "triangle", from: hz(n), time: 0.18, gain: 0.07, at: i * 0.04, send: 0.4 })); break;
    case "broken":
      voice({ type: "sawtooth", from: 220, to: 196, time: 0.35, gain: 0.07, filter: "lowpass", q: 6, filterTo: 600 });
      voice({ type: "sawtooth", from: 207, to: 185, time: 0.35, gain: 0.07, filter: "lowpass", q: 6, filterTo: 600 });
      hiss({ time: 0.2, gain: 0.08, from: 1200, to: 300, q: 8, type: "bandpass" });
      break;
    case "reverted": [91, 86, 81, 74].forEach((n, i) => voice({ type: "triangle", from: hz(n), time: 0.14, gain: 0.07, at: i * 0.05, send: 0.3 })); hiss({ time: 0.35, gain: 0.05, from: 600, to: 6000, type: "bandpass", q: 2 }); break;
    case "star": [86, 91, 93, 98, 103].forEach((n, i) => voice({ type: "sine", from: hz(n), time: 0.3, gain: 0.06, at: i * 0.05, send: 0.6 })); break;
    case "gate":
      hiss({ time: 0.9, gain: 0.18, from: 300, to: 5000, type: "bandpass", q: 1.5, send: 0.5, attack: 0.25 });
      [62, 69, 74, 77].forEach((n) => voice({ type: "sawtooth", from: hz(n), time: 1.2, gain: 0.03, attack: 0.08, filter: "lowpass", filterTo: 800, send: 0.6 }));
      break;
    case "boss": [38, 37, 36].forEach((n, i) => voice({ type: "sawtooth", from: hz(n), time: 1.2, gain: 0.14, at: i * 0.6, attack: 0.08, filter: "lowpass", filterTo: 120, send: 0.5 })); break;
    case "shield-down":
      hiss({ time: 2.2, gain: 0.45, from: 9000, to: 80, send: 0.8 });
      [93, 86, 81, 74, 69].forEach((n, i) => voice({ type: "sine", from: hz(n), to: hz(n - 12), time: 0.7, gain: 0.1, at: i * 0.12, send: 0.6 }));
      duck(0.2, 1.4);
      break;
    case "shield-up": voice({ type: "sine", from: 200, to: 900, time: 0.8, gain: 0.08, send: 0.5 }); break;
    case "dead": voice({ type: "sawtooth", from: 420, to: 38, time: 1.8, gain: 0.16, filter: "lowpass", filterTo: 120, send: 0.5 }); duck(0.2, 2); break;
    case "won": [62, 69, 74, 77, 81, 86].forEach((n, i) => { voice({ type: "sawtooth", from: hz(n), time: 0.9, gain: 0.05, at: i * 0.14, filter: "lowpass", filterTo: 1500, send: 0.6 }); voice({ type: "triangle", from: hz(n + 12), time: 0.6, gain: 0.05, at: i * 0.14 }); }); break;
    case "edit": voice({ type: "triangle", from: 660, to: 990, time: 0.08, gain: 0.04 }); break;
    case "bad-edit": voice({ type: "square", from: 140, time: 0.15, gain: 0.05, filter: "lowpass", filterTo: 200 }); break;
    case "click": voice({ type: "triangle", from: 1200, to: 800, time: 0.04, gain: 0.03 }); break;
  }
}

/* ---- the music: drums, bass, pads, an arpeggio and a lead, scheduled a little ahead */
// Bars as [root note, chord notes]. The flight: Dm, Bb, F, C, then Dm, Bb, C, A.
const FLIGHT = [[38, [62, 65, 69]], [34, [62, 65, 70]], [41, [60, 65, 69]], [36, [60, 64, 67]], [38, [62, 65, 69]], [34, [62, 65, 70]], [36, [60, 64, 67]], [33, [61, 64, 69]]];
// ORIGIN: Dm, Eb, Dm, C#dim.
const ORIGIN = [[38, [62, 65, 69]], [39, [63, 67, 70]], [38, [62, 65, 69]], [37, [61, 64, 67]]];
// A lead of sixteenth steps (null holds nothing), two bars at a time.
const LEAD = [74, null, null, 77, null, 76, 74, null, 72, null, 69, null, 72, 74, null, null, 77, null, 79, null, 81, null, 79, 77, 76, null, 74, null, 76, null, null, null,
  74, null, null, 77, null, 81, 79, null, 77, null, 76, null, 72, null, 74, null, 70, null, 72, null, 74, 77, 76, null, 73, null, null, null, 69, null, null, null];

export function startMusic({ boss = false } = {}) {
  if (!ctx) return;
  stopMusic();
  const bpm = boss ? 146 : 124, step = 60 / bpm / 4, bars = boss ? ORIGIN : FLIGHT;
  let i = 0, next = ctx.currentTime + 0.12;
  const m = musicBus;
  const tick = () => {
    while (next < ctx.currentTime + 0.18) {
      const at = next - ctx.currentTime, barNo = Math.floor(i / 16), bar = bars[barNo % bars.length], s = i % 16, phrase = Math.floor(barNo / 8);
      const intro = barNo < 2;
      // Kick on the beat, snare on two and four, hats between.
      if (s % 4 === 0) { voice({ type: "sine", from: 150, to: 42, time: 0.22, gain: 0.55, at, dest: m }); hiss({ time: 0.01, gain: 0.1, from: 4000, to: 3000, at, dest: m }); }
      if (!intro && s % 8 === 4) { hiss({ time: 0.18, gain: 0.22, from: 6000, to: 1400, at, dest: m, type: "bandpass", q: 0.8, send: 0.25 }); voice({ type: "triangle", from: 220, to: 160, time: 0.08, gain: 0.12, at, dest: m }); }
      if (s % 2 === 1 || boss) hiss({ time: s % 4 === 2 ? 0.06 : 0.025, gain: s % 4 === 2 ? 0.06 : 0.035, from: 11000, to: 8000, at, dest: m, type: "highpass", q: 1 });
      // Bass: an octave pulse, with a filter that opens and closes.
      const bn = bar[0] + (s % 4 === 2 ? 12 : 0) + (boss && s % 8 === 7 ? 1 : 0);
      voice({ type: "sawtooth", from: hz(bn), time: step * 0.9, gain: intro ? 0.08 : 0.16, at, dest: m, filter: "lowpass", q: 4, filterTo: 180 + (s % 4 === 0 ? 900 : 300) });
      // A pad on each bar, slow to come in.
      if (s === 0) for (const n of bar[1]) for (const det of [-9, 9]) voice({ type: "sawtooth", from: hz(n), time: step * 16, gain: 0.018, at, dest: m, attack: step * 5, detune: det, filter: "lowpass", filterTo: 900, send: 0.4 });
      // The arpeggio, up and down the chord, an octave up.
      if (!intro) { const ch = bar[1], up = [0, 1, 2, 1][s % 4], n = ch[up] + 12 + (s >= 8 && !boss ? 12 : 0); voice({ type: "square", from: hz(n), time: step * 0.7, gain: 0.028, at, dest: m, filter: "lowpass", filterTo: 1800, send: 0.3 }); }
      // The lead comes in on every other phrase of eight bars.
      const lead = LEAD[i % LEAD.length];
      if (lead && phrase % 2 === 1) for (const det of [-6, 6]) voice({ type: "sawtooth", from: hz(lead - (boss ? 12 : 0)), time: step * 1.8, gain: 0.03, at, dest: m, attack: 0.01, detune: det, filter: "lowpass", filterTo: 2400, send: 0.45 });
      i++; next += step;
    }
  };
  tick();
  music = setInterval(tick, 40);
}
export function stopMusic() { if (music) clearInterval(music); music = null; }
