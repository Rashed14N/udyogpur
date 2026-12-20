import { HAIR_COLORS, SHIRT_COLORS, SKIN_TONES, type AvatarLook, type BodyBuild } from './config';
import { JOBS } from './jobs';

export interface NpcCitizen extends AvatarLook {
  id: string;
  name: string;
  age: number;
  jobId: string;
}

const FIRST_NAMES = [
  'Karim', 'Rahim', 'Nadia', 'Farhan', 'Tasnia', 'Imran', 'Sadia', 'Tanvir', 'Mehedi', 'Nusrat',
  'Sami', 'Rafi', 'Tarek', 'Mita', 'Anika', 'Shuvo', 'Priya', 'Arif', 'Sumaiya', 'Mahmud',
  'Joya', 'Kamrul', 'Rina', 'Hasan', 'Lamia', 'Nabil', 'Sajib', 'Afsana', 'Fahim', 'Rumi',
];

const LAST_NAMES = [
  'Uddin', 'Rahman', 'Hossain', 'Ahmed', 'Islam', 'Khan', 'Chowdhury', 'Akter', 'Miah', 'Sultana',
  'Alam', 'Karim', 'Begum', 'Sarkar', 'Haque', 'Das', 'Roy', 'Mondal', 'Talukder', 'Bhuiyan',
];

const BUILDS: readonly BodyBuild[] = ['slim', 'regular', 'broad'];

/**
 * Deterministic 100 NPC citizens holding exactly 100 of the 247 job slots,
 * so ~147 real vacancies stay open on day one.
 */
export const NPC_CITIZENS: readonly NpcCitizen[] = Array.from({ length: 100 }, (_, i) => {
  const first = FIRST_NAMES[i % FIRST_NAMES.length];
  const last = LAST_NAMES[Math.floor(i / 5 + i) % LAST_NAMES.length];
  // Round-robin across the 28 jobs, guaranteeing each job stays below full capacity
  const job = JOBS[i % JOBS.length];
  return {
    id: `npc-${String(i + 1).padStart(3, '0')}`,
    name: `${first} ${last}`,
    age: 20 + ((i * 7) % 44),
    jobId: job.id,
    skin: SKIN_TONES[i % SKIN_TONES.length],
    hair: HAIR_COLORS[(i * 3) % HAIR_COLORS.length],
    shirt: SHIRT_COLORS[(i * 5) % SHIRT_COLORS.length],
    build: BUILDS[i % BUILDS.length],
  };
});

/** Map of jobId → count of NPC-held slots. */
export function npcFilledCounts(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const j of JOBS) out[j.id] = 0;
  for (const npc of NPC_CITIZENS) {
    out[npc.jobId] = (out[npc.jobId] ?? 0) + 1;
  }
  return out;
}
