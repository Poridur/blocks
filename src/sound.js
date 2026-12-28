// Blocks – Copyright (C) 2026 Poridur
// SPDX-License-Identifier: GPL-3.0-or-later

// Dezente, synthetisch erzeugte Klänge (keine Audiodateien nötig).
export class Sound {
  constructor(enabled) { this.enabled = enabled; this.ctx = null; }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.idleLater(0);
    }
  }

  // Audio-Hardware nach kurzer Stille wieder schlafen legen (spart Akku auf dem iPad).
  idleLater(secs) {
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.ctx && this.ctx.state === 'running' && this.ctx.suspend(), (secs + 1.5) * 1000);
  }

  tone(freq, { at = 0, dur = 0.12, type = 'sine', gain = 0.08, slide = 0 } = {}) {
    if (!this.enabled() || !this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.idleLater(at + dur);
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }

  pick() { this.tone(660, { dur: 0.05, gain: 0.025 }); }
  place() { this.tone(196, { dur: 0.09, type: 'triangle', gain: 0.12, slide: 0.8 }); }
  fail() { this.tone(150, { dur: 0.08, type: 'triangle', gain: 0.05 }); }
  clear(lines) {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568];
    for (let i = 0; i < Math.min(notes.length, 2 + lines); i++) this.tone(notes[i], { at: i * 0.06, dur: 0.45, gain: 0.05 });
  }
  over() { [392, 329.63, 261.63].forEach((f, i) => this.tone(f, { at: i * 0.18, dur: 0.5, gain: 0.06 })); }
}
