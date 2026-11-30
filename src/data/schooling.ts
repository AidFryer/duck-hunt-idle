/**
 * Crew Schooling: lessons that run on real time (so they finish while you're
 * away) and give a crew role a permanent rank, kept through every season.
 * The Tinker Bots handle the season's bot levels; Schooling is for good.
 */
import type { JobId } from './economy';

export type TrackId = 'calling' | 'shooting' | 'retrieving' | 'ledger' | 'lodge';

export interface TrackDef {
  id: TrackId;
  name: string;
  /** Who it's for, in plain words. */
  who: string;
  jobs: readonly JobId[];
}

export const TRACKS: Record<TrackId, TrackDef> = {
  calling: { id: 'calling', name: 'Calling', who: 'All callers', jobs: ['call', 'flag', 'tCall', 'bCall'] },
  shooting: { id: 'shooting', name: 'Shooting', who: 'All shooters', jobs: ['shoot', 'fShoot', 'tShoot', 'bShoot'] },
  retrieving: { id: 'retrieving', name: 'Retrieving', who: 'All retrievers', jobs: ['retrieve', 'fRetrieve', 'tRetrieve', 'bRetrieve'] },
  ledger: { id: 'ledger', name: 'Bookkeeping', who: 'Ledger Bots', jobs: ['log'] },
  lodge: { id: 'lodge', name: 'Lodge crew', who: 'Scouts, Foremen, Tinkers', jobs: ['scout', 'foreman', 'tinker'] },
};
export const TRACK_ORDER: readonly TrackId[] = ['calling', 'shooting', 'retrieving', 'ledger', 'lodge'];

export const SCHOOLING = {
  /** Speed added per rank (0.05 = +5%). */
  perRank: 0.05,
  maxRank: 10,
  /** Minutes for the lesson that reaches rank 1, 2, … 10. */
  minutes: [30, 45, 60, 90, 120, 180, 240, 300, 360, 480] as readonly number[],
  /** Price of the first lesson; each rank after costs this much more. */
  costCoins: 2_000,
  costFeathers: 200,
  costGrowth: 3.2,
} as const;
