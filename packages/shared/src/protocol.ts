/** Kontrak pesan client ↔ server. Client hanya mengirim niat, tidak pernah hasil. */
export const ROOM_PRIVATE = 'private';
export const ROOM_QUICK = 'quick';
/** private: hanya lewat kode. quick: dipasangkan server. lan: terlihat oleh semua perangkat di jaringan yang sama. phone: dijalankan HP pembuatnya, tanpa server. */
export type RoomMode = 'private' | 'quick' | 'lan' | 'phone';
/** Tanpa huruf dan angka yang mirip: I, L, O, 0, 1. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = (pick: (n: number) => number) => Array.from({ length: 5 }, () => CODE_ALPHABET[pick(CODE_ALPHABET.length)]).join('');

export type RoomPhase = 'lobby' | 'match' | 'result';
export interface LobbyPlayer {
  slot: number; name: string; connected: boolean; char: string; ready: boolean; rematch: boolean; ping: number;
}
export interface LobbyState {
  mode: RoomMode;
  code: string;
  phase: RoomPhase;
  host: number;
  /** Private Room dan VS Lokal: pilihan host. Quick Match: diundi server. */
  arena: string;
  players: LobbyPlayer[];
  /** Detik tersisa: pemilihan karakter (quick) atau batas reconnect. null bila tidak ada. */
  deadline: number | null;
  paused: boolean;
  notice: string | null;
}
/** Room VS Lokal yang masih menunggu lawan. */
export interface LanRoom { code: string; host: string; char: string; arena: string }
/** `urls` alamat komputer tuan rumah, yang paling mungkin bisa dibuka lebih dulu. */
export interface LanInfo { urls: string[]; rooms: LanRoom[] }
export type EndReason = 'ko' | 'surrender' | 'disconnect';
export interface MatchResult {
  matchId: string;
  winner: number;
  reason: EndReason;
  rounds: number[];
  stats: { dealt: number; bestCombo: number; char: string; name: string }[];
}
/** [ack input pemain 0, ack input pemain 1, ...state] */
export type Snapshot = { a: [number, number]; s: number[] };

export const NAME_MIN = 3;
export const NAME_MAX = 16;

/** Profil dan riwayat: selalu dihitung server dari match online yang tercatat. */
export type Outcome = 'win' | 'loss' | 'draw';
export interface HistorySide { name: string; char: string; dealt: number; bestCombo: number; rounds: number }
export interface HistoryItem {
  /** Urutan simpan, dipakai sebagai penanda halaman berikutnya. */
  seq: number; matchId: string; mode: RoomMode; arena: string; reason: EndReason; outcome: Outcome; endedAt: string; seconds: number;
  me: HistorySide; foe: HistorySide;
}
export interface HistoryPage { items: HistoryItem[]; more: boolean }
export interface Profile {
  name: string; since: string;
  total: number; wins: number; losses: number; draws: number;
  bestCombo: number; dealt: number;
  /** Paling sering dipakai lebih dulu; yang pertama adalah petarung favorit. */
  chars: { char: string; total: number; wins: number }[];
  history: HistoryPage;
}
