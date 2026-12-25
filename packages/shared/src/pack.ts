/** Bentuk ringkas untuk jaringan: satu array angka, urutan tetap. */
import { CHARACTER_IDS } from './characters.ts';
import { MOVE_IDS, PHASES, STATUS, type Fighter, type MatchState } from './sim.ts';

const NUM = ['x', 'y', 'vx', 'vy', 'facing', 'hp', 'meter', 't', 'hitMask', 'stun', 'combo', 'comboDmg',
  'invuln', 'venom', 'armor', 'bufT', 'prev', 'tapDir', 'tapT', 'wins', 'dealt', 'bestCombo'] as const;
const FSIZE = NUM.length + 7;

const packFighter = (f: Fighter): number[] => [
  ...NUM.map((k) => f[k] as number),
  CHARACTER_IDS.indexOf(f.char), STATUS.indexOf(f.status),
  f.move ? MOVE_IDS.indexOf(f.move) : -1, f.buf ? MOVE_IDS.indexOf(f.buf) : -1,
  f.contact ? 1 : 0, f.airActed ? 1 : 0, f.low ? 1 : 0,
];

function unpackFighter(a: number[]): Fighter {
  const f = {} as Record<string, unknown>;
  NUM.forEach((k, i) => { f[k] = a[i]; });
  const [char, status, move, buf, contact, air, low] = a.slice(NUM.length);
  return {
    ...(f as unknown as Fighter),
    char: CHARACTER_IDS[char], status: STATUS[status],
    move: move < 0 ? null : MOVE_IDS[move], buf: buf < 0 ? null : MOVE_IDS[buf],
    contact: !!contact, airActed: !!air, low: !!low,
  };
}

export const packMatch = (s: MatchState): number[] => [
  s.tick, PHASES.indexOf(s.phase), s.phaseT, s.round, s.clock, s.sudden ? 1 : 0, s.hitstop, s.roundWinner, s.winner,
  ...packFighter(s.f[0]), ...packFighter(s.f[1]), ...s.history,
];

export function unpackMatch(a: number[]): MatchState {
  const [tick, phase, phaseT, round, clock, sudden, hitstop, roundWinner, winner] = a;
  return {
    tick, phase: PHASES[phase], phaseT, round, clock, sudden: !!sudden, hitstop, roundWinner, winner,
    f: [unpackFighter(a.slice(9, 9 + FSIZE)), unpackFighter(a.slice(9 + FSIZE, 9 + FSIZE * 2))],
    history: a.slice(9 + FSIZE * 2),
  };
}
