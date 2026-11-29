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
  onReconnecting?: (attempt: number, maxAttempts: number) => void;
}

export class CoopNet {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  public role: 'solo' | 'host' | 'guest' = 'solo';
  public roomCode = '';
  public connected = false;
  public reconnecting = false;
  private reconnectAttempts = 0;
  private readonly maxReconnectAttempts = 6;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private intentionalDestroy = false;
  private cb: NetCallbacks;

  constructor(callbacks: NetCallbacks) {
    this.cb = callbacks;
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleNetworkResume);
      document.addEventListener('visibilitychange', this.handleVisibilityResume);
    }
  }

  private handleNetworkResume = () => {
    if (this.intentionalDestroy || this.role === 'solo' || !this.roomCode) return;
    if (!this.connected) {
      this.scheduleAutoReconnect(true);
    }
  };

  private handleVisibilityResume = () => {
    if (document.visibilityState !== 'visible') return;
    if (this.intentionalDestroy || this.role === 'solo' || !this.roomCode) return;
    if (this.peer && this.peer.disconnected && !this.peer.destroyed) {
      try {
        this.peer.reconnect();
      } catch {
        // fallback handled below
      }
    }
    if (this.role === 'guest' && !this.connected) {
      this.scheduleAutoReconnect(true);
    }
  };

  private clearReconnectTimer() {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private scheduleAutoReconnect(immediate = false) {
    if (this.intentionalDestroy || this.role === 'solo' || !this.roomCode) return;
    if (this.connected) return;
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.reconnecting = false;
      this.cb.onStatus('Gagal menyambung otomatis. Coba gabung ulang dari Pengaturan.');
      return;
    }
    this.clearReconnectTimer();
    this.reconnecting = true;
    const nextAttempt = this.reconnectAttempts + 1;
    const delayMs = immediate ? 600 : Math.min(10000, 1800 * nextAttempt);
    this.cb.onReconnecting?.(nextAttempt, this.maxReconnectAttempts);
    this.cb.onStatus(`🔄 Menyambung ulang (${nextAttempt}/${this.maxReconnectAttempts})...`);

    this.reconnectTimer = setTimeout(() => {
      if (this.intentionalDestroy || this.connected) return;
      this.reconnectAttempts = nextAttempt;
      if (this.role === 'host') {
        if (this.peer && !this.peer.destroyed && this.peer.disconnected) {
          try {
            this.peer.reconnect();
          } catch {
            // Re-open host room below if needed
          }
        }
        this.reconnecting = false;
        this.cb.onStatus(`Room ${this.roomCode} aktif — menunggu pasangan menyambung...`);
      } else if (this.role === 'guest') {
        const savedCode = this.roomCode;
        this.attemptGuestReconnect(savedCode);
      }
    }, delayMs);
  }

  private attemptGuestReconnect(code: string) {
    const hostPeerId = `${PEER_PREFIX}${code}`;
    try {
      this.conn?.close();
    } catch {
      // ignore
    }
    if (this.peer && !this.peer.destroyed) {
      if (this.peer.disconnected) {
        try {
          this.peer.reconnect();
        } catch {
          // recreate peer below
        }
      }
      if (!this.peer.disconnected) {
        const conn = this.peer.connect(hostPeerId, { reliable: true });
        this.attachConnection(conn);
        setTimeout(() => {
          if (!this.connected && !this.intentionalDestroy) {
            this.scheduleAutoReconnect(false);
          }
        }, 4500);
        return;
      }
    }
    // Fresh peer fallback
    try {
      this.peer?.destroy();
    } catch {
      // ignore
    }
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
    peer.on('open', () => {
      if (this.intentionalDestroy) return;
      const conn = peer.connect(hostPeerId, { reliable: true });
      this.attachConnection(conn);
    });
    peer.on('error', () => {
      if (!this.connected && !this.intentionalDestroy) {
        this.scheduleAutoReconnect(false);
      }
    });
  }

  hostRoom(code?: string): Promise<string> {
    this.destroy();
    this.intentionalDestroy = false;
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
          this.reconnectAttempts = 0;
          this.reconnecting = false;
          this.cb.onStatus(`Room ${this.roomCode} siap! Menunggu pasangan...`);
          resolve(this.roomCode);
        }
      });

      peer.on('disconnected', () => {
        if (!this.intentionalDestroy && !peer.destroyed) {
          try {
            peer.reconnect();
          } catch {
            // ignore
          }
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
    this.intentionalDestroy = false;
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
        } else if (!this.connected) {
          this.scheduleAutoReconnect(false);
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
      this.reconnecting = false;
      this.reconnectAttempts = 0;
      this.clearReconnectTimer();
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
      this.cb.onPartnerDisconnected();
      if (!this.intentionalDestroy && this.role === 'guest') {
        this.scheduleAutoReconnect(false);
      } else {
        this.cb.onStatus('Pasangan terputus dari room — menunggu sambung ulang...');
      }
    });
    conn.on('error', () => {
      this.cb.onError('Sambungan dengan pasangan terganggu.');
      if (!this.intentionalDestroy && this.role === 'guest' && !this.connected) {
        this.scheduleAutoReconnect(false);
      }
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
    this.intentionalDestroy = true;
    this.connected = false;
    this.reconnecting = false;
    this.reconnectAttempts = 0;
    this.clearReconnectTimer();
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
