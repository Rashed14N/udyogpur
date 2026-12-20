# Udyogpur — Launch & Improvement Checklist

Last updated: 2026-12-20 · Live: https://udyogpur.vercel.app · Repo: https://github.com/Rashed14N/udyogpur

Legend: `[x]` done · `[ ]` to do · 🔴 must before real users · 🟡 should · 🟢 nice to have

---

## A. Done

- [x] City v2 Phases 1–3 built (street map, civic row, 30 building types)
- [x] Typecheck clean, 183 unit tests passing (2026-12-20)
- [x] `PROJECT_NOTES.md` written
- [x] Git initialised, pushed to GitHub (`main`)
- [x] Deployed on Vercel (status Ready), works on mobile
- [x] 10 free drivable cars + Garage (`G`) + smooth arcade driving model + Car Studio HTML designer (`car-studio/index.html`)

## B. Launch essentials (do first)

- [ ] 🔴 Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel → Environment Variables, then Redeploy (anon key only, never `service_role`)
- [ ] 🔴 Run `supabase/schema.sql` in Supabase SQL Editor
- [ ] 🔴 Supabase → Authentication → turn on **Allow anonymous sign-ins**
- [ ] 🔴 Add the Vercel URL in Supabase → Authentication → URL Configuration
- [ ] 🔴 Live test on phone AND laptop: register → daily coin → book floor → sign agreement → buy item → book service → choose building type
- [ ] 🔴 Clear test data in Supabase before announcing
- [ ] 🟡 Run `npm run build` and `npm run test:e2e` locally (not yet run in this review)
- [ ] 🟡 Check the "WebAssembly is not defined" text in Vercel's thumbnail is only the screenshot bot (open the site in a real browser and confirm the city loads)
- [ ] 🟡 Turn on 2FA on Vercel, GitHub and Supabase
- [ ] 🟡 Label the site "Beta"

## C. Make it work for startups (the core gap)

Startups can rent a floor but cannot show their own product. Everything here closes that gap.

- [ ] 🔴 **Showcase editor:** startup adds 3–5 products (name, tagline, price/"waitlist", images, link, EN + BN text) without code; stored in Supabase; shown on pedestals
- [ ] 🔴 **MVP display types:** screenshot/video screen, live demo link, product image, preset 3D shape, own `.glb`
- [ ] 🔴 **Call-to-action buttons:** Try demo, Join waitlist, Contact founder, Pre-order
- [ ] 🟡 **Startup profile card:** pitch, team, stage (idea/MVP/launched), sector, website, social links
- [ ] 🟡 **Shareable link** `/?startup=<name>` that teleports to the store
- [ ] 🟡 **Customise facade/interior:** logo, colours, sign text (Phase 4 "showroom" room fits here)
- [ ] 🟢 Demo room with a pitch screen; scheduled Demo Day using service slots

## D. Visitor value (why people come back)

- [ ] 🟡 Likes / comments / ratings on a product
- [ ] 🟡 Waitlist or email capture, CSV export for the startup
- [ ] 🟡 Per-startup analytics (visits, product views, CTA clicks)
- [ ] 🟡 "Featured startups" board and an explore list sorted by new / popular / sector
- [ ] 🟢 Simple 2D directory page of all startups (also helps SEO and sharing)

## E. Trust, safety and accounts

- [ ] 🔴 **Real login** (Google or email). Anonymous accounts are lost when browser data is cleared
- [ ] 🔴 Moderation: report button + admin review for uploaded content, size limits and file-type checks on uploads
- [ ] 🟡 Privacy policy and terms page (you will collect emails and user content)
- [ ] 🟡 Keep the "play coin, not real money; agreements are not legal contracts" notice visible in the UI
- [ ] 🟡 Rate limits on sign-up and bookings (anonymous sign-in limit per IP can hit shared networks)
- [ ] 🟢 Admin dashboard instead of using the Supabase dashboard

## F. Performance and scale

- [ ] 🟡 On-screen FPS and draw-call debug panel (`?debug`) and auto-lower quality when FPS drops
- [ ] 🟡 Test on at least 3 devices: old phone, mid phone, laptop
- [ ] 🟡 Realtime only when needed (free Supabase ≈ 200 concurrent connections)
- [ ] 🟢 Lazy-load Rapier / large chunks earlier on slow connections; show a clear loading progress
- [ ] 🟢 Monitor Vercel (≈100 GB/month on Hobby) and Supabase usage; plan upgrade to Pro if traffic or commercial use grows
- [ ] 🟡 Hobby plan is non-commercial: move to Pro before charging real money

## G. Reliability and maintenance

- [ ] 🟡 Protect `main`: work on branches, use Vercel preview URLs before merging
- [ ] 🟡 CI (GitHub Actions): run `npm run typecheck` and `npm run test:unit` on every push
- [ ] 🟡 Error reporting (e.g. Sentry free tier) so you see crashes from real phones
- [ ] 🟡 Supabase backups; the free tier pauses after ~1 week idle, so keep a simple uptime ping
- [ ] 🟡 After editing `cityPlan.ts`, `storesConfig.ts`, `catalog.ts` or `buildingTypes.ts`: `npm run db:sql` and re-run `schema.sql`
- [ ] 🟢 Add a changelog entry to `PROJECT_NOTES.md` after every release

## H. Growth

- [ ] 🟡 Custom domain (also avoids ISP issues with `*.vercel.app`)
- [ ] 🟡 Share preview image and page title (Open Graph tags) so links look good on Facebook, WhatsApp, LinkedIn
- [ ] 🟡 Free 1-month starter stall so founders can try before spending coins
- [ ] 🟢 Invite 5–10 real startups for a pilot and collect feedback
- [ ] 🟢 Phase 4: Rooms on Demand (12 room kinds, planner UI, `save_floor_plan`)
- [ ] 🟢 Refine all 10 car shapes/proportions in `car-studio/index.html`, export JSON/snippets, and apply to `src/vehicle/carProfiles.ts` & `src/config/cars.ts`

---

## Suggested order

1. **This week:** section B (get it fully working with Supabase)
2. **Next:** C (showcase editor) and E "real login", since startups need both to be useful
3. **Then:** D (feedback, waitlist), G (CI, error reporting), H (domain, share previews)
4. **Later:** F scaling, Phase 4 rooms, admin dashboard
