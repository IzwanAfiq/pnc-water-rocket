// All music and sound effects are synthesised here, so there are no audio files to licence or load.
let ac, musicBus, sfxBus, noiseBuf, timer, song = null, step = 0, nextT = 0;
export const prefs = { music: true, sfx: true };
try { Object.assign(prefs, JSON.parse(localStorage.getItem('pncwr-audio') || '{}')); } catch {}

export function unlock() {
  if (ac) { ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  const comp = ac.createDynamicsCompressor(); comp.connect(ac.destination);
  musicBus = ac.createGain(); sfxBus = ac.createGain();
  musicBus.connect(comp); sfxBus.connect(comp);
  apply();
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  timer = setInterval(tick, 40);
}
function apply() {
  if (!ac) return;
  musicBus.gain.value = prefs.music ? 0.32 : 0;
  sfxBus.gain.value = prefs.sfx ? 0.7 : 0;
}
export function toggle(k) {
  prefs[k] = !prefs[k]; apply();
  try { localStorage.setItem('pncwr-audio', JSON.stringify(prefs)); } catch {}
  return prefs[k];
}

const hz = m => 440 * Math.pow(2, (m - 69) / 12);
function tone(bus, t, f, dur, type, vol, { to, lp, att = 0.008 } = {}) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + att);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let out = o;
  if (lp) { const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; o.connect(fl); out = fl; }
  out.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
function noise(bus, t, dur, vol, type, f, to, att = 0.005) {
  const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; s.loop = true; fl.type = type; fl.frequency.setValueAtTime(f, t);
  if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + att);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl); fl.connect(g); g.connect(bus); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
const kick = t => tone(musicBus, t, 140, 0.22, 'sine', 0.9, { to: 42 });
const snare = t => { noise(musicBus, t, 0.16, 0.35, 'highpass', 1500); tone(musicBus, t, 190, 0.1, 'triangle', 0.3); };
const hat = (t, v = 0.12) => noise(musicBus, t, 0.05, v, 'highpass', 7500);

// 16th-note patterns. 0 = rest.
const SONGS = {
  intro: { bpm: 96, len: 128, play(i, t, s) {
    const bar = (i / 16 | 0) % 8, k = i % 16;
    const chord = [[50,57,62,66],[47,54,59,62],[43,50,55,59],[45,52,57,61]][bar % 4];
    if (k === 0) chord.forEach(n => tone(musicBus, t, hz(n), s * 16, 'sawtooth', 0.07, { lp: 1100, att: 0.3 }));
    if (k === 0 || k === 8) tone(musicBus, t, hz(chord[0] - 12), s * 7, 'triangle', 0.45);
    const mel = [[74,0,0,0,78,0,0,0,81,0,0,0,0,0,78,0],[83,0,0,0,0,0,81,0,78,0,0,0,74,0,0,0],
      [79,0,0,0,83,0,0,0,86,0,0,0,0,0,83,0],[85,0,0,0,81,0,0,0,76,0,0,0,81,0,0,0]][bar % 4];
    if (mel[k]) { tone(musicBus, t, hz(mel[k]), s * 5, 'square', 0.1, { lp: 2600, att: 0.03 }); tone(musicBus, t, hz(mel[k] - 12), s * 5, 'sawtooth', 0.08, { lp: 1800, att: 0.04 }); }
    if (bar >= 2 && (k === 0 || k === 10)) kick(t);
    if (bar >= 4 && (k === 4 || k === 12)) snare(t);
    if (bar === 7 && k >= 8) snare(t);
  } },
  game: { bpm: 122, len: 128, play(i, t, s) {
    const bar = (i / 16 | 0) % 8, k = i % 16;
    const root = [45, 45, 41, 41, 48, 48, 43, 43][bar], minor = bar < 2;
    if (k % 4 === 0) kick(t);
    if (k === 4 || k === 12) snare(t);
    if (k % 2 === 0) hat(t, k % 4 === 2 ? 0.16 : 0.07);
    if ([0,3,6,8,11,14].includes(k)) tone(musicBus, t, hz(root - 12), s * 2.2, 'sawtooth', 0.28, { lp: 600 });
    const arp = [0, minor ? 3 : 4, 7, 12][[0,1,2,3,2,1,2,3][k % 8]];
    if (k % 2 === 0) tone(musicBus, t, hz(root + 12 + arp), s * 1.6, 'square', 0.055, { lp: 2400 });
    const lead = [[76,0,0,74,0,0,72,0,0,0,69,0,72,0,74,0],[76,0,0,0,0,0,0,0,81,0,79,0,76,0,0,0],
      [77,0,0,76,0,0,72,0,0,0,69,0,72,0,77,0],[76,0,0,0,72,0,0,0,0,0,0,0,0,0,0,0]][bar % 4];
    if (bar >= 4 && lead[k]) tone(musicBus, t, hz(lead[k]), s * 3, 'triangle', 0.22);
  } },
};
function tick() {
  if (!song || ac.state !== 'running') return;
  const s = 60 / SONGS[song].bpm / 4;
  if (nextT < ac.currentTime) nextT = ac.currentTime + 0.05;
  while (nextT < ac.currentTime + 0.18) {
    SONGS[song].play(step % SONGS[song].len, nextT, s);
    step++; nextT += s;
  }
}
export function music(name) { if (song !== name) { song = name; step = 0; nextT = 0; } }
export const currentSong = () => song;

export function sfx(name) {
  if (!ac || !prefs.sfx) return;
  const t = ac.currentTime, b = sfxBus;
  if (name === 'click') tone(b, t, 660, 0.07, 'triangle', 0.25, { to: 990 });
  if (name === 'pump') { noise(b, t, 0.22, 0.45, 'bandpass', 500, 2200); tone(b, t, 90, 0.12, 'sine', 0.4); }
  if (name === 'vent') noise(b, t, 0.4, 0.3, 'highpass', 3000, 900);
  if (name === 'beep') tone(b, t, 880, 0.15, 'square', 0.12);
  if (name === 'bad') { tone(b, t, 220, 0.3, 'sawtooth', 0.25, { to: 110, lp: 900 }); }
  if (name === 'launch') { noise(b, t, 1.3, 0.9, 'bandpass', 2600, 300); noise(b, t, 0.3, 0.9, 'lowpass', 900); tone(b, t, 300, 0.5, 'sine', 0.3, { to: 1200 }); }
  if (name === 'chute') { noise(b, t, 0.35, 0.6, 'lowpass', 1800, 300); tone(b, t + 0.1, 784, 0.3, 'sine', 0.2); }
  if (name === 'splash') { noise(b, t, 0.5, 0.7, 'lowpass', 2000, 200); tone(b, t, 120, 0.2, 'sine', 0.6, { to: 50 }); }
  if (name === 'crack') for (let i = 0; i < 4; i++) noise(b, t + i * 0.035, 0.05, 0.6, 'highpass', 2500 + i * 700);
  if (name === 'win') { [72,76,79,84].forEach((n, i) => tone(b, t + i * 0.12, hz(n), 0.5, 'square', 0.14, { lp: 3000 })); noise(b, t + 0.2, 1.6, 0.25, 'bandpass', 1400, 900, 0.3); }
}
