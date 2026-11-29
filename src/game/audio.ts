import { SFX_DATA } from '../data/sfxData';
import type { MapId, SeasonId, WeatherId } from './types';

export type SfxName =
  | 'hoe'
  | 'chop'
  | 'water'
  | 'grass'
  | 'harvest'
  | 'coin'
  | 'ui_ok'
  | 'ui_no'
  | 'sleep'
  | 'emote'
  | 'step'
  | 'slot'
  | 'cast'
  | 'bite'
  | 'catch'
  | 'cook'
  | 'craft'
  | 'bird';

type BgmTrack = 'sunny' | 'peaceful' | 'village' | 'chill' | 'dream';

export interface AudioStatusInfo {
  muted: boolean;
  ctxState: string;
  playingBgm: boolean;
  loadingBgm: boolean;
  trackId: string | null;
  trackLabel: string;
  error: string | null;
}

const TRACK_LABELS: Record<BgmTrack, string> = {
  sunny: 'Pagi Cerah — Field of Dreams',
  peaceful: 'Senja Damai — Lost in the Meadows',
  village: 'Alun-Alun Desa — Town Theme',
  chill: 'Rintik Santai — Cozy Lo-Fi',
  dream: 'Malam Hangat — Snowfall Piano',
};

const STORAGE_MUSIC_KEY = 'ov_audio_v2_music';
const STORAGE_SFX_KEY = 'ov_audio_v2_sfx';
const STORAGE_MUTE_KEY = 'ov_audio_v2_muted';

