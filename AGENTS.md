# Instructions for AI assistants working on this repo

Read this first, then `PROJECT_NOTES.md` (features, history, architecture) and `CHECKLIST.md` (what is left to do).

## What this is
Udyogpur (উদ্যোগপুর): a walkable 3D startup city (Three.js + Rapier + Vite + TypeScript, static site) where startups rent floors/buildings with a play coin (UC). Live: https://udyogpur.vercel.app · Repo: https://github.com/Rashed14N/udyogpur (branch `main`, auto-deploys on Vercel).

## Owner and language
The owner writes in Bangla/English mixed ("Banglish"). Reply the same way, keep answers short and practical.

## Before you change anything
1. `npm run typecheck` and `npm run test:unit` must pass (last verified 2026-12-20: 19 files, 183 tests). `npm run build` passes too.
2. Work on a branch, not `main`, for anything risky. Pushing to `main` deploys to production.
3. Never commit `.env`. Never put a Supabase `service_role` key anywhere; only the anon key is used in the page.
4. Do not delete or rewrite `supabase/schema.sql` data sections by hand: after editing `src/config/cityPlan.ts`, `storesConfig.ts`, `src/economy/catalog.ts` or `buildingTypes.ts`, run `npm run db:sql` (unit test `schemaSync` fails otherwise).
5. `supabase/schema.sql` and `src/net/localBackend.ts` must implement the same rules. Change both.
6. No two coplanar surfaces of different materials (z-fighting); keep draw calls within budget; call `dispose()` on streamed buildings.
7. All new UI text needs English and Bangla in `src/i18n/i18n.ts`.
8. Udyog Coin is a play coin only. Do not add any real-money path.

## Deployment facts
- Hosting: Vercel Hobby (non-commercial, about 1M requests and 100 GB a month; verify on Vercel pricing). Backend: Supabase free tier (about 200 concurrent Realtime connections; pauses after about a week idle).
- `vercel.json` sets 1-year `immutable` cache for `/assets/*`. The service worker (`public/sw.js`) is cache-first for `/assets/*` and network-first for pages.
- Env vars (set in Vercel, not in git): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. Without them the City Center says "Booking service is offline".
- Dev URL flags: `?backend=local` (in-memory), `?backend=offline`, `?product=<id>`.
- Car Studio (`car-studio/index.html`): standalone offline HTML editor for sculpting the 10 cars. When the owner exports `udyogpur-car-designs.json` or snippets from it, apply them to `src/vehicle/carProfiles.ts` and `src/config/cars.ts` (keep `tests/unit/cars.test.ts` green).
- The environment the previous AI used could not reach github.com; the owner pushes from their own PowerShell.

## Known open points
- Vercel's deployment thumbnail showed "Failed to start: WebAssembly is not defined". Probably the screenshot bot only; the owner confirmed the site works on mobile and desktop.
- Some networks in Bangladesh time out or block `*.vercel.app`; a custom domain may help.
- The Supabase connection and live tests (checklist section B) were not verified by the AI.
- Biggest product gap: startups cannot add their own products/MVP (checklist section C).

## After you finish a task
Add a dated entry to "Chronological Update History" in `PROJECT_NOTES.md` (template at the bottom) and tick the item in `CHECKLIST.md`.
