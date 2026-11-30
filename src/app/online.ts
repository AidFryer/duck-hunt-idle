import { SUPABASE_KEY, SUPABASE_URL } from '../config';

/**
 * Talks to the online leaderboard. Every call fails softly: the game never
 * waits on the network, and nothing breaks when the player is offline.
 */

export type OnlineError = 'not_set_up' | 'offline' | 'name_taken' | 'bad_name' | 'not_found' | 'wrong_password' | 'unknown';

export class OnlineFailure extends Error {
  constructor(readonly kind: OnlineError) {
    super(kind);
  }
}

/**
 * Whether the board's functions exist on the server: unknown until the first
 * call, false while the database setup hasn't been run.
 */
let ready: boolean | null = null;

/** Configured, and not known to be missing its database setup. */
export const onlineEnabled = (): boolean => SUPABASE_URL !== '' && SUPABASE_KEY !== '' && ready !== false;

/** Ask the server once whether the board is set up (used while it isn't). */
export async function probeOnline(): Promise<void> {
  if (SUPABASE_URL === '' || SUPABASE_KEY === '') return;
  try {
    await rpc('leaderboard', { p_sort: 'birds', p_limit: 1, p_id: null }, true);
  } catch {
    /* the result is recorded in `ready` */
  }
}

export const onlineReady = (): boolean | null => ready;

/** Plain words for each failure, for the HUD. */
export function failureText(e: unknown): string {
  const kind = e instanceof OnlineFailure ? e.kind : 'unknown';
  switch (kind) {
    case 'not_set_up': return "The leaderboard isn't set up yet.";
    case 'name_taken': return 'Someone already has that name. Try another.';
    case 'bad_name': return 'Names are 2 to 20 letters or numbers (spaces, . \' - _ are fine).';
    case 'offline': return "Can't reach the leaderboard right now. Check your connection and try again.";
    case 'wrong_password': return "That password isn't right.";
    case 'not_found': return "The leaderboard doesn't know this lodge any more.";
    default: return 'Something went wrong with the leaderboard. Try again in a bit.';
  }
}

/**
 * Whether the cloud save functions exist on the server (they came in a later
 * update of the database setup): unknown until the first try.
 */
let cloudReady: boolean | null = null;
export const cloudSaveReady = (): boolean | null => cloudReady;
/** Whether the weekly-challenge result call exists on the server (another later addition). */
let weekReady: boolean | null = null;
export const weekResultReady = (): boolean | null => weekReady;

/** A later addition to the database setup: if it's missing, only that part is off. */
type Extra = false | 'cloud' | 'week';

async function rpc<T>(fn: string, args: Record<string, unknown>, probe = false, extra: Extra = false): Promise<T> {
  if (!probe && !onlineEnabled()) throw new OnlineFailure('not_set_up');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10_000);
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      // New-style publishable keys go in the apikey header only; old JWT keys also as a bearer token.
      headers: {
        apikey: SUPABASE_KEY,
        ...(SUPABASE_KEY.startsWith('sb_') ? {} : { Authorization: `Bearer ${SUPABASE_KEY}` }),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(args),
      signal: ctl.signal,
    });
  } catch {
    throw new OnlineFailure('offline');
  } finally {
    clearTimeout(timer);
  }
  const text = await res.text();
  // 404: the functions aren't there yet (setup not run).
  // (A later addition missing just means that part of the setup hasn't been rerun.)
  if (res.status === 404) {
    if (extra === 'cloud') cloudReady = false;
    else if (extra === 'week') weekReady = false;
    else ready = false;
    throw new OnlineFailure('not_set_up');
  }
  ready = true;
  if (extra === 'cloud') cloudReady = true;
  if (extra === 'week') weekReady = true;
  if (!res.ok) {
    let msg = '';
    try {
      msg = (JSON.parse(text) as { message?: string }).message ?? '';
    } catch {
      /* not JSON */
    }
    if (msg === 'name_taken') throw new OnlineFailure('name_taken');
    if (msg.startsWith('bad_name')) throw new OnlineFailure('bad_name');
    if (msg === 'not_found') throw new OnlineFailure('not_found');
    if (msg === 'wrong_password') throw new OnlineFailure('wrong_password');
    throw new OnlineFailure(res.status >= 500 || res.status === 0 ? 'offline' : 'unknown');
  }
  return (text ? JSON.parse(text) : null) as T;
}

