import type { LanguageCode, VoiceGender } from '../../Shared/Enums/GameEnums.js';

class GameAudioEngine {
  private ctx: AudioContext | null = null;
  public muted = false;
  public volume = 0.65;
  public voiceGender: VoiceGender = 'FEMALE';
  public voiceSpeed = 1.0;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playTone(freq: number, durationSec: number, type: OscillatorType = 'sine', gainScale = 0.2): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(this.volume * gainScale, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationSec);
  }

  public playClueDiscovered(): void {
    this.playTone(523.25, 0.25, 'triangle', 0.25);
    setTimeout(() => this.playTone(659.25, 0.35, 'triangle', 0.25), 110);
    setTimeout(() => this.playTone(783.99, 0.45, 'sine', 0.22), 230);
  }

  public playTrapWarning(): void {
    this.playTone(165, 0.35, 'sawtooth', 0.18);
    setTimeout(() => this.playTone(130, 0.4, 'sawtooth', 0.18), 220);
  }

  public playPuzzleSolved(): void {
    [440, 554.37, 659.25, 880].forEach((freq, idx) => {
      setTimeout(() => this.playTone(freq, 0.45, 'triangle', 0.25), idx * 110);
    });
  }

  public playError(): void {
    this.playTone(190, 0.25, 'square', 0.15);
  }

  public speakNarration(text: string, lang: LanguageCode = 'en'): void {
    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang;
      utter.rate = this.voiceSpeed;
      utter.volume = this.volume;
      utter.pitch = this.voiceGender === 'MALE' ? 0.82 : 1.12;

      const voices = window.speechSynthesis.getVoices();
      const langVoices = voices.filter((v) => v.lang.toLowerCase().startsWith(lang));
      if (langVoices.length > 0) {
        const preferred = langVoices.find((v) =>
          this.voiceGender === 'MALE'
            ? /male|david|mark|daniel|ravi/i.test(v.name)
            : /female|zira|samantha|heera|aria/i.test(v.name),
        );
        utter.voice = preferred || langVoices[0];
      }
      window.speechSynthesis.speak(utter);
    } catch {
      // Fallback: subtitles remain visible
    }
  }

  public stopNarration(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }
}

export const audioEngine = new GameAudioEngine();
