// The app's music, made here while it plays: slow, warm chords and a few far bells. It answers to the same calls as the YouTube player in the page, so the game treats both alike.
const PIECES = [
  { root: 130.81, chords: [[0, 7, 16, 23], [-3, 9, 16, 19], [-7, 9, 12, 16], [-5, 7, 14, 17]] },
  { root: 146.83, chords: [[0, 7, 14, 16], [-5, 7, 11, 14], [-3, 4, 12, 16], [-7, 5, 9, 16]] },
  { root: 116.54, chords: [[0, 12, 16, 19], [5, 9, 12, 19], [-3, 7, 12, 16], [-5, 7, 14, 21]] },
  { root: 123.47, chords: [[0, 7, 11, 16], [-7, 5, 12, 16], [0, 7, 14, 19], [-5, 2, 11, 14]] },
];
const BAR = 9, BELLS = [12, 14, 16, 19, 21, 24], LOUD = .16;
export function player(ear, keep) {
  const out = ear.createGain(), warm = ear.createBiquadFilter(), echo = ear.createDelay(2), again = ear.createGain();
  out.gain.value = 0; warm.type = "lowpass"; warm.frequency.value = 1100; echo.delayTime.value = .74; again.gain.value = .42;
  warm.connect(out); warm.connect(echo); echo.connect(again); again.connect(echo); again.connect(out); out.connect(ear.destination);
  let piece = 0, bar = 0, next = 0, timer = 0;
  try { piece = (+localStorage.getItem("climb-song") || 0) % PIECES.length; } catch {}
  const note = (type, f, at, rise, hold, fall, loud) => {
    const o = ear.createOscillator(), g = ear.createGain();
    o.type = type; o.frequency.value = f; o.detune.value = Math.random() * 10 - 5;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + rise); g.gain.setValueAtTime(loud, at + rise + hold); g.gain.linearRampToValueAtTime(0, at + rise + hold + fall);
    o.connect(g).connect(warm); o.start(at); o.stop(at + rise + hold + fall + .1);
  };
  const play = (at) => {
    const { root, chords } = PIECES[piece], chord = chords[bar++ % chords.length], f = (semi) => root * 2 ** (semi / 12);
    for (const semi of chord) { note("triangle", f(semi), at, 3.2, BAR - 3.2, 4, .2); note("sine", f(semi), at, 2.4, BAR - 2.4, 4, .22); }
    note("sine", f(chord[0] - 12), at, 1.6, BAR - 2, 3, .3);
    for (let i = 0; i < 3; i++) if (Math.random() < .6) note("sine", f(BELLS[Math.floor(Math.random() * BELLS.length)] + 12), at + 1 + i * 2.6 + Math.random(), .02, .05, 2.6, .1);
  };
  const ahead = () => { while (next < ear.currentTime + 3) { next = Math.max(next, ear.currentTime + .1); play(next); next += BAR; } };
  const fade = (to, by) => { out.gain.cancelScheduledValues(ear.currentTime); out.gain.setTargetAtTime(to, ear.currentTime, by); };
  return {
    playVideo() { if (timer) return; ahead(); timer = setInterval(ahead, 1000); fade(LOUD, .9); },
    pauseVideo() { clearInterval(timer); timer = 0; fade(0, .12); },
    nextVideo() { piece = (piece + 1) % PIECES.length; bar = 0; next = 0; try { localStorage.setItem("climb-song", piece); } catch {} keep(); if (timer) ahead(); else this.playVideo(); },
    getPlayerState: () => timer ? 1 : 2,
    getPlaylist: () => PIECES,
  };
}
