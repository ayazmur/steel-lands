export type SfxId = "bow" | "spear" | "jump" | "dodge" | "scan" | "trap" | "hit" | "weak" | "hurt" | "pickup" | "ui" | "explosion" | "win" | "lose" | "gate";

const MUTE_KEY = "steel-lands.muted.v1";

function readMuted(): boolean {
  try { return localStorage.getItem(MUTE_KEY) === "1"; } catch { return false; }
}

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private music: { low: OscillatorNode; high: OscillatorNode; pulse: OscillatorNode; gain: GainNode } | null = null;
  private disposed = false;
  muted = readMuted();

  private readonly unlock = () => {
    this.ensureCtx();
    window.removeEventListener("pointerdown", this.unlock);
    window.removeEventListener("keydown", this.unlock);
  };

  constructor() {
    window.addEventListener("pointerdown", this.unlock);
    window.addEventListener("keydown", this.unlock);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener("pointerdown", this.unlock);
    window.removeEventListener("keydown", this.unlock);
    if (this.music) {
      for (const osc of [this.music.low, this.music.high, this.music.pulse]) { try { osc.stop(); } catch { /* already stopped */ } }
      this.music.gain.disconnect();
      this.music = null;
    }
    this.master?.disconnect();
    this.master = null;
    if (this.ctx && this.ctx.state !== "closed") void this.ctx.close();
    this.ctx = null;
  }

  private ensureCtx(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.42;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try { localStorage.setItem(MUTE_KEY, this.muted ? "1" : "0"); } catch { /* session-only fallback */ }
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.02);
    return this.muted;
  }

  private tone(type: OscillatorType, f0: number, f1: number, duration: number, volume: number, delay = 0): void {
    if (this.disposed || this.muted) return;
    const ctx = this.ensureCtx();
    if (!this.master) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, f0), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + duration);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + Math.min(0.018, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  sfx(id: SfxId): void {
    switch (id) {
      case "bow": this.tone("triangle", 620, 150, 0.11, 0.18); this.tone("sine", 1100, 500, 0.07, 0.08); break;
      case "spear": this.tone("sawtooth", 190, 65, 0.13, 0.14); break;
      case "jump": this.tone("sine", 170, 340, 0.12, 0.1); break;
      case "dodge": this.tone("triangle", 320, 80, 0.18, 0.13); break;
      case "scan": this.tone("sine", 320, 1240, 0.38, 0.12); this.tone("sine", 640, 1480, 0.25, 0.05, 0.08); break;
      case "trap": this.tone("square", 90, 260, 0.24, 0.14); break;
      case "hit": this.tone("square", 150, 55, 0.1, 0.16); break;
      case "weak": this.tone("sine", 820, 1320, 0.12, 0.16); this.tone("square", 180, 80, 0.14, 0.1); break;
      case "hurt": this.tone("sawtooth", 130, 45, 0.25, 0.18); break;
      case "pickup": this.tone("sine", 620, 990, 0.12, 0.13); this.tone("sine", 880, 1320, 0.12, 0.08, 0.07); break;
      case "ui": this.tone("sine", 390, 540, 0.06, 0.1); break;
      case "explosion": this.tone("sawtooth", 120, 24, 0.42, 0.25); this.tone("square", 70, 30, 0.25, 0.12); break;
      case "gate": this.tone("sine", 180, 720, 0.5, 0.12); break;
      case "win": [523, 659, 784, 1046].forEach((f, i) => this.tone("sine", f, f * 1.02, 0.45, 0.1, i * 0.12)); break;
      case "lose": this.tone("sawtooth", 220, 48, 0.75, 0.16); break;
    }
  }

  startMusic(): void {
    if (this.disposed || this.music) return;
    const ctx = this.ensureCtx();
    if (!this.master) return;
    const gain = ctx.createGain();
    gain.gain.value = 0.055;
    gain.connect(this.master);
    const low = ctx.createOscillator();
    const high = ctx.createOscillator();
    const pulse = ctx.createOscillator();
    low.type = "sine"; low.frequency.value = 55;
    high.type = "triangle"; high.frequency.value = 110;
    pulse.type = "sine"; pulse.frequency.value = 0.18;
    const pulseGain = ctx.createGain(); pulseGain.gain.value = 0.018;
    pulse.connect(pulseGain).connect(gain.gain);
    low.connect(gain); high.connect(gain);
    low.start(); high.start(); pulse.start();
    this.music = { low, high, pulse, gain };
  }

  setIntensity(value: number): void {
    if (!this.music || !this.ctx) return;
    const intensity = PhaserClamp(value);
    this.music.high.detune.setTargetAtTime(intensity * 700, this.ctx.currentTime, 0.4);
    this.music.gain.gain.setTargetAtTime(0.045 + intensity * 0.045, this.ctx.currentTime, 0.4);
  }
}

function PhaserClamp(value: number): number { return Math.max(0, Math.min(1, value)); }
