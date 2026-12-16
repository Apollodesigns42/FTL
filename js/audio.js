'use strict';
// ======================================================================
//  Audio: Soundeffekte und generative Musik (Web Audio, ohne Dateien)
// ======================================================================

const Sfx = {
  ac: null, muted: false, musicOn: true,
  master: null, sfxBus: null, musicBus: null, reverb: null, delay: null, noiseBuf: null,
  last: {},

  unlock() {
    if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return; }
    try { this.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ac = null; return; }
    const ac = this.ac;
    try {
      const st = JSON.parse(localStorage.getItem('sternenflucht_audio') || '{}');
      if (st.muted != null) this.muted = st.muted;
      if (st.musicOn != null) this.musicOn = st.musicOn;
    } catch (e) { /* egal */ }
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25;
    this.master = ac.createGain(); this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(comp); comp.connect(ac.destination);
    this.sfxBus = ac.createGain(); this.sfxBus.gain.value = 0.8; this.sfxBus.connect(this.master);
    this.musicBus = ac.createGain(); this.musicBus.gain.value = this.musicOn ? 0.32 : 0; this.musicBus.connect(this.master);
    // Hall (künstliche Impulsantwort)
    this.reverb = ac.createConvolver();
    this.reverb.buffer = this.makeImpulse(3.2, 2.6);
    const rvOut = ac.createGain(); rvOut.gain.value = 0.55;
    this.reverb.connect(rvOut); rvOut.connect(this.master);
    // Echo für die Musik
    this.delay = ac.createDelay(2);
    this.delay.delayTime.value = 0.375;
    const fb = ac.createGain(); fb.gain.value = 0.38;
    const dlp = ac.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2400;
    this.delay.connect(dlp); dlp.connect(fb); fb.connect(this.delay);
    dlp.connect(this.musicBus); dlp.connect(this.reverb);
    // Rauschen
    const len = ac.sampleRate * 2;
    this.noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    Music.start();
  },
  makeImpulse(dur, decay) {
    const ac = this.ac, len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay) * (i < 80 ? i / 80 : 1);
    }
    return buf;
  },
  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ac.currentTime, 0.05);
    this.save();
  },
  setMusic(on) {
    this.musicOn = on;
    if (this.musicBus) this.musicBus.gain.setTargetAtTime(on ? 0.32 : 0, this.ac.currentTime, 0.3);
    this.save();
  },
  save() { try { localStorage.setItem('sternenflucht_audio', JSON.stringify({ muted: this.muted, musicOn: this.musicOn })); } catch (e) { /* egal */ } },

  // ---------- Bausteine ----------
  out(pan, wet) {
    const ac = this.ac;
    const g = ac.createGain();
    let node = g;
    if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan || 0; g.connect(p); node = p; }
    node.connect(this.sfxBus);
    if (wet) { const s = ac.createGain(); s.gain.value = wet; node.connect(s); s.connect(this.reverb); }
    return g;
  },
  osc(type, f0, f1, t, dur, vol, dest, opt) {
    const ac = this.ac;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur * (opt && opt.bend || 1));
    if (opt && opt.detune) o.detune.value = opt.detune;
    const a = (opt && opt.attack) || 0.004;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.05);
    return o;
  },
  noise(t, dur, vol, dest, type, f0, f1, q) {
    const ac = this.ac;
    const src = ac.createBufferSource(); src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ac.createBiquadFilter(); f.type = type || 'lowpass'; f.Q.value = q || 0.8;
    f.frequency.setValueAtTime(f0 || 1200, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
  },

  // ---------- Soundeffekte ----------
  play(kind, opt) {
    if (this.muted || !this.ac) return;
    const now = this.ac.currentTime;
    // gleiche Effekte nicht zu dicht stapeln
    if (this.last[kind] && now - this.last[kind] < 0.035) return;
    this.last[kind] = now;
    const pan = opt && opt.pan != null ? opt.pan : 0;
    const t = now + 0.005;
    try {
      switch (kind) {
        case 'laser': {
          const o = this.out(pan, 0.25);
          this.osc('sawtooth', 2200, 260, t, 0.2, 0.09, o, { bend: 0.8 });
          this.osc('square', 1650, 200, t, 0.16, 0.05, o, { detune: 12 });
          this.osc('sine', 900, 120, t, 0.22, 0.12, o);
          this.noise(t, 0.05, 0.08, o, 'highpass', 3000);
          break;
        }
        case 'heavy': {
          const o = this.out(pan, 0.3);
          this.osc('sawtooth', 1200, 110, t, 0.32, 0.11, o, { bend: 0.7 });
          this.osc('sine', 180, 45, t, 0.3, 0.3, o);
          this.noise(t, 0.12, 0.12, o, 'bandpass', 1800, 400, 1.2);
          break;
        }
        case 'flak': {
          const o = this.out(pan, 0.25);
          for (let i = 0; i < 3; i++) {
            this.noise(t + i * 0.06, 0.14, 0.22, o, 'bandpass', 1400, 300, 1.5);
            this.osc('sine', 160, 50, t + i * 0.06, 0.12, 0.2, o);
          }
          break;
        }
        case 'ion': {
          const o = this.out(pan, 0.45);
          const m = this.osc('sine', 260, 1400, t, 0.45, 0.13, o, { attack: 0.02 });
          const lfo = this.ac.createOscillator(), lg = this.ac.createGain();
          lfo.frequency.value = 38; lg.gain.value = 120; lfo.connect(lg); lg.connect(m.frequency);
          lfo.start(t); lfo.stop(t + 0.5);
          this.noise(t, 0.35, 0.05, o, 'highpass', 5000);
          break;
        }
        case 'missile': {
          const o = this.out(pan, 0.35);
          this.noise(t, 0.9, 0.28, o, 'bandpass', 400, 2600, 0.9);
          this.osc('sine', 120, 40, t, 0.35, 0.35, o);
          this.osc('sawtooth', 90, 300, t, 0.8, 0.03, o);
          break;
        }
        case 'beam': {
          const o = this.out(pan, 0.5);
          const f = this.ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(600, t); f.frequency.linearRampToValueAtTime(3200, t + 0.3); f.frequency.linearRampToValueAtTime(800, t + 0.8);
          f.connect(o);
          for (const [fr, dt] of [[110, 0], [110, 9], [220, -7], [330, 4]]) this.osc('sawtooth', fr, fr * 0.97, t, 0.85, 0.05, f, { detune: dt, attack: 0.05 });
          this.noise(t, 0.8, 0.05, o, 'bandpass', 3000, 1500, 2);
          break;
        }
        case 'hit': {
          const o = this.out(pan, 0.45);
          this.noise(t, 0.6, 0.45, o, 'lowpass', 3200, 160);
          this.osc('sine', 110, 32, t, 0.5, 0.55, o);
          this.osc('triangle', 70, 30, t + 0.02, 0.7, 0.25, o);
          for (let i = 0; i < 4; i++) this.noise(t + 0.05 + Math.random() * 0.25, 0.05, 0.08, o, 'highpass', 2500);
          break;
        }
        case 'ionhit': {
          const o = this.out(pan, 0.5);
          this.osc('square', 1800, 220, t, 0.3, 0.05, o);
          this.noise(t, 0.4, 0.12, o, 'highpass', 4000, 1200);
          break;
        }
        case 'shield': {
          const o = this.out(pan, 0.6);
          this.osc('sine', 980, 760, t, 0.5, 0.11, o);
          this.osc('sine', 1470, 1180, t, 0.4, 0.06, o, { detune: 6 });
          this.osc('triangle', 2940, 2400, t, 0.18, 0.03, o);
          this.noise(t, 0.12, 0.06, o, 'bandpass', 5000, 2500, 3);
          break;
        }
        case 'boom': {
          const o = this.out(pan, 0.7);
          this.noise(t, 2.6, 0.7, o, 'lowpass', 2400, 60);
          this.osc('sine', 80, 24, t, 2.2, 0.8, o, { attack: 0.01 });
          this.osc('triangle', 50, 22, t + 0.05, 2.4, 0.4, o);
          for (let i = 0; i < 12; i++) this.noise(t + 0.1 + Math.random() * 1.6, 0.08 + Math.random() * 0.2, 0.15, o, 'bandpass', 800 + Math.random() * 2000, 200, 1.5);
          break;
        }
        case 'click': {
          const o = this.out(0, 0.08);
          this.osc('sine', 1300, 900, t, 0.06, 0.05, o);
          this.osc('triangle', 2600, 2000, t, 0.03, 0.015, o);
          break;
        }
        case 'buy': {
          const o = this.out(0, 0.5);
          this.osc('triangle', 1046.5, 1046.5, t, 0.35, 0.09, o);
          this.osc('triangle', 1568, 1568, t + 0.08, 0.5, 0.08, o);
          this.osc('sine', 2093, 2093, t + 0.16, 0.6, 0.05, o);
          break;
        }
        case 'jump': {
          const o = this.out(0, 0.8);
          this.noise(t, 1.6, 0.35, o, 'bandpass', 200, 5000, 1.2);
          this.osc('sawtooth', 70, 1800, t, 1.4, 0.06, o, { attack: 0.3 });
          this.osc('sine', 55, 30, t + 1.0, 1.2, 0.45, o, { attack: 0.02 });
          break;
        }
        case 'teleport': {
          const o = this.out(pan, 0.7);
          [523, 659, 784, 1046, 1318].forEach((f, i) => this.osc('sine', f, f * 1.01, t + i * 0.05, 0.45, 0.06, o, { attack: 0.01 }));
          this.noise(t, 0.6, 0.06, o, 'highpass', 6000, 2000);
          break;
        }
        case 'cloak': {
          const o = this.out(0, 0.7);
          this.noise(t, 1.0, 0.18, o, 'bandpass', 3000, 300, 2);
          this.osc('sine', 880, 220, t, 1.0, 0.08, o, { attack: 0.05 });
          break;
        }
        case 'alarm': {
          const o = this.out(0, 0.3);
          const f = this.ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800; f.connect(o);
          for (let i = 0; i < 3; i++) {
            this.osc('square', 660, 660, t + i * 0.5, 0.24, 0.05, f, { attack: 0.02 });
            this.osc('square', 520, 520, t + i * 0.5 + 0.25, 0.24, 0.05, f, { attack: 0.02 });
          }
          break;
        }
      }
    } catch (e) { /* Audio ist optional */ }
  },
};

