// Rewrites the generated part of supabase/schema.sql (plots, shop plots, catalogue, prices) from the city config.
import { spawnSync } from 'node:child_process';

const r = spawnSync('npx', ['vitest', 'run', 'tests/unit/schemaSync.test.ts'], { stdio: 'inherit', shell: true, env: { ...process.env, UPDATE_SQL: '1' } });
process.exit(r.status ?? 1);
