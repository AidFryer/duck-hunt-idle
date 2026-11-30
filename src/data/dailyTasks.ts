/**
 * The Daily Hunt Board: three small tasks a real-world day. Finish all three
 * to keep your streak going; day 7 of a streak brings the big gift.
 */
export type DailyKind = 'golden' | 'guests' | 'birds' | 'geese' | 'timber' | 'newKind' | 'plotLevels' | 'lesson' | 'handFetch' | 'handShots' | 'volley';

export interface DailyKindDef {
  kind: DailyKind;
  /** "Shoot 3 golden flocks yourself" */
  text: (n: string) => string;
}

export const DAILY_KINDS: Record<DailyKind, DailyKindDef> = {
  golden: { kind: 'golden', text: (n) => `Shoot ${n} golden flock${n === '1' ? '' : 's'} yourself` },
  guests: { kind: 'guests', text: (n) => `Send ${n} guest part${n === '1' ? 'y' : 'ies'} home happy` },
  birds: { kind: 'birds', text: (n) => `Bring in ${n} birds` },
  geese: { kind: 'geese', text: (n) => `Bring in ${n} geese from the Goose Field` },
  timber: { kind: 'timber', text: (n) => `Bring in ${n} birds from the Flooded Timber` },
  newKind: { kind: 'newKind', text: () => 'Find a kind of bird you haven\'t seen' },
  plotLevels: { kind: 'plotLevels', text: (n) => `Work your food plots up ${n} levels` },
  lesson: { kind: 'lesson', text: () => 'Start a Crew Schooling lesson' },
  handFetch: { kind: 'handFetch', text: (n) => `Fetch ${n} birds by hand` },
  handShots: { kind: 'handShots', text: (n) => `Take ${n} shots yourself` },
  volley: { kind: 'volley', text: () => 'Fire the Big Volley' },
};

export const DAILY_BOARD = {
  tasks: 3,
  /** Each task pays this many seconds of current income (coins and feathers). */
  rewardSeconds: 600,
  minCoins: 200,
  minFeathers: 30,
  /** Birds-a-day tasks ask for about this many minutes of the current pace. */
  paceMinutes: 25,
  /** The streak gift, per streak day, in seconds of income. */
  streakSeconds: 300,
  /** Day 7 also takes this much off the Schooling lesson in session. */
  streakHurryMs: 60 * 60_000,
  streakDays: 7,
} as const;