// ---------- Generative Musik ----------
const Music = {
  started: false, timer: null, nextT: 0, step: 0, chordIdx: 0, intensity: 0, padNodes: [],
  // Akkorde (MIDI-Noten) – ruhig, weit, leicht melancholisch
  calm: [[45, 52, 57, 60, 64], [41, 48, 53, 57, 64], [48, 55, 60, 64, 67], [43, 50, 55, 59, 62]],
  tense: [[45, 52, 57, 60, 63], [44, 51, 56, 60, 63], [41, 48, 53, 56, 60], [43, 50, 55, 58, 62]],
  mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); },
  start() {
    if (this.started || !Sfx.ac) return;
    this.started = true;
    this.nextT = Sfx.ac.currentTime + 0.2;
    this.timer = setInterval(() => this.schedule(), 120);
  },
  schedule() {
    const ac = Sfx.ac;
    if (!ac || ac.state !== 'running') return;
    const want = (typeof game !== 'undefined' && game.inCombat) ? 1 : 0;
    this.intensity += (want - this.intensity) * 0.08;
    const beat = 0.5 - this.intensity * 0.08; // Achtel
    while (this.nextT < ac.currentTime + 0.35) {
      this.playStep(this.nextT, beat);
      this.nextT += beat;
      this.step++;
    }
  },
  playStep(t, beat) {
    const bar = 16; // Schritte pro Akkord
    const tense = this.intensity > 0.5;
    const prog = tense ? this.tense : this.calm;
    if (this.step % bar === 0) {
      this.chordIdx = (this.chordIdx + 1) % prog.length;
      this.pad(prog[this.chordIdx], t, beat * bar);
    }
    const chord = prog[this.chordIdx];
    // Bass
    if (this.step % 4 === 0) this.bass(chord[0] - 12, t, beat * (tense ? 1.6 : 3.6), tense ? 0.16 : 0.12);
    // Arpeggio (sparsam, im Kampf dichter)
    const p = tense ? 0.6 : 0.28;
    if (Math.random() < p) {
      const n = chord[1 + Math.floor(Math.random() * (chord.length - 1))] + 12 * (Math.random() < 0.4 ? 1 : 0);
      this.pluck(n, t, tense ? 0.05 : 0.045);
    }
    // Schlagzeug im Kampf
    if (this.intensity > 0.25) {
      const v = this.intensity;
      if (this.step % 4 === 0) this.kick(t, 0.5 * v);
      if (this.step % 8 === 4) this.snare(t, 0.16 * v);
      if (this.step % 2 === 1) this.hat(t, 0.05 * v);
    }
  },
  pad(chord, t, dur) {
    const ac = Sfx.ac;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.7;
    f.frequency.setValueAtTime(500, t);
    f.frequency.linearRampToValueAtTime(1100 + this.intensity * 900, t + dur * 0.5);
    f.frequency.linearRampToValueAtTime(600, t + dur + 2);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 2.2);
    g.gain.setValueAtTime(0.11, t + dur - 0.5);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 2.5);
    f.connect(g); g.connect(Sfx.musicBus);
    const wet = ac.createGain(); wet.gain.value = 0.9; g.connect(wet); wet.connect(Sfx.reverb);
    for (const n of chord.slice(1)) {
      for (const dt of [-8, 7]) {
        const o = ac.createOscillator(); o.type = 'sawtooth';
        o.frequency.value = this.mtof(n); o.detune.value = dt;
        const og = ac.createGain(); og.gain.value = 0.06;
        o.connect(og); og.connect(f);
        o.start(t); o.stop(t + dur + 2.6);
      }
    }
  },
  bass(n, t, dur, vol) {
    const ac = Sfx.ac;
    const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
    o.type = 'triangle'; o.frequency.value = this.mtof(n);
    f.type = 'lowpass'; f.frequency.value = 380;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(Sfx.musicBus);
    o.start(t); o.stop(t + dur + 0.05);
  },
  pluck(n, t, vol) {
    const ac = Sfx.ac;
    const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
    o.type = 'triangle'; o.frequency.value = this.mtof(n);
    o2.type = 'sine'; o2.frequency.value = this.mtof(n) * 2.001;
    f.type = 'lowpass'; f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.6);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
    const g2 = ac.createGain(); g2.gain.value = 0.35;
    o.connect(f); o2.connect(g2); g2.connect(f); f.connect(g);
    g.connect(Sfx.musicBus); g.connect(Sfx.delay);
    const wet = ac.createGain(); wet.gain.value = 0.6; g.connect(wet); wet.connect(Sfx.reverb);
    o.start(t); o2.start(t); o.stop(t + 1.4); o2.stop(t + 1.4);
  },
  kick(t, vol) {
    const ac = Sfx.ac;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g); g.connect(Sfx.musicBus); o.start(t); o.stop(t + 0.4);
  },
  snare(t, vol) { Sfx.noise(t, 0.2, vol, Sfx.musicBus, 'bandpass', 1900, 900, 0.9); },
  hat(t, vol) { Sfx.noise(t, 0.05, vol, Sfx.musicBus, 'highpass', 7000); },
};