function base64DataUriToArrayBuffer(dataUri: string): ArrayBuffer {
  const idx = dataUri.indexOf(',');
  const b64 = idx >= 0 ? dataUri.slice(idx + 1) : dataUri;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

class AudioManager {
  private muted = false;
  private unlocked = false;
  private musicVolume = 0.65;
  private sfxVolume = 0.85;

  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private rainGain: GainNode | null = null;

  private currentTrack: BgmTrack | null = null;
  private bgmSource: AudioBufferSourceNode | null = null;
  private bgmBuffers = new Map<string, AudioBuffer>();
  private bgmLoading = new Set<string>();
  private bgmReqSeq = 0;
  private lastError: string | null = null;

  private rainSource: AudioBufferSourceNode | null = null;
  private rainTargetVol = 0;

  private buffers = new Map<SfxName, AudioBuffer>();
  private decoding = new Set<SfxName>();
  private preloadedAll = false;
  private lastStepTime = 0;
  private listeners = new Set<() => void>();

  constructor() {
    try {
      const m = localStorage.getItem(STORAGE_MUSIC_KEY);
      const s = localStorage.getItem(STORAGE_SFX_KEY);
      const mu = localStorage.getItem(STORAGE_MUTE_KEY);
      if (m !== null) this.musicVolume = Math.max(0, Math.min(1, Number(m)));
      if (s !== null) this.sfxVolume = Math.max(0, Math.min(1, Number(s)));
      if (mu === '1') this.muted = true;
    } catch {
      // ignore
    }

    if (typeof window !== 'undefined') {
      const wake = () => this.unlock();
      window.addEventListener('pointerdown', wake, { passive: true, capture: true });
      window.addEventListener('keydown', wake, { passive: true, capture: true });
      window.addEventListener('touchstart', wake, { passive: true, capture: true });
      window.addEventListener('click', wake, { passive: true, capture: true });
    }
  }

  onStateChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emitChange() {
    for (const cb of this.listeners) {
      try {
        cb();
      } catch {
        // ignore
      }
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return null;
        this.ctx = new Ctor();
        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.value = this.muted ? 0 : this.musicVolume;
        this.bgmGain.connect(this.ctx.destination);

        this.rainGain = this.ctx.createGain();
        this.rainGain.gain.value = 0;
        this.rainGain.connect(this.ctx.destination);

        this.ctx.onstatechange = () => {
          if (this.ctx?.state === 'running') {
            this.startDesiredLoopsIfReady();
          }
          this.emitChange();
        };
      }
      return this.ctx;
    } catch (e) {
      this.lastError = e instanceof Error ? e.message : 'AudioContext error';
      return null;
    }
  }

  unlock() {
    this.unlocked = true;
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          this.startDesiredLoopsIfReady();
          this.emitChange();
        })
        .catch(() => {});
    }

    // Play a 1-sample silent buffer once to guarantee iOS Safari / mobile audio unlock
    if (!this.preloadedAll) {
      this.preloadedAll = true;
      try {
        const silent = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = silent;
        src.connect(ctx.destination);
        src.start(0);
      } catch {
        // ignore
      }
      for (const key of Object.keys(SFX_DATA) as SfxName[]) {
        this.decodeSfx(key);
      }
    }

    this.startDesiredLoopsIfReady();
  }

  private startDesiredLoopsIfReady() {
    if (this.muted || !this.unlocked) return;
    if (this.currentTrack && !this.bgmSource) {
      this.ensureBgmPlaying(this.currentTrack);
    }
    if (this.rainTargetVol > 0) {
      this.ensureRainPlaying();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  getMusicVolume(): number {
    return this.musicVolume;
  }

  getSfxVolume(): number {
    return this.sfxVolume;
  }

  getTrackLabel(): string {
    return this.currentTrack ? TRACK_LABELS[this.currentTrack] : 'Belum Diputar';
  }

  getCurrentTrack(): string | null {
    return this.currentTrack;
  }

  getDecodedSfxCount(): number {
    return this.buffers.size;
  }

  getStatus(): AudioStatusInfo {
    const ctxState = this.ctx ? this.ctx.state : 'uninitialized';
    const playingBgm = Boolean(!this.muted && this.bgmSource && ctxState === 'running');
    const loadingBgm = Boolean(this.currentTrack && this.bgmLoading.has(this.currentTrack));
    return {
      muted: this.muted,
      ctxState,
      playingBgm,
      loadingBgm,
      trackId: this.currentTrack,
      trackLabel: this.getTrackLabel(),
      error: this.lastError,
    };
  }

  setMusicVolume(vol: number) {
    this.musicVolume = Math.max(0, Math.min(1, vol));
    this.applyGains();
    if (!this.muted && this.musicVolume > 0 && this.currentTrack && !this.bgmSource) {
      this.ensureBgmPlaying(this.currentTrack);
    }
    try {
      localStorage.setItem(STORAGE_MUSIC_KEY, String(this.musicVolume));
    } catch {
      // ignore
    }
    this.emitChange();
  }

  setSfxVolume(vol: number) {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    try {
      localStorage.setItem(STORAGE_SFX_KEY, String(this.sfxVolume));
    } catch {
      // ignore
    }
    this.emitChange();
  }

  private applyGains() {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (this.bgmGain) {
      const target = this.muted ? 0 : this.musicVolume * 0.72;
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setTargetAtTime(target, now, 0.08);
    }
    if (this.rainGain) {
      const targetRain = this.muted ? 0 : Math.min(0.65, this.rainTargetVol * this.musicVolume * 1.15);
      this.rainGain.gain.cancelScheduledValues(now);
      this.rainGain.gain.setTargetAtTime(targetRain, now, 0.12);
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(STORAGE_MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // ignore
    }
    if (this.muted) {
      this.applyGains();
      this.stopBgmSource();
      this.stopRainSource();
    } else {
      this.unlock();
      this.applyGains();
      if (this.currentTrack) this.ensureBgmPlaying(this.currentTrack);
      if (this.rainTargetVol > 0) this.ensureRainPlaying();
      this.playSfx('ui_ok');
    }
    this.emitChange();
    return this.muted;
  }

  previewNextTrack(): string {
    const order: BgmTrack[] = ['sunny', 'village', 'peaceful', 'chill', 'dream'];
    const curIdx = this.currentTrack ? order.indexOf(this.currentTrack) : -1;
    const next = order[(curIdx + 1) % order.length];
    if (this.muted) this.toggleMute();
    this.unlock();
    this.currentTrack = next;
    this.ensureBgmPlaying(next);
    this.emitChange();
    return TRACK_LABELS[next];
  }

  setMapMusic(mapId: MapId, weather: WeatherId = 'cerah', season: SeasonId = 'Musim Semi', minutes = 480) {
    let track: BgmTrack = 'sunny';
    if (mapId === 'mine') {
      track = 'dream';
    } else if (mapId === 'house' || minutes >= 1230) {
      track = 'dream';
    } else if (weather === 'hujan' || season === 'Musim Dingin') {
      track = 'chill';
    } else if (mapId === 'village') {
      track = 'village';
    } else if (mapId === 'forest') {
      track = 'peaceful';
    } else if (mapId === 'beach' || mapId === 'island') {
      track = minutes >= 960 ? 'peaceful' : 'sunny';
    } else if (minutes >= 960 || season === 'Musim Gugur') {
      track = 'peaceful';
    } else {
      track = 'sunny';
    }

    // Update rain ambient layer (quiet underground inside Gua Tambang, cozy inside House/Greenhouse)
    const wantRain =
      weather === 'hujan' && mapId !== 'mine' ? (mapId === 'house' || mapId === 'greenhouse' ? 0.16 : 0.45) : 0;
    this.rainTargetVol = wantRain;
    if (wantRain > 0 && !this.muted) {
      this.ensureRainPlaying();
    } else if (wantRain <= 0) {
      this.stopRainSource();
    }

    const trackChanged = this.currentTrack !== track;
    this.currentTrack = track;

    if (trackChanged || !this.bgmSource) {
      if (!this.muted) {
        this.ensureBgmPlaying(track);
      }
      this.emitChange();
    } else {
      this.applyGains();
    }
  }

  private stopBgmSource() {
    if (this.bgmSource) {
      try {
        this.bgmSource.stop();
        this.bgmSource.disconnect();
      } catch {
        // ignore
      }
      this.bgmSource = null;
    }
  }

  private stopRainSource() {
    if (this.rainSource) {
      try {
        this.rainSource.stop();
        this.rainSource.disconnect();
      } catch {
        // ignore
      }
      this.rainSource = null;
    }
  }

  private async fetchAndDecodeTrack(key: string): Promise<AudioBuffer | null> {
    const cached = this.bgmBuffers.get(key);
    if (cached) return cached;
    const ctx = this.ensureContext();
    if (!ctx || typeof fetch === 'undefined') return null;

    this.bgmLoading.add(key);
    this.emitChange();
    try {
      const res = await fetch(`assets/audio/bgm/${key}.mp3`);
      if (!res.ok) throw new Error(`HTTP ${res.status} untuk ${key}.mp3`);
      const ab = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(ab);
      this.bgmBuffers.set(key, decoded);
      this.lastError = null;
      return decoded;
    } catch (e) {
      this.lastError = e instanceof Error ? e.message : `Gagal memuat ${key}.mp3`;
      return null;
    } finally {
      this.bgmLoading.delete(key);
      this.emitChange();
    }
  }

  private ensureBgmPlaying(track: BgmTrack) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.bgmGain) return;

    const seq = ++this.bgmReqSeq;
    const startWithBuffer = (buf: AudioBuffer) => {
      if (seq !== this.bgmReqSeq || this.muted || this.currentTrack !== track || !this.ctx || !this.bgmGain) return;
      const run = () => {
        if (seq !== this.bgmReqSeq || this.muted || this.currentTrack !== track || !this.ctx || !this.bgmGain) return;
        this.stopBgmSource();
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.connect(this.bgmGain);
        const now = this.ctx.currentTime;
        this.bgmGain.gain.cancelScheduledValues(now);
        this.bgmGain.gain.setValueAtTime(0.001, now);
        this.bgmGain.gain.linearRampToValueAtTime(Math.max(0.001, this.musicVolume * 0.72), now + 0.35);
        src.start(0);
        this.bgmSource = src;
        this.emitChange();
      };

      if (this.ctx.state === 'suspended') {
        this.ctx.resume().then(run).catch(() => {});
      } else {
        run();
      }
    };

    const cached = this.bgmBuffers.get(track);
    if (cached) {
      startWithBuffer(cached);
      return;
    }

    this.fetchAndDecodeTrack(track).then((buf) => {
      if (buf) startWithBuffer(buf);
    });
  }

  private ensureRainPlaying() {
    if (this.muted || this.rainTargetVol <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.rainGain) return;
    if (this.rainSource) {
      this.applyGains();
      return;
    }

    const startRain = (buf: AudioBuffer) => {
      if (this.muted || this.rainTargetVol <= 0 || this.rainSource || !this.ctx || !this.rainGain) return;
      const run = () => {
        if (this.muted || this.rainTargetVol <= 0 || this.rainSource || !this.ctx || !this.rainGain) return;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.connect(this.rainGain);
        src.start(0);
        this.rainSource = src;
        this.applyGains();
      };
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().then(run).catch(() => {});
      } else {
        run();
      }
    };

    const cached = this.bgmBuffers.get('rain');
    if (cached) {
      startRain(cached);
      return;
    }
    if (!this.bgmLoading.has('rain')) {
      this.fetchAndDecodeTrack('rain').then((buf) => {
        if (buf) startRain(buf);
      });
    }
  }

  private decodeSfx(name: SfxName) {
    const ctx = this.ctx;
    if (!ctx || this.buffers.has(name) || this.decoding.has(name)) return;
    const uri = SFX_DATA[name];
    if (!uri) return;
    this.decoding.add(name);
    try {
      const ab = base64DataUriToArrayBuffer(uri);
      ctx
        .decodeAudioData(ab)
        .then((decoded) => {
          this.buffers.set(name, decoded);
        })
        .catch(() => {})
        .finally(() => this.decoding.delete(name));
    } catch {
      this.decoding.delete(name);
    }
  }

  playFootstep() {
    const now = performance.now();
    if (now - this.lastStepTime < 285) return;
    this.lastStepTime = now;
    this.playSfx('step', 0.42);
  }

  playSfx(name: SfxName, volumeScale = 1) {
    if (this.muted || this.sfxVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const vol = Math.max(0.05, Math.min(1, this.sfxVolume * volumeScale));
    const buf = this.buffers.get(name);
    if (buf) {
      this.playBuffer(ctx, buf, name, vol);
      return;
    }

    // Trigger decode and play instant crisp procedural fallback so even very first click never feels silent
    this.decodeSfx(name);
    this.playSynthFallback(ctx, name, vol * 0.45);
  }

  private playBuffer(ctx: AudioContext, buffer: AudioBuffer, name: SfxName, volume: number) {
    const trigger = () => {
      try {
        const src = ctx.createBufferSource();
        const gain = ctx.createGain();
        src.buffer = buffer;
        if (name === 'step' || name === 'hoe' || name === 'chop' || name === 'water' || name === 'grass') {
          src.playbackRate.value = 0.92 + Math.random() * 0.16;
        }
        gain.gain.value = volume;
        src.connect(gain);
        gain.connect(ctx.destination);
        src.start(0);
      } catch {
        // ignore
      }
    };

    if (ctx.state === 'suspended') {
      ctx.resume().then(trigger).catch(() => {});
    } else {
      trigger();
    }
  }

  private playSynthFallback(ctx: AudioContext, name: SfxName, volume: number) {
    const trigger = () => {
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const mapFreq: Partial<Record<SfxName, [number, number, OscillatorType, number]>> = {
          ui_ok: [520, 740, 'triangle', 0.09],
          ui_no: [240, 180, 'sawtooth', 0.12],
          slot: [680, 760, 'sine', 0.05],
          coin: [880, 1320, 'triangle', 0.16],
          harvest: [580, 920, 'triangle', 0.15],
          catch: [523, 1046, 'triangle', 0.22],
          emote: [640, 880, 'sine', 0.14],
          step: [150, 110, 'triangle', 0.05],
          hoe: [190, 95, 'triangle', 0.11],
          water: [420, 680, 'sine', 0.13],
        };
        const [f0, f1, type, dur] = mapFreq[name] || [440, 560, 'triangle', 0.09];
        osc.type = type;
        osc.frequency.setValueAtTime(f0, now);
        osc.frequency.exponentialRampToValueAtTime(f1, now + dur);
        gain.gain.setValueAtTime(volume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      } catch {
        // ignore
      }
    };

    if (ctx.state === 'suspended') {
      ctx.resume().then(trigger).catch(() => {});
    } else {
      trigger();
    }
  }
}

export const audio = new AudioManager();
