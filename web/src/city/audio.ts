class CityAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number,
    delay = 0,
    endFreq?: number,
  ) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(40, endFreq),
        now + duration,
      );
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playSelect() {
    this.playTone(520, 0.08, 'triangle', 0.08, 0, 660);
  }

  public playApprove() {
    this.playTone(523.25, 0.14, 'triangle', 0.12, 0);
    this.playTone(659.25, 0.16, 'triangle', 0.12, 0.07);
    this.playTone(783.99, 0.24, 'sine', 0.14, 0.14);
  }

  public playExorcise() {
    this.playTone(680, 0.18, 'sine', 0.13, 0, 1020);
    this.playTone(987.77, 0.26, 'triangle', 0.12, 0.08);
    this.playTone(1318.5, 0.3, 'sine', 0.1, 0.15);
  }

  public playBury() {
    this.playTone(220, 0.24, 'triangle', 0.14, 0, 95);
    this.playTone(146.83, 0.3, 'sine', 0.11, 0.08, 73);
  }

  public playRevive() {
    this.playTone(246.94, 0.22, 'sine', 0.1, 0, 392);
    this.playTone(392.0, 0.24, 'triangle', 0.11, 0.09, 587.33);
    this.playTone(587.33, 0.28, 'sine', 0.12, 0.18);
  }

  public playScan() {
    this.playTone(440, 0.12, 'sine', 0.09, 0, 587.33);
    this.playTone(587.33, 0.14, 'sine', 0.09, 0.11, 880);
  }
}

export const cityAudio = new CityAudioEngine();
