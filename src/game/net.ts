import Peer, { type DataConnection } from 'peerjs';
import type { NetMessage } from './types';

const ROOM_WORDS = ['MAWAR', 'MELATI', 'SENJA', 'SAKURA', 'EMBUN', 'ANEMONE', 'CEMARA', 'PELANGI', 'MENTARI', 'KENANGA'];
const PEER_PREFIX = 'ourvillage-v1-';

export function generateRoomCode(): string {
  const w = ROOM_WORDS[Math.floor(Math.random() * ROOM_WORDS.length)];
  const n = 10 + Math.floor(Math.random() * 90);
  return `${w}-${n}`;
}

export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

export interface NetCallbacks {
  onStatus: (status: string) => void;
  onPartnerConnected: () => void;
  onPartnerDisconnected: () => void;
  onMessage: (msg: NetMessage) => void;
  onError: (err: string) => void;
}

export class CoopNet {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  public role: 'solo' | 'host' | 'guest' = 'solo';
  public roomCode = '';
  public connected = false;
  private cb: NetCallbacks;

  constructor(callbacks: NetCallbacks) {
    this.cb = callbacks;
  }

  hostRoom(code?: string): Promise<string> {
    this.destroy();
    this.role = 'host';
    this.roomCode = normalizeRoomCode(code || generateRoomCode());
    const peerId = `${PEER_PREFIX}${this.roomCode}`;

    return new Promise((resolve, reject) => {
      let settled = false;
      const peer = new Peer(peerId, {
        debug: 0,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
          ],
        },
      });
      this.peer = peer;

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('Gagal terhubung ke server sinyal. Cek koneksi internetmu.'));
        }
      }, 15000);

      peer.on('open', () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          this.cb.onStatus(`Room ${this.roomCode} siap! Menunggu pasangan...`);
          resolve(this.roomCode);
        }
      });

      peer.on('connection', (conn) => {
        if (this.conn && this.conn.open) {
          this.conn.close();
        }
        this.attachConnection(conn);
      });

      peer.on('error', (err) => {
        const msg =
          err.type === 'unavailable-id'
            ? 'Kode room sedang dipakai, coba buat kode baru.'
            : `Koneksi co-op bermasalah (${err.type || 'network'}).`;
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error(msg));
        } else {
          this.cb.onError(msg);
        }
      });
    });
  }

  joinRoom(code: string): Promise<void> {
    this.destroy();
    this.role = 'guest';
    this.roomCode = normalizeRoomCode(code);
    if (!this.roomCode) {
      return Promise.reject(new Error('Masukkan kode room terlebih dahulu.'));
    }
    const hostPeerId = `${PEER_PREFIX}${this.roomCode}`;

    return new Promise((resolve, reject) => {
      let settled = false;
      const peer = new Peer({
        debug: 0,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
          ],
        },
      });
      this.peer = peer;

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error(`Tidak dapat menemukan room ${this.roomCode}. Pastikan host sudah membuka room.`));
        }
      }, 16000);

      peer.on('open', () => {
        this.cb.onStatus(`Menghubungkan ke room ${this.roomCode}...`);
        const conn = peer.connect(hostPeerId, { reliable: true });
        this.attachConnection(conn, () => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve();
          }
        });
      });

      peer.on('error', (err) => {
        const msg =
          err.type === 'peer-unavailable'
            ? `Room "${this.roomCode}" tidak ditemukan. Cek kembali kodenya.`
            : `Gagal gabung room (${err.type || 'network'}).`;
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error(msg));
        } else {
          this.cb.onError(msg);
        }
      });
    });
  }

  private attachConnection(conn: DataConnection, onOpenOnce?: () => void) {
    this.conn = conn;
    conn.on('open', () => {
      this.connected = true;
      this.cb.onStatus(`Terhubung di room ${this.roomCode} 💕`);
      this.cb.onPartnerConnected();
      onOpenOnce?.();
    });
    conn.on('data', (raw) => {
      if (raw && typeof raw === 'object' && 'type' in raw) {
        this.cb.onMessage(raw as NetMessage);
      }
    });
    conn.on('close', () => {
      this.connected = false;
      this.cb.onStatus('Pasangan terputus dari room.');
      this.cb.onPartnerDisconnected();
    });
    conn.on('error', () => {
      this.cb.onError('Sambungan dengan pasangan terganggu.');
    });
  }

  send(msg: NetMessage) {
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(msg);
      } catch {
        // Ignore transient send error
      }
    }
  }

  destroy() {
    this.connected = false;
    try {
      this.conn?.close();
    } catch {
      // ignore
    }
    try {
      this.peer?.destroy();
    } catch {
      // ignore
    }
    this.conn = null;
    this.peer = null;
    this.role = 'solo';
    this.roomCode = '';
  }
}
