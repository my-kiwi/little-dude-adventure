import type { SurfaceType } from './types';

class MeadowAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private started = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.windGain && this.ctx) {
      this.windGain.gain.setTargetAtTime(muted ? 0 : 0.025, this.ctx.currentTime, 0.25);
    }
  }

  public unlock(): void {
    if (this.started && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.started = true;
      this.buildNoiseBuffer();
      this.startAmbientWind();
    } catch {
      // Audio unavailable in restricted sandbox
    }
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      data[i] = last * 3.0;
    }
    this.noiseBuffer = buf;
  }

  private startAmbientWind(): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 380;
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.value = this.muted ? 0 : 0.02;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();

    this.windFilter = filter;
    this.windGain = gain;
  }

  public updateWind(strength: number): void {
    if (!this.ctx || !this.windFilter || !this.windGain) return;
    const t = this.ctx.currentTime;
    this.windFilter.frequency.setTargetAtTime(260 + strength * 320, t, 0.4);
    if (!this.muted) {
      this.windGain.gain.setTargetAtTime(0.012 + strength * 0.028, t, 0.4);
    }
  }

  public playFootstep(surface: SurfaceType): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    if (surface === 'wood') {
      filter.type = 'bandpass';
      filter.frequency.value = 240 + Math.random() * 60;
      filter.Q.value = 3.2;
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    } else if (surface === 'stone') {
      filter.type = 'highpass';
      filter.frequency.value = 600 + Math.random() * 200;
      gain.gain.setValueAtTime(0.055, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    } else if (surface === 'water') {
      filter.type = 'bandpass';
      filter.frequency.value = 950 + Math.random() * 350;
      filter.Q.value = 2;
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    } else {
      // grass / dirt
      filter.type = 'bandpass';
      filter.frequency.value = surface === 'dirt' ? 420 : 650 + Math.random() * 200;
      filter.Q.value = 1.0;
      gain.gain.setValueAtTime(0.042, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    }

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t, Math.random() * 1.2, 0.13);
  }

  public playCollect(kind: 'berry' | 'acorn' | 'flower' | 'pebble' | 'ribbon'): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    if (kind === 'ribbon') {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        this.tone(freq, t + i * 0.065, 0.45, 'triangle', 0.09);
      });
      return;
    }
    const base = { berry: 587.33, acorn: 493.88, flower: 659.25, pebble: 739.99 }[kind];
    this.tone(base, t, 0.14, 'triangle', 0.09);
    this.tone(base * 1.25, t + 0.055, 0.22, 'sine', 0.075);
  }

  public playHop(): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.11);
    gain.gain.setValueAtTime(0.065, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  public playBounce(): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.15);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.28);
    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.31);
  }

  public playFireIgnite(): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(300, t);
    filter.frequency.exponentialRampToValueAtTime(1200, t + 0.15);
    filter.frequency.exponentialRampToValueAtTime(280, t + 0.45);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.13, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t, 0, 0.5);
    this.tone(440, t + 0.08, 0.3, 'triangle', 0.055);
    this.tone(554.37, t + 0.16, 0.38, 'sine', 0.045);
  }

  public playBell(): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const partials = [
      { f: 523.25, d: 1.4, g: 0.085 },
      { f: 1046.5, d: 1.0, g: 0.04 },
      { f: 1568.0, d: 0.7, g: 0.025 },
      { f: 659.25, d: 1.2, g: 0.03 },
    ];
    for (const p of partials) {
      this.tone(p.f, t, p.d, 'sine', p.g);
    }
  }

  public playSkip(bounceIdx: number): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const freq = 340 + bounceIdx * 95;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.45, t + 0.055);
    gain.gain.setValueAtTime(0.075, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  public playRustle(): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100 + Math.random() * 400;
    filter.Q.value = 0.8;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t, Math.random() * 0.8, 0.18);
  }

  public playKiteToggle(launching: boolean): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    if (launching) {
      this.tone(392, t, 0.14, 'triangle', 0.06);
      this.tone(523.25, t + 0.06, 0.22, 'sine', 0.055);
    } else {
      this.tone(440, t, 0.12, 'triangle', 0.055);
      this.tone(330, t + 0.055, 0.18, 'sine', 0.045);
    }
  }

  public playWindChime(): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const chord = [587.33, 739.99, 880, 1174.66];
    chord.forEach((f, i) => {
      this.tone(f, t + i * 0.08, 0.75, 'sine', 0.048);
    });
  }

  public playBirdChirp(): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const base = 1800 + Math.random() * 550;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 1.28, t + 0.045);
    osc.frequency.exponentialRampToValueAtTime(base * 0.92, t + 0.095);
    gain.gain.setValueAtTime(0.018, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  private tone(freq: number, start: number, dur: number, type: OscillatorType, vol: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }
}

export const sound = new MeadowAudio();
