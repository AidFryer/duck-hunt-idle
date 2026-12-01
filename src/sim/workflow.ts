import { legacyFx } from './prestige';
import { trainingFx } from './training';
import type { JobId } from '../data/economy';
import {
  JOB_NODE_ORDER, REQUIRED_CHAIN, SPECIALS, WORKFLOW,
  type JobNode, type NodeKind, type SpecialNode,
} from '../data/workflows';
import type { GameState, WorkflowLink, WorkflowNode } from './state';

export interface WorkflowEval {
  /** Multiplier on every hunt job's bot speed. */
  speed: number;
  /** Percent bonus shown to the player (speed − 1). */
  bonus: number;
  complete: boolean;
  goodLinks: number;
  /** Per link "from>to": good (in order) or tangled. */
  linkState: Record<string, 'good' | 'tangled'>;
  /** Per node id: is this card doing something? */
  active: Record<number, boolean>;
  fogFlockRate: number;
  rareMult: number;
  flockRate: number;
  problemMult: Partial<Record<JobId, number>>;
  dawnSpeed: number;
  coldFlockSize: number;
  noIce: boolean;
  /** × speed of particular jobs (from Crew Training). */
  jobSpeed: Partial<Record<JobId, number>>;
}

const isJob = (k: NodeKind): k is JobNode => (JOB_NODE_ORDER as readonly string[]).includes(k);
const order = (k: JobNode) => JOB_NODE_ORDER.indexOf(k);


/** Pure evaluation of a workflow board. */
export function evaluateWorkflow(nodes: WorkflowNode[], links: WorkflowLink[], mastery = false): WorkflowEval {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const next = new Map<number, number>();
  const prev = new Map<number, number>();
  for (const l of links) {
    if (byId.has(l.from) && byId.has(l.to)) {
      next.set(l.from, l.to);
      prev.set(l.to, l.from);
    }
  }
  const ev: WorkflowEval = {
    speed: 1, bonus: 0, complete: false, goodLinks: 0, linkState: {}, active: {},
    fogFlockRate: 1, rareMult: 1, flockRate: 1, problemMult: {}, dawnSpeed: 0, coldFlockSize: 0, noIce: false, jobSpeed: {},
  };
  let bonus = 0;
  // Walk every chain from its first card.
  for (const start of nodes) {
    if (prev.has(start.id)) continue;
    const chain: WorkflowNode[] = [];
    const seen = new Set<number>();
    let cur: number | undefined = start.id;
    while (cur !== undefined && !seen.has(cur)) {
      seen.add(cur);
      chain.push(byId.get(cur)!);
      cur = next.get(cur);
    }
    // Links between consecutive job cards (specials in between are skipped over).
    const jobs = chain.filter((n) => isJob(n.kind)) as (WorkflowNode & { kind: JobNode })[];
    for (let i = 0; i + 1 < chain.length; i++) {
      ev.linkState[`${chain[i]!.id}>${chain[i + 1]!.id}`] = 'tangled';
    }
    let good = 0;
    for (let i = 0; i + 1 < jobs.length; i++) {
      const a = jobs[i]!.kind;
      const b = jobs[i + 1]!.kind;
      // In order, and skipping nothing required (Decoys may be skipped).
      const skipped = JOB_NODE_ORDER.slice(order(a) + 1, order(b));
      const ok = order(b) > order(a) && skipped.every((k) => k === 'decoys');
      if (ok) {
        good++;
        // Mark every rope between these two job cards as good.
        const ia = chain.indexOf(jobs[i]!);
        const ib = chain.indexOf(jobs[i + 1]!);
        for (let k = ia; k < ib; k++) ev.linkState[`${chain[k]!.id}>${chain[k + 1]!.id}`] = 'good';
        ev.active[jobs[i]!.id] = true;
        ev.active[jobs[i + 1]!.id] = true;
      }
    }
    ev.goodLinks += good;
    bonus += good * WORKFLOW.perLink;
    const seq = jobs.map((n) => n.kind).filter((k) => k !== 'decoys');
    const complete = REQUIRED_CHAIN.every((k, i) => seq[i] === k) && seq.length === REQUIRED_CHAIN.length && good === jobs.length - 1;
    if (complete) {
      ev.complete = true;
      bonus += WORKFLOW.complete;
      if (jobs.some((n) => n.kind === 'decoys')) bonus += WORKFLOW.decoys;
    }
    // Special cards: active if placed straight after a job they accept.
    for (let i = 0; i < chain.length; i++) {
      const n = chain[i]!;
      if (isJob(n.kind)) continue;
      const def = SPECIALS[n.kind as SpecialNode];
      const before = chain[i - 1];
      const placed = !!before && isJob(before.kind) && (def.after.length === 0 || (def.after as readonly string[]).includes(before.kind));
      if (!placed) continue;
      ev.active[n.id] = true;
      if (complete) bonus += WORKFLOW.perSpecial;
      switch (n.kind as SpecialNode) {
        case 'fogBonus':
          ev.fogFlockRate = WORKFLOW.fogFlockRate;
          break;
        case 'rareFilter':
          ev.rareMult = WORKFLOW.rareMult;
          ev.flockRate *= WORKFLOW.rareFlockRate;
          break;
        case 'doubleCheck':
          ev.problemMult[before!.kind as JobId] = WORKFLOW.doubleCheckProblems;
          break;
        case 'dawnRush':
          ev.dawnSpeed = WORKFLOW.dawnSpeed;
          break;
        case 'coldPrep':
          ev.noIce = true;
          ev.coldFlockSize = WORKFLOW.coldFlockSize;
          break;
      }
    }
  }
  ev.bonus = bonus * (mastery ? 1.5 : 1);
  ev.speed = 1 + ev.bonus;
  return ev;
}


/**
 * The crew's training, in the shape the rest of the sim reads. (The old rope
 * board is gone; Crew Training took its place.)
 */
export function workflowEval(state: GameState): WorkflowEval {
  const t = trainingFx(state);
  const lg = legacyFx(state);
  const job: Partial<Record<JobId, number>> = { ...t.job };
  for (const [j, m] of Object.entries(lg.job)) job[j as JobId] = (job[j as JobId] ?? 1) * m;
  const speed = t.speed * lg.speed;
  return {
    speed,
    bonus: speed - 1,
    complete: Object.keys(state.training).length > 0,
    goodLinks: 0,
    linkState: {},
    active: {},
    fogFlockRate: t.fog * lg.fog,
    rareMult: t.rare * lg.rare,
    flockRate: 1,
    problemMult: t.problems,
    dawnSpeed: t.dawn,
    coldFlockSize: t.cold,
    noIce: t.noIce,
    jobSpeed: job,
  };
}
