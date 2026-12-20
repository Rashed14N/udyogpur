# City Life — Implementation & Rollout Status

## Completed Stages
- **Stage 1 — Foundation:** English-only UI, Login/Guest modal, Profile & Avatar customizer, Cash (`200 UC`) + Bank (`300 UC`) wallets, World Clock (`96 min/day`), Phone shell (`P` key), `life_profiles` / `life_wallets` / `life_ledger` / `life_cash_bags`.
- **Stage 2 — Jobs & NPCs:** 28 jobs (`247` slots), 100 deterministic NPC citizens (`147` open vacancies on day 1), energy (`15/shift`), daily earning band (`1,200 UC` full rate, `50%` after), XP leveling, search & category filters, rest break (`+30 energy`).
- **Stage 3 — Online Presence & Chat:** `PresenceTransport` abstraction (`LocalPresenceTransport` + `SupabasePresenceTransport`), live 3D remote player avatars (`src/world/remotePlayers.ts`) with name tags, walk swing, smooth interpolation, 120 m culling, Nearby/Shout/Online chat, 2 s rate limit, profanity filter, block/unblock.
- **Stage 4 — Security Hardening & Wardrobe:** Authoritative `life_jobs` catalog + `life_complete_shift_v2()` (zero client-supplied pay), 60 s rest cooldown, `life_wardrobe_catalog` (15 items incl. Police Uniform & Cashier Apron), `life_wardrobe_owned`, `life_buy_wardrobe_item()`.
- **Stage 5 — Housing:** `life_apartments` (5 units), `life_leases`, `life_rent_apartment()`, `life_end_lease()` with deposit refund.
- **Stage 8 — Police & Complaints:** `life_cases`, `life_file_complaint()`, `life_claim_case()` (police-only check), `life_close_case()`, crime limits (`10–25%`, `400 UC` cap, safe zones, 1 hr cooldown).
- **Stage 9 — Freelance Escrow:** `life_gigs`, `life_post_gig()` (atomic escrow hold), `life_take_gig()`, `life_release_gig_escrow()` (atomic payout).
- **Stage 10 — Client RPC Wiring & Rollout:** All Supabase RPC wrappers wired in `src/net/supabaseLifeBackend.ts`.

## SQL Rollout Order (Supabase SQL Editor)
1. `supabase/city_life_schema.sql` *(already run & verified)*
2. `supabase/city_life_stage2_jobs.sql`
3. `supabase/city_life_stage4_security_wardrobe.sql`
4. `supabase/city_life_stage5_to_9.sql`
