/**
 * Zero-asset Web Audio API synthesizer for Chronos Dysphoria:
 * 1) Mechanical Escapement Click: 12ms bandpass-filtered white noise (2400 Hz)
 *    triggered on every discrete balance wheel tooth step.
 * 2) Magnetic Core Resonance: Dual detuned low-frequency sine oscillators
 *    (55 Hz & 55.5 Hz) through a dynamic low-pass filter that opens during Surge.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;
  private oscA: OscillatorNode | null = null;
  private oscB: OscillatorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = false;
  private lastTickTime = 0;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public toggle(): boolean {
    if (this.enabled) {
      this.disable();
    } else {
      this.enable();
    }
    return this.enabled;
  }

  public enable(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.setupGraph(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    this.enabled = true;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.32, now, 0.08);
    }
  }

  public disable(): void {
    this.enabled = false;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.06);
    }
  }

  private setupGraph(ctx: AudioContext): void {
    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(ctx.destination);
    this.masterGain = masterGain;

    // 1. Pre-generate 24ms white-noise buffer for crisp 12ms brass escapement clicks
    const sampleCount = Math.floor(ctx.sampleRate * 0.024);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;

    // 2. Magnetic Core Resonance: 55 Hz + 55.5 Hz detuned sine oscillators
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 130;
    droneFilter.Q.value = 2.8;

    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.22;

    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.value = 55.0;

    const oscB = ctx.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.value = 55.5;

    oscA.connect(droneFilter);
    oscB.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneGain.connect(masterGain);

    oscA.start();
    oscB.start();

    this.droneFilter = droneFilter;
    this.droneGain = droneGain;
    this.oscA = oscA;
    this.oscB = oscB;
  }

  /**
   * Triggers a 12ms bandpass-filtered (2400 Hz) white-noise burst simulating a
   * crisp Swiss brass escapement click.
   */
  public triggerEscapementTick(accent = 1.0): void {
    if (!this.enabled || !this.ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = this.ctx.currentTime;
    // Prevent ultrasonic click pileups during extreme velocity bursts
    if (now - this.lastTickTime < 0.045) return;
    this.lastTickTime = now;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bandpass = this.ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 2400 + (Math.random() - 0.5) * 140;
    bandpass.Q.value = 6.5;

    const env = this.ctx.createGain();
    const peak = Math.min(0.45, 0.24 * accent);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(peak, now + 0.0015);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.012);

    src.connect(bandpass);
    bandpass.connect(env);
    env.connect(this.masterGain);

    src.start(now);
    src.stop(now + 0.015);
  }

  /**
   * Modulates core resonance low-pass cutoff and subtle harmonic swell in real time.
   */
  public updateResonance(surgeEnergy: number, velocity: number): void {
    if (!this.enabled || !this.ctx || !this.droneFilter || !this.droneGain) return;
    const now = this.ctx.currentTime;
    const targetCutoff = 120 + velocity * 35 + surgeEnergy * 620;
    const targetGain = 0.20 + surgeEnergy * 0.22;
    this.droneFilter.frequency.setTargetAtTime(targetCutoff, now, 0.08);
    this.droneGain.gain.setTargetAtTime(targetGain, now, 0.08);
  }

  /**
   * Triggers a deep electromagnetic sub-pulse sweep when Space Surge fires.
   */
  public triggerSurgePulse(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.65);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + 0.65);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.36, now + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.72);
  }

  public dispose(): void {
    this.enabled = false;
    try {
      this.oscA?.stop();
      this.oscB?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore already-closed audio context errors
    }
    this.ctx = null;
  }
}
