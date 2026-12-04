"use client";

class CityAudio {
  private context: AudioContext | null = null;
  private muted = false;

  toggleMuted() {
    this.muted = !this.muted;
    return this.muted;
  }

  get isMuted() {
    return this.muted;
  }

  /** Arms Web Audio from a real browser gesture without producing a sound. */
  arm() {
    this.getContext();
  }

  private getContext() {
    if (this.muted || typeof window === "undefined") return null;
    if (!this.context) {
      const AudioContextConstructor = window.AudioContext ??
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextConstructor) return null;
      this.context = new AudioContextConstructor();
    }
    if (this.context.state === "suspended") void this.context.resume();
    return this.context;
  }

  private tone(start: number, end: number, duration: number, delay = 0) {
    const context = this.getContext();
    if (!context) return;
    const at = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(start, at);
    oscillator.frequency.exponentialRampToValueAtTime(end, at + duration);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.09, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + duration + 0.03);
  }

  select() {
    this.tone(420, 620, 0.08);
  }

  decisionChime() {
    this.tone(660, 880, 0.12);
    this.tone(880, 1_100, 0.14, 0.1);
  }

  action(action: "approve" | "exorcise" | "bury" | "revive") {
    const notes = {
      approve: [523, 784],
      exorcise: [740, 1200],
      bury: [250, 90],
      revive: [240, 660],
    } as const;
    const [start, end] = notes[action];
    this.tone(start, end, 0.22);
    if (action === "approve" || action === "revive") this.tone(end, end * 1.2, 0.17, 0.1);
  }
}

export const cityAudio = new CityAudio();