/** A long random secret that proves a lodge is ours. */
export function newSecret(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export const nameAvailable = (name: string) => rpc<boolean>('name_available', { p_name: name });
export const joinGame = (name: string, secret: string) => rpc<string>('join_game', { p_name: name, p_secret: secret });
export const renamePlayer = (id: string, secret: string, name: string) => rpc<null>('rename_player', { p_id: id, p_secret: secret, p_name: name });

export interface Progress {
  lodge: number;
  birds: number;
  species: number;
  stars: number;
  seasons: number;
  coins: number;
  day: number;
  playHours: number;
  flyway: string;
  build: string;
  /** This week's challenge: its key ('IYYY-IW'), theme and your score. */
  weekKey: string;
  weekTheme: string;
  weekScore: number;
  /** The picture frame you wear (a skin id, or ''). */
  border: string;
}
export const reportProgress = (id: string, secret: string, p: Progress) => rpc<null>('report_progress', { p_id: id, p_secret: secret, p });

export type BoardSort = 'week' | 'birds' | 'lodge' | 'stars';
export interface BoardRow {
  rank: number;
  name: string;
  lodge: number;
  birds: number;
  species: number;
  stars: number;
  /** Birds brought in this week (resets Monday). */
  week_birds?: number;
  /** This week's challenge score (older setups don't send it). */
  week_score?: number;
  /** The picture frame they wear. */
  border?: string;
  is_me: boolean;
}
export const leaderboard = (sort: BoardSort, id: string | null) => rpc<BoardRow[]>('leaderboard', { p_sort: sort, p_limit: 50, p_id: id });

export interface AdminRow {
  id: string;
  name: string;
  created_at: string;
  last_seen: string;
  lodge: number;
  birds: number;
  species: number;
  stars: number;
  seasons: number;
  coins: number;
  day: number;
  play_hours: number;
  flyway: string;
  build: string;
  week_birds?: number;
  week_theme?: string;
  week_score?: number;
  hidden?: boolean;
  /** When their cloud save was last updated (null: none yet). */
  saved_at?: string | null;
}
export const adminPlayers = (password: string) => rpc<AdminRow[]>('admin_players', { p_password: password });
export const adminSetHidden = (password: string, id: string, hidden: boolean) => rpc<null>('admin_set_hidden', { p_password: password, p_id: id, p_hidden: hidden });
export const adminRemovePlayer = (password: string, id: string) => rpc<null>('admin_remove_player', { p_password: password, p_id: id });

// ---- Cloud save -------------------------------------------------------------

// Crockford's letters: no I, L, O or U, so nothing is mistaken for 1, 0 or V.
const CODE_ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Two rounds of a small string hash (enough to turn the secret into a short code). */
function hash32(text: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x5bd1e995);
    h ^= h >>> 15;
  }
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * The player's restore code: 8 letters and numbers made from their secret, so
 * it never changes and needs nothing new in the save. With their name, it
 * brings the cloud save back on any device.
 */
export function restoreCode(secret: string): string {
  let a = hash32(secret, 0x9e3779b9);
  let b = hash32(secret, 0x85ebca6b);
  let out = '';
  for (let i = 0; i < 8; i++) {
    const src = i < 4 ? a : b;
    out += CODE_ABC[src & 31];
    if (i < 4) a = src >>> 5;
    else b = src >>> 5;
  }
  return out;
}

/** Tidy what the player typed: capitals, no spaces or dashes, look-alikes fixed. */
export function cleanRestoreCode(raw: string): string {
  return raw.toUpperCase().replace(/[\s-]+/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
}

/** Shown as ABCD-EFGH. */
export const showRestoreCode = (code: string): string => `${code.slice(0, 4)}-${code.slice(4)}`;

export const cloudSave = (id: string, secret: string, code: string) =>
  rpc<string>('cloud_save', { p_id: id, p_secret: secret, p_code: code, p_restore: restoreCode(secret) }, false, 'cloud');

export type CloudRestore = { ok: true; code: string; saved_at: string } | { ok: false; why: 'no_save' | 'wrong_code' | 'locked' };
export const cloudRestore = (name: string, code: string) =>
  rpc<CloudRestore>('cloud_restore', { p_name: name, p_restore: cleanRestoreCode(code) }, false, 'cloud');

export const adminGetSave = (password: string, id: string) => rpc<string | null>('admin_get_save', { p_password: password, p_id: id }, false, 'cloud');

// ---- Weekly challenge ---------------------------------------------------------

/** Where you placed in a finished week (null: not on that week's board). */
export interface WeekResult {
  rank: number;
  players: number;
  score: number;
}
export const weekResult = (id: string, secret: string, week: string) =>
  rpc<WeekResult | null>('week_result', { p_id: id, p_secret: secret, p_week: week }, false, 'week');
