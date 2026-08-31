import { Injectable } from '@angular/core';

const MUTE_KEY = 'it-ticket-notification-sound-muted';

@Injectable({ providedIn: 'root' })
export class NotificationSoundService {
  private audioContext: AudioContext | null = null;
  private unlocked = false;
  private lastPlayedAt = 0;
  private muted = this.readMuted();

  constructor() {
    // Browser อนุญาตเสียงหลัง user gesture เท่านั้น - ปลดล็อกอัตโนมัติจากการคลิก/แตะครั้งแรก
    const unlock = () => {
      this.unlock();
      document.removeEventListener('pointerdown', unlock);
      document.removeEventListener('keydown', unlock);
    };
    document.addEventListener('pointerdown', unlock, { once: true, passive: true });
    document.addEventListener('keydown', unlock, { once: true, passive: true });
  }

  get isMuted(): boolean {
    return this.muted;
  }

  toggleMuted(): boolean {
    this.muted = !this.muted;
    localStorage.setItem(MUTE_KEY, String(this.muted));
    return this.muted;
  }

  play(): void {
    if (this.muted || !this.unlocked || typeof window === 'undefined') return;
    const now = Date.now();
    if (now - this.lastPlayedAt < 700) return;
    this.lastPlayedAt = now;

    const context = this.audioContext;
    if (!context) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const compressor = context.createDynamicsCompressor();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(820, context.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(1120, context.currentTime + 0.12);
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    // เสียงแจ้งเตือนต้องได้ยินชัดแม้เปิดเสียงเครื่องไว้ระดับกลาง
    const isMobile = window.matchMedia?.('(max-width: 640px)').matches ?? false;
    const peakGain = isMobile ? 0.86 : 0.56;
    gain.gain.exponentialRampToValueAtTime(peakGain, context.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.34);
    compressor.threshold.setValueAtTime(isMobile ? -12 : -9, context.currentTime);
    compressor.knee.setValueAtTime(18, context.currentTime);
    compressor.ratio.setValueAtTime(isMobile ? 3.5 : 2.5, context.currentTime);
    compressor.attack.setValueAtTime(0.003, context.currentTime);
    compressor.release.setValueAtTime(0.12, context.currentTime);
    oscillator.connect(gain);
    gain.connect(compressor);
    compressor.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.36);
    if (context.state === 'suspended') void context.resume();
  }

  private unlock(): void {
    if (this.unlocked || typeof window === 'undefined') return;
    const AudioContextCtor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return;
    this.audioContext = new AudioContextCtor();
    void this.audioContext.resume();
    this.unlocked = true;
  }

  private readMuted(): boolean {
    try {
      return localStorage.getItem(MUTE_KEY) === 'true';
    } catch {
      return false;
    }
  }
}
