# City Life: an open-world multiplayer life game in Virtual City — Design

**Status:** draft for the owner to read and improve. Nothing is built from it yet.
**Date:** 2026-12-20
**Replaces:** the "startup city" idea (Udyogpur v2 phases 1–4). Phase 4 (rooms on demand) is dropped.
**Source prompt:** `C:\Users\rashe\Documents\Virtual-City\CITY-LIFE-GAME-PROMPT.md`

---

## 0. Read this first (summary for the owner, in Banglish; the game itself is English only)

Ei document e ekta open-world city game er puro design. Startup bad, tar jaygay manush er jibon: job, phone, freelance, cash/bank, dress, car, bari/apartment, police.

**Kivabe porba:**
- Section 1–3: keno, ki korbo ar ki korbo na, ekhon ki ache.
- Section 4: protita system alada alada, details shoho. Ekhane ami boro boro **numbers** (pay, rent, price) likhechi; segulo shudhu amar prostab, tumi bodlate paro. `❓` chinho mane tomar decision lagbe.
- Section 5–8: database, phone er sketch, purano startup data er ki hobe.
- Section 9–12: stage onujayi kaj, test, risk.
- Section 13: tomar jonno prosno (protitar sathe amar default uttor ache).
- Section 14: ami je call gulo nijei nisi, tumi check koro.

**Revision 3 (shobcheye notun):**
- **Startup concept pura delete:** code, database table, data, docs, Office Studio, Store Studio, Phase 4 branch, shob. Shudhu **city er map (rasta, district, plot, park)**, 3D engine, car system ar car studio thakbe (Section 2 ar 8).
- **City Center, Bank ar Admin Building delete kore notun baniye** (notun Job Centre/Town Hall, notun Bank, notun Police HQ), purano civic code ar interior ar UI ar kichu rakha hobe na.
- **Game puro English e.** Bangla text, Bangla toggle (`L`), Bangla font, Bangla string shob remove.

**Revision 2:**
- **Plot kena + building:** shob plot startup er rent er jaygay ekhon **kena jay**. Kichu plot **khali** (jomi kino, building baniye nao), kichu **ready building** (kine malik hoye jao), kichu **city er nijer** (hospital, police, bank). Malik hole apartment bhaRa dite paro, dokan khule **notun job vacancy** dite paro (Section 4.16).
- **Shob ekdine paoa jabe na:** energy, daily limit, construction time, delivery time, licence, level gate (Section 4.17).
- **Car showroom:** test drive, kisti-te kena, delivery time (Section 4.9).
- **100 ta NPC citizen:** nam, bari, job, routine shoho; tara kichu job e kaj kore, **onk job khali** thake (Section 4.14).
- **Aro interesting:** food order theke rider porjonto player-chain, taxi call, race, daily errand, event, achievement, photo mode (Section 4.18).
- **Kotha bolar upay:** pase daRale open chat (default on), private chat, voice call, emote wheel (Section 4.12).

**Tin ta boro decision (ami ja pick korechi):**
1. Online players er jonno ekta chhoto alada game server dorkar hote pare; shuru te Supabase diyei kaj chalabo, kintu code ta emon rakhbo jate server bodlano jay (Section 3).
2. Cash game theke ber hole hariye jay: ami prostab korchi cash "bag" hoye last position e poRe thakbe kichu minute, jate churi ar police gameplay-r sathe mile (Section 4.4). Tumi chaile shudhu delete kora jay.
3. "Job auto hobe": shift nijei choltei thake jotokkhon workplace e acho; chaile choto task kore bonus (Section 4.6).

---

## 1. Intent

### 1.1 Why
The owner wants a living city, not a startup showcase: a place where a visitor becomes a person with a
job, money, clothes, a car and a home, and meets other real people doing the same. The fun is in
ordinary city life made into a game: getting hired, working, saving, shopping, driving, being robbed,
being a police officer who finds the thief.

### 1.2 Goals
- A person (avatar) with a visible body that every online player sees.
- A **job for every kind of work a city has**, each with a limited number of **vacancies**.
- A **phone** as the main interface: jobs, freelance, bank, police complaints, map, messages, car, home.
- A **freelance market** whose content is discovered slowly.
- **Cash** (in pocket, can be stolen or lost) and **bank** (safe).
- **Shops with a fitting booth**, a **wardrobe**, and visible clothes.
- **Owned cars**, a **garage** at home, cars that other players see and can try to steal.
- **Apartments**: big buildings with many bookable rooms.
- **Land and property**: blank plots and ready buildings that **players can buy**; owners can build, rent out
  apartments and open shops that create real vacancies.
- **Slow, time-gated progress**: a player cannot acquire everything in one day.
- A **car showroom** with test drives and instalments.
- **100 NPC citizens** with homes, jobs and daily routines, so the city is alive and many jobs stay vacant.
- Players can **talk easily** to whoever is near, and privately or by voice with consent.
- **Police** as a player job; **theft** and **complaints** that police players investigate.
- Other online players, and **talking only by mutual consent**.
- Everything in **English** (no Bangla in the game).

### 1.3 Non-goals (for the first release)
- No real money, no real-money trading, no ads.
- No voice chat (text first).
- No weapons or violence. Crime is theft, not fighting.
- No player-to-player trading of items in the first release (land and buildings can be sold, see 4.16).
- No player-run banking, stock market or loans between players.
- No dedicated mobile app; it stays a web game that also works on a phone.
- No user-uploaded content (images, 3D) in the first release.

### 1.4 Anti-goals (a failure even if it technically works)
- A player can be robbed again and again until they quit (griefing).
- Police can arrest or fine anyone with no cause.
- Money appears that no rule created (a duplicated-cash bug, a client-trusted payout).
- The frame rate falls on an ordinary phone because of avatars and cars.
- A new player has nothing to do for the first ten minutes.
- The live site breaks for existing visitors during the switch.

---

## 2. Where we start

The site is live (`udyogpur.vercel.app`, repo `Rashed14N/udyogpur`, `main` auto-deploys on Vercel). It runs on
Three.js + Rapier + Vite + TypeScript, with Supabase (anonymous sign-in) for the shared rules. Read
`AGENTS.md`, `PROJECT_NOTES.md`, `CHECKLIST.md` first.

| Exists today | What happens to it |
|---|---|
| Street map, plots, roads, park, minimap, sky view, streaming of buildings, draw-call budget | **Kept.** This is the city. |
| 30 building types in six families, up to a 15-floor Super Mall, lifts, stairs, atrium | **Kept** as the shells of workplaces, shops and apartments. The startup tenancy on them is removed. |
| Civic row: Admin Building, City Center, Bank | **Deleted and rebuilt from scratch** (see 8.2): a new **Job Centre / Town Hall**, a new **Bank** and a new **Police HQ** on the same civic-row sites. Nothing of the old buildings, their interiors, counters, lifts-to-counters, panels or stations is kept. |
| Player controller, third-person camera, sounds, HUD, PWA | **Kept.** The game is **English only**: the Bangla strings, the language toggle and the Bangla font are removed. |
| **10 drivable cars**, garage UI (`G`), driving model, Car Studio (`src/vehicle`, `src/ui/garage.ts`, `src/config/cars.ts`) | **Kept and extended**: cars become owned items; the garage is tied to a home. Today the car choice is saved in the browser only and is free. |
| NPC people (`src/world/people.ts`, `personArt.ts`) | **Re-used** as the base for avatars and as NPC workers. |
| Office Studio, Store Studio, 140 office presets, the `office_layouts` table | **Deleted** (they belong to the startup idea). |
| The 256 plots (10 Main Street, 246 standard, nine districts), the 30 building types and the type picker with its 3D gallery | **Kept and turned into land ownership**: some plots are city buildings, some ready buildings for sale, some blank land for sale (4.16). A new Architect screen replaces the old picker. |
| Startups, plot rent, agreements, daily coin on the City Center, rooms (Phase 4), market for startup furniture | **Removed** (see section 8). |
| Anonymous sign-in | **Replaced** by real login (4.1), because cash, a car and a home must not vanish with browser data. |

Someone else may be editing this repo at the same time (uncommitted changes exist on `main`). The builder
works on a feature branch and never pushes to `main` without the owner's yes.

---

## 3. Approaches

### 3.1 How online players see each other (the big technical choice)

| | A. Supabase Realtime only | B. Small game server + Supabase | C. A first, B later behind one interface |
|---|---|---|---|
| What | Positions/chat go through Supabase Realtime channels. All rules in Postgres functions. | A Node WebSocket server (for example Colyseus) keeps positions, chat, presence; Supabase keeps money and rules. | Write the game against a `PresenceTransport` interface; ship with A; swap in B when players grow. |
| Cost | Free tier at first. | A cheap always-on server (Vercel cannot host WebSockets). | Free now, small cost later. |
| Scale | Free tier allows about 200 connections but only about 100 messages per second (verify on Supabase pricing). 10 positions per second per player means roughly **10–20 players moving at once** at the free tier. | Hundreds per server with area-of-interest filtering. | Same as A, then B. |
| Cheating | Positions come from the browser; the server can only check plausibility. | Server can check movement and zones properly. | Same as the one in use. |
| Work | Least. | Most (a second system to run and deploy). | A little more than A. |

**Pick: C.** Ship the first online stages on Supabase Realtime with at most about 20 players in one city
instance and a 4 per second position rate with interpolation. Hide it behind `PresenceTransport` so a game
server can replace it without touching the game rules. If the owner wants real crowds from day one, choose B
and accept the running cost and extra deployment work. ❓ (question 5)

### 3.2 How jobs "work automatically"
- **Idle only:** clock in, wait, get paid. Simple, boring, easy to cheat by leaving a tab open.
- **Active only:** every shift is a mini-game. Fun but heavy to build for 24 jobs.
- **Shift runs by itself while you stand in the work zone, with optional hands-on tasks for bonus pay.**

**Pick: the third.** The shift progress bar fills only while the player is inside the workplace zone (checked
by heartbeat). Optional tasks (serve a customer, scan an item, deliver a parcel) add a bonus and XP. Start
with one or two generic task types shared by many jobs, not 24 unique mini-games.

### 3.3 What happens to the cash when a player leaves
- **Delete it** (the owner's words): simple, harsh.
- **Drop it as a cash bag** at the last position for 10 minutes: others can pick it up; it expires.
- **Keep it, no rule:** removes the risk the owner wants.

**Pick: the cash bag**, with the rules in 4.4; a setting in one config file switches to pure deletion. ❓ (question 2)

---

## 4. The systems in detail

Conventions: **UC** is the play coin. All numbers are proposals kept in data tables so the owner can tune
them without code. Every state-changing action is a Postgres `security definer` function mirrored by
`LocalBackend` (tests) and refused by `OfflineBackend`, as today.

### 4.1 Account and identity
- **What the player sees:** a start screen with "Continue with Google" or "Email link". First login asks for a
  display name (unique, 3–16 characters, profanity filter for English and Banglish, meaning Bangla written in English letters) and the avatar basics.
- **Why:** money, a car and a home must survive a cleared browser. Anonymous sign-in is dropped for the
  full game. A "Guest" mode (try the city, no jobs, no money) may stay so that new visitors can look around.
- **Rules:** one account, one character (❓ question 11: or up to three). Name changes cost UC and are limited
  to once in 30 days. Age: a short notice that the game is for 13 and over (❓ policy to confirm).
- **Edge cases:** two logins at once (the second one kicks the first with a message); banned names.

### 4.2 Avatar and wardrobe
- **Base body:** skin tone (8), hair style (10) and colour (12), build (3). Chosen at first login, editable at a
  barber shop for a small fee.
- **Wearing slots:** head, face, top, bottom, shoes, outer layer, accessory. A **uniform** layer is added
  automatically while on shift (and removed after).
- **Rendering:** built from boxes and cheap shared materials (same style as the NPCs in `personArt.ts`). Other
  players' avatars beyond 40 m use a simplified version; beyond 80 m they are a tinted marker only.
- **Animations:** idle, walk, run, sit (benches, car seats), wave, point, hand-up (police stop). 8 emotes.
- **Data:** a player has `appearance` (base) and `outfit` (slot to item). Items come from shops (4.8).
- **Budget:** up to 20 visible avatars at once on a mid phone; test with 30.

### 4.3 The phone
Opened with **P** (on a touch screen, a button). It is a full-screen panel, not a world object, and it works
while walking (movement is paused only while typing).

```
+---------------------------+
| 09:41        Bank 12,450 UC |   <- time, bank balance
|                           |
|  [Jobs]   [Freelance]     |
|  [Bank]   [Map]           |
|  [Police] [Messages]      |
|  [Car]    [Home]          |
|  [Shop]   [Settings]      |
|                           |
| Cash in pocket: 1,240 UC  |
+---------------------------+
```

| App | What it does |
|---|---|
| Jobs | Vacancies by category; apply; my application status; my job (shift, pay, XP, quit). |
| Freelance | Browse, post and take gigs; my gigs; reputation (4.7). |
| Bank | Balance, transfer to a player, statement, pay bills. |
| Map | City map; set a GPS line to a job, home, shop, car; shows other friends if they share. |
| Police | File a complaint; my cases; (for police) the case desk (4.11). |
| Messages | Conversation requests, private chats, friends, blocked list (4.12). |
| Car | Where is my car, lock/unlock, call it to me (if parked on a street), garage. |
| Home | My lease, rent due, furniture slot, garage space (4.10). |
| Shop | Order things for delivery to the wardrobe (clothes need the booth first time; see 4.8). |
| Property | Plots and buildings for sale, my deeds, construction countdowns, rent and tax due, list for sale (4.16). |
| Food / Taxi / Courier | Order food, call a taxi, post a parcel (4.18). |
| Showroom | Cars, instalments, delivery countdown, book a test drive (4.9). |
| Errands and Events | Today's errands, city events, achievements, leaderboards (4.18). |
| Photos | Camera roll, City Moments feed (4.18). |
| Settings | Language, quality, chat visibility, privacy. |

- A notification bar shows shift reminders, pay received, a stolen alert, a case update.
- The phone is the only place to file crime reports. There is no battery in the first release.

### 4.4 Money: cash and bank
- **Two balances:** `cash` (pocket) and `bank`. Starting state: 500 UC cash and 0 bank. Wages are paid into
  the bank. Freelance payouts go to the bank. Small shop sales and tips are cash.
- **Moving money:** deposit and withdraw at the Bank building or at an **ATM** (placed at the plazas, malls, the
  station); the phone Bank app can **transfer bank to bank** (fee 1%, minimum 1 UC) but cannot withdraw.
- **Pocket cash can be stolen** (4.11). **If the player leaves the game** (explicit quit, or a disconnect
  longer than 60 seconds), the cash in the pocket becomes a **cash bag** at the last position:
  - the bag is visible to nearby online players, can be picked up by anyone (hold E for 2 s), lasts 10 minutes
    and then disappears for good;
  - the owner is warned before quitting ("You carry 1,240 UC. Deposit first?") with a one-tap Bank button;
  - a bag inside a **safe zone** (Bank, police station, apartment building lobby, spawn plaza) cannot be
    picked up by other players and is returned to the owner's bank after 10 minutes;
  - config switch `CASH_ON_LEAVE = 'bag' | 'delete' | 'keep'`.
- **Ledger:** every movement is a row with a reason code (wage, rent, purchase, theft, bag-pickup, fee, gig,
  fine, refund). The statement shows it, filtered, as today.
- **Sinks (so money does not inflate):** rent, shop prices, car purchase and tax, fines, transfer fees, clothes,
  fuel (later). Tune with section 4.13.
- **Anti-cheat:** the page never changes a balance. Only functions do, inside one transaction with the wallet row locked.
- **Edge cases:** a bag dropped in a spot that is not reachable (inside a wall); cash overflow (cap pocket cash
  at 5,000 UC; extra goes to the bank automatically at the first ATM); two players picking the same bag at once
  (the first transaction wins).

### 4.5 Jobs and vacancies

#### 4.5.1 Rules
- A player holds **one main job**. A job belongs to an **employer building** and has **N vacancy slots**.
- The Jobs app lists each job with: title, building, distance, pay per shift, shift length, requirements,
  `filled / total` slots. A job with no free slot shows "No vacancy".
- **Apply:** a button. The server checks requirements and slot availability. Simple jobs are **instant hire**;
  jobs with a licence or interview (police, doctor, driver) go through a **short test** (a 5-question quiz about
  the job, or a driving test course) and a one-day **review window**.
- **Slot lifecycle:** applying holds nothing; being hired takes a slot; quitting, being fired, or being inactive
  for 7 days frees it. If two players apply to the last slot at the same moment the first transaction gets it.
- **Quitting** is free but starts a 30-minute cooldown before taking the next main job.
- **Level and XP:** each job has levels 1–5. XP comes from completed shifts and bonus tasks. A higher level pays
  more and unlocks the next title (for example Cashier → Senior Cashier → Shift Manager).
- **Firing:** automatic for abandoning shifts (3 missed in a row), by a police dismissal, or by the **owner of a
  player-run business** for their own staff (one day notice, a reason, visible on the record, and a quick appeal
  to the owner of the game for abuse, see 4.16.4). City and NPC employers never fire players.

#### 4.5.2 The job catalogue (starting list; data-driven)
Pay is per completed shift at level 1 (see 4.6 for shift length). `Slots` is the launch total across the whole
city (more workplaces and player-owned businesses add slots later). `NPC` is how many of those slots the 100
NPC citizens (4.14) hold at the start. `Free` is what a real player can apply for on day one.

| # | Job | Workplace | Slots | NPC | Free | Level-1 pay | Requirement | Notes |
|---|---|---|---|---|---|---|---|---|
| 1 | Cashier | Shop / supermarket | 20 | 6 | 14 | 70 | none | instant hire |
| 2 | Shop assistant | Clothes / electronics shop | 14 | 5 | 9 | 70 | none | sells in the shop |
| 3 | Cook | Restaurant | 10 | 4 | 6 | 80 | none | cooks player food orders (4.18) |
| 4 | Waiter | Restaurant / café | 12 | 5 | 7 | 70 | none | |
| 5 | Barista | Café | 8 | 3 | 5 | 75 | none | |
| 6 | Cleaner | Offices / malls | 16 | 7 | 9 | 60 | none | easiest, always has slots |
| 7 | Security guard | Bank / mall / apartments | 12 | 6 | 6 | 90 | none | |
| 8 | Delivery rider | Any (orders) | 15 | 4 | 11 | 100 | none | delivers food/parcels (4.18) |
| 9 | Taxi / CNG driver | Taxi stand | 10 | 3 | 7 | 110 | driving licence | takes player taxi calls (4.18) |
| 10 | Bus driver | Bus depot | 6 | 3 | 3 | 120 | licence, level 3 in any job | fixed route |
| 11 | Mechanic | Garage / workshop | 6 | 3 | 3 | 120 | none | repairs and repaints cars |
| 12 | Construction worker | Building site | 12 | 7 | 5 | 100 | none | speeds up building (4.16) |
| 13 | Electrician | Workshop | 5 | 2 | 3 | 130 | quiz | |
| 14 | Plumber | Workshop | 5 | 2 | 3 | 130 | quiz | |
| 15 | Tailor | Clothes shop | 5 | 3 | 2 | 100 | none | |
| 16 | Barber | Salon | 6 | 2 | 4 | 90 | none | changes players' hair |
| 17 | Bank teller | Bank | 6 | 3 | 3 | 120 | quiz | |
| 18 | Office clerk | Office tower | 20 | 8 | 12 | 100 | none | |
| 19 | Software developer | Office tower | 8 | 3 | 5 | 160 | quiz | also takes freelance gigs |
| 20 | Journalist | Newsroom | 4 | 1 | 3 | 130 | quiz | writes the city news (4.18) |
| 21 | Teacher | School | 6 | 4 | 2 | 140 | quiz | teaches the licence classes |
| 22 | Nurse | Hospital | 8 | 4 | 4 | 140 | quiz | |
| 23 | Doctor | Hospital | 4 | 2 | 2 | 220 | quiz + level 3 nurse | |
| 24 | Pharmacist | Pharmacy | 3 | 1 | 2 | 130 | quiz | |
| 25 | Farmer / market vendor | Bazaar | 10 | 6 | 4 | 80 | none | |
| 26 | **Police officer** | Police station | 8 | 3 | 5 | 150 | quiz, clean record, review | special rules (4.11) |
| 27 | Firefighter | Fire station | 4 | 0 | 4 | 140 | quiz | stage 10 |
| 28 | Car salesperson | Showroom | 4 | 0 | 4 | 110 + commission | none | gives test drives (4.9) |
| | **Total** | | **247** | **100** | **147** | | | about 60% of slots are vacant |

- ❓ Question 8: which of these do you want first, and what is missing? Start the first release with about 12
  (rows 1, 2, 4, 6, 7, 8, 9, 11, 17, 18, 22, 26) and add the rest as data. NPCs hold slots only in the jobs
  that are live.
- **NPC slots are real slots.** A player cannot take them, so the Jobs app shows `7 of 10 filled` with some
  holders marked as "city staff". This keeps the city believable and keeps many jobs open.
- **More vacancies appear over time:** each player-owned shop or restaurant (4.16) adds its own slots, and
  the city adds a new workplace now and then (an event, 4.18).

### 4.6 Shifts, energy and automatic work
1. The player is hired. The phone shows **My job → Start shift** and a map line to the workplace.
2. At the workplace the player enters the **work zone** (a marked area, for example behind the counter) and
   presses **Clock in**. The avatar puts on the uniform.
3. A progress bar fills **while the player is inside the zone**. **A shift is 10 real minutes** at level 1
   (❓ question 7). Leaving pauses it; leaving for more than 2 minutes cancels the shift (no pay, energy lost).
4. **Bonus tasks** appear now and then (a customer waves; a parcel needs a scan): do it in 20 seconds for
   +10% pay and XP. Missing one costs nothing.
5. At 100% the server pays the wage to the bank, adds XP and offers **Start another shift**.
- **Energy** (the main pacing rule, see 4.17): each shift costs **15 energy** of 100. Energy returns at 1 point
  every 2 minutes (30 per hour), and **fully in about 20 minutes of sleeping in a bed** at home. Energy keeps
  returning while offline, up to 100. So a player works about 6 shifts in a burst, then about 2 per hour.
- **Server checks:** the client sends a heartbeat every 15 seconds with its position and the shift id; the
  server accepts progress only if the position is inside the zone and the move since the last beat is
  possible at running speed.
- **Drivers and riders** have a route task instead of a zone: complete N stops.
- **Offline:** shifts do not run while logged out.

### 4.7 Freelance market
- **Idea:** a board of gigs, posted by players (and by seeded NPC clients), that a player can take next to a job.
- **Gig fields:** title, description (200 characters, filtered), category, price (10–5,000 UC), deadline
  (1–72 hours), required reputation level, status.
- **Flow:**
  1. Poster pays the price into **escrow** (a server-held amount; the poster's bank is debited).
  2. A worker takes the gig (one worker per gig) and marks it **Delivered** with a short text or a pick from
     a fixed list of delivery types.
  3. The poster **accepts** (worker is paid minus a 5% market fee) or **rejects with a reason**.
  4. No answer in 24 hours after delivery: auto-accept. Deadline missed with no delivery: the poster is refunded.
  5. A rejection the worker disputes goes to a **dispute queue** that player moderators (a trusted level) or
     the owner resolve; stage 8 ships with owner-only resolution.
- **Reputation:** both sides rate 1–5 after a gig. Reputation levels 1–5 unlock higher-priced gigs and more categories.
- **Slow discovery:** categories appear as reputation grows: Level 1 shows delivery and errands; Level 2 adds
  design and writing; Level 3 adds repairs and translation; Level 4 adds consulting and software; Level 5
  adds rare "contracts" (large, with a deposit). The Freelance app hints ("3 more gigs to unlock Design").
- **Seeded gigs:** about 40 NPC gigs rotate so the market is never empty.
- **Anti-abuse:** gigs between the same two accounts count once per day for reputation; posting a gig
  costs a 1 UC listing fee; no gig text outside the filter; report button on every gig.

### 4.8 Shopping, the booth and the wardrobe
- **Shops** are buildings with a shop assistant and a catalogue (clothes, shoes, accessories; later food,
  electronics). Some goods are placed on racks in 3D, all are listed on a **catalogue screen** when you press
  E at a rack (so we do not need to model 500 items).
- **Fitting booth:** a small room in clothes shops. Step in and a curtain closes (others cannot see you). The UI shows a
  **preview avatar** (rotate, zoom) wearing the item; choose size (cosmetic) and colour; **Buy** or **Try next**.
- **Buying** debits cash or bank (choose at the till), adds the item to the **wardrobe**.
- **Wardrobe:** at home (4.10) and in the phone. Pick what to wear in each slot; save up to 5 **outfits**.
- **Item data:** id, slot, name, price, shop, mesh recipe (the parts and colours), rarity, uniform-only flag.
- **Starter set:** 40 items (10 tops, 8 bottoms, 6 shoes, 8 headwear, 8 accessories). More as data.
- **Rules:** items cannot be sold or traded in the first release. A player can discard items.
- **Edge cases:** wearing an item that is removed from the catalogue (it stays in the wardrobe); a uniform
  is never sold.

### 4.9 Cars, the showroom and the garage
- **Exists:** 10 cars (`src/config/cars.ts`), the driving model, the garage overlay, Car Studio. Today they are free
  and chosen in the browser.
- **New:** cars become **owned items**, bought at the **Car Showroom**.

#### The showroom (a real building)
- A glass building (a Glass Office or Mall ground floor) with the **10 cars on turntables**, each with a price tag
  and a stats card (the garage cards are reused). Walk around, press E on a car to open its card: colours,
  top speed, acceleration, price, and **Test drive** / **Buy**.
- **Test drive:** a 3-minute drive on a marked loop; a **car salesperson** (a player with that job, or an NPC if
  none is on shift) sits in the passenger seat and earns a commission if you buy within the hour. You cannot
  keep or damage the car; it returns after 3 minutes. One test drive per car per day.
- **Buying:** pay in full from the bank, or **in instalments**: 30% down, the rest over 7 days (about 15% extra
  in total, a UC sink). Missing two instalments repossesses the car (it returns to the showroom; the down
  payment is lost). A **driving licence** is required (4.17).
- **Delivery takes time** (4.17): 10 minutes for a hatch up to 24 hours for the Super. The phone shows a
  countdown; the car then appears at the player's home garage or the showroom forecourt.
- **Trade-in:** sell a car back at 55% of its price at any time.
- **Price list (proposal):** City Hatch 3,500; CNG Auto 2,500; Pod 4,000; Family Sedan 6,500; Coupe 12,000;
  Pickup 9,000; Van 8,000; SUV 14,000; Taxi 7,000 (taxi drivers only, see 4.5); Super 60,000.
- The first vehicle is a free **starter scooter** (❓ question 10).

#### Owning and using the car
- A **plate number** is generated. A player may own up to 3 cars (garage space permitting).
- **Paint** is changed at a workshop (a mechanic does it) for a fee.
- **Where it lives:** parked in a garage space at the player's **home** (safe, cannot be stolen) or **on the
  street** (can be stolen if unlocked or lock-picked). Leaving the game with the car on the street leaves it there.
- **Driving:** other players see the car, its colour and plate; collisions with players are soft (a push, no damage)
  in the first release; speed limits are enforced by speed cameras (fine, 4.11).
- **Lock/unlock** from the phone (Car app) when within 20 m. A locked car needs 8 seconds of lock-picking to steal.
- **Garage overlay** (key `G`): shows my cars, parks one or brings one out when standing at my home garage; the old
  "pick any of 10" mode is kept only for Guest mode.
- **Fuel/damage:** none at first (❓ question 12).
- **Performance:** only cars within 120 m are drawn in full detail; far parked cars use one box.
- **Races (4.18):** a race track beside the Harbour Docks; entry fee, winner takes the pot minus 10%.

### 4.10 Housing: apartments and rooms
- **Buildings:** the large apartment buildings (the tall brick/glass/mall families can be skinned as apartments).
  Each has a **lobby** (safe zone, a reception NPC, lift) and many **units** on its floors, each with a door
  number on the phone.
- **Unit types:** Studio, 1-bed, 2-bed, Penthouse (sizes and prices below). Each unit has: a front door that only
  the tenant (and invited guests) can open, a bed (sleep sets the spawn point), a wardrobe, a few **furniture
  slots**, and optionally a **garage space** (shared basement garage for the building).

| Type | Rent per real day (proposal) | Deposit | Garage space |
|---|---|---|---|
| Studio | 150 UC | 300 | no (+60/day for a space) |
| 1-bed | 260 | 520 | 1 included |
| 2-bed | 420 | 840 | 1 included |
| Penthouse | 900 | 1,800 | 2 included |

- **Booking:** phone Home app → pick a building → see free units with floor, view, type → **Book**. Pays
  the deposit and the first day. A tenant can hold **one unit** (❓ question 11 about more).
- **Landlords:** a unit in a **player-owned** apartment building pays its rent to the owner (city fee 10%); the
  owner sets the rent within 70–150% of the default (4.16.4). City blocks pay the city.
- **Rent:** charged from the **bank** each real day at the same hour. If the bank has too little, the unit goes
  into **arrears**: a 3-day grace period (warnings on the phone), then the tenancy ends, the deposit covers
  what is owed, and belongings move to a **storage box** the player can claim by paying the debt.
- **Leaving:** end the tenancy any time; the deposit is returned minus unpaid rent.
- **Visitors:** the tenant can invite a friend (they can enter for 2 hours).
- **Privacy:** the interior is not visible from the street; other players cannot enter without an invite.
  Police can enter only with a **warrant** issued by a police rank 3+ player after a case (stage 7).
- **Furniture:** a small catalogue (bed, desk, sofa, TV, plant, shelf) placed into fixed slots. The Phase 3/4
  work (stairs, lifts, room packer, wall/door builders) is the base for the interiors; units are
  generated from a template, not hand-built per apartment, and only the tenant's unit is built when they are inside.
- **Edge cases:** all units taken (the phone shows "No units" and a waiting list); two players booking the same
  unit (first wins); a player offline for 7 days (rent keeps charging; at arrears the tenancy ends).

### 4.11 Police, theft and complaints

#### 4.11.1 Police as a job
- Slots 8 at the start. Requirements: level 2 in any other job, **no unresolved crimes**, pass the quiz, a one-day
  review. Uniform, a **badge**, and a **police phone tab**. Ranks 1–4; rank 3+ can issue warrants and
  promote rank 1–2. The owner is the root admin who can dismiss anyone.
- A police shift runs like other jobs but it is **on call**: standing at the station or patrolling pays a base
  wage, solving a case pays a bounty.
- **Oversight (so police cannot abuse):** every arrest/fine/warrant is logged with the case id; the arrested
  player can **appeal** from the phone; the owner reviews appeals and can reverse and dismiss. A player can
  file a complaint against an officer.

#### 4.11.2 Crimes (the only ones in the first release)
| Crime | How | Limits |
|---|---|---|
| **Pickpocket** | Stand within 1.5 m of a player and hold E for 3 s. Takes 10–25% of their pocket cash, up to 400 UC. | A victim who is facing you sees a warning bar and can move away to cancel. Cooldown 10 minutes per thief. Not in safe zones. Not against players with under 15 minutes played or with under 100 UC cash. A victim can be robbed at most once per hour. |
| **Car theft** | Lock-pick a street-parked car for 8 s (or just enter if unlocked). | Not from home garages. The car shows a **stolen** flag once reported. Cooldown 20 minutes. |
| **Speeding / reckless driving** | Detected at speed cameras. | Fine 50–300 UC, no jail. |
- **Jail:** an arrest teleports the player to the cell for **3 minutes** (a timer, not a ban); they can chat with the
  police but not move away; wage jobs are blocked until released. A bail option costs 100 UC.
- **Heat:** a thief carries a hidden **heat** that rises with each crime and decays by the hour; high heat
  makes police tools show the person more often. No heat, no trace.

#### 4.11.3 Complaint → investigation → arrest
1. **Victim files a complaint** in the phone Police app: type (cash / car), time, place (the app pre-fills
   from the event), suspect (a name from "players near me then", if the victim saw one), and a text.
   The server already knows when a bag or car was stolen (it recorded the event), so a **fake complaint** can
   be rejected automatically ("no such event").
2. The complaint becomes a **case** in the police queue (priority by amount). Online police see an alert.
3. **Police tools:**
   - **Case desk:** list, claim a case, notes, status.
   - **Scene replay:** the last **5 minutes** of public events around the scene (who came near; names appear as
     `Player #4821` until a case has an identified suspect; only players within 15 m of the scene appear).
   - **Camera points:** fixed cameras at the plaza, bank and mall record who entered/left (names visible to police).
   - **Car tracker:** a stolen car pings its position every 30 seconds for 15 minutes; police see a moving dot.
   - **Interview:** open a consent chat with a suspect (the suspect may refuse).
   - **Arrest:** within 3 m of a suspect with **enough evidence** (the server checks that the suspect was at
     the scene, or in possession of the stolen car/cash) → 5 s cuff → jail. Arresting without evidence is blocked.
   - **Fine:** for traffic cases.
4. **Recovery:** returning a stolen car puts it back with the owner; confiscated cash goes back to the victim's
   bank minus nothing. The officer gets a bounty (100 UC + 20% of recovered cash up to 200 UC).
5. **Resolution:** a case closes as Solved, Unsolved (after 24 hours) or Dismissed. The victim sees it on the phone.
- **No police online:** cases wait; an **NPC officer** may close small cases as "Unsolved" after a delay and
  return nothing. Players are told how many officers are online.

#### 4.11.4 Griefing protection (summary)
Safe zones; new-player shield (15 minutes); victim cap of one robbery per hour; cooldowns; a "report player" button;
the owner can ban and reverse any transaction from the admin tools. Crime numbers (percentages and caps) live in
a config table for tuning. ❓ question 3.

### 4.12 Other players: talking, friends and safety
Talking is a main feature. There are **four layers**, from open to private, so people can chat easily and still
control who talks to them.

| Layer | Who hears | How | Default |
|---|---|---|---|
| **Nearby chat** | everyone within 15 m | Press **Enter**, type; a bubble shows over the head and a line enters the chat log | **On** for everyone |
| **Shout** | everyone within 40 m | `/s` or the Shout button | On, 1 per 20 seconds |
| **Private chat** | two people (or a small group of up to 6) | Needs the other side's **Accept** | Request first |
| **Voice** | the people in the call | Needs **Accept**; then proximity voice or a call | Off until accepted |

- **Nearby chat details:** 200 characters, 1 message per 2 seconds, English and Banglish (Bangla written in English letters), a
  filter on swear words. The chat log keeps the last 100 lines. A player can switch nearby chat to
  **friends only** or **off** in Settings, and mute any one person.
- **Private chat:**
  1. Point at a player and press **Talk** (or tap their name tag, or use Messages on the phone).
  2. The other player sees "Rafi wants to talk. Accept / Decline / Block." On accept a window opens for both.
  3. Either side can end it. A declined request cannot be repeated for 10 minutes.
  4. Groups: the host invites; each invited person must accept.
- **Voice:** peer-to-peer (WebRTC) between the people who accepted, with signalling through Supabase Realtime, so
  no voice server is needed for small groups (up to 4 at once; more needs a paid service). A speaking ring shows
  over the avatar. **Proximity voice** (hear the accepted people only when within 10 m) is the default while in
  a call; push-to-talk is an option. Some networks need a relay (TURN), which may cost money (❓ question 4).
  Voice ships in stage 3b after text.
- **Quick talk** for people who do not want to type: an **emote wheel** (wave, point, thumbs-up, laugh, dance,
  salute, sit, hands-up) and a **phrase wheel** of 16 common sentences in English ("Hello", "Need a
  job?", "Where is the bank?", "Thank you", "Police!", "Follow me").
- **Friends:** send/accept friend requests. Friends see each other on the map and can message from anywhere,
  and can **invite to their home** (4.10) or **ride along** in a car (a passenger seat).
- **Social places:** café tables, park benches, the cinema and the rooftop garden have **sit spots**; sitting next to
  someone starts a relaxed chat (nearby chat range grows to 25 m while seated).
- **Name tags:** name and a small icon for job (only when in uniform) or "new player". Titles from achievements
  (4.18) are optional.
- **Block and mute:** blocking hides the blocked player's avatar, bubbles and messages and prevents requests.
- **Report:** on every player, gig, message. Goes to a moderation queue (the owner at first). Three upheld
  reports cause an automatic 24-hour chat mute.
- **Filtering:** words filter on names, gig text and chat; links are not clickable; phone numbers and addresses
  are blanked.
- **Minors:** the 13+ notice; chat can be limited to nearby-only for accounts that choose "restricted".

### 4.13 Economy balance (the numbers behind the numbers)
These are proposals, kept in one config table. The pacing rules that stop "everything in a day" are in 4.17.

**Income (level-1 jobs, with the energy rule):** a player who plays 3 hours in a day works about 12 shifts
(6 from full energy, then about 2 per hour) at about 70–100 UC: **about 850–1,200 UC a day**. A higher-level
job or a good freelance gig adds roughly 30–60%.

**Costs (proposal):**

| Thing | Price | Typical time to afford (3 h/day, basic job) |
|---|---|---|
| Studio apartment, per real day | 150 | pays for itself in a few shifts |
| A clothes set | 200–600 | a day |
| Scooter / CNG Auto | 0 / 2,500 | day 1 / about 3 days |
| City Hatch (30% down) | 3,500 | about a week |
| Family Sedan | 6,500 | about 2 weeks |
| Blank plot (small, outer district) | 20,000 | about 4–5 weeks |
| Ready shop building | 60,000+ | about 3 months |
| Super Mall construction | 600,000+ | a long-term goal (months, with income from other buildings) |

**Sinks:** rent, car purchase and instalment interest, clothes, transfer fee 1%, market fee 5%, fines, repair, bail,
**land tax** (4.16), construction cost.
**Faucets:** wages, gig payouts, bounties, daily login (50 UC once a day, 7-day streak 100 UC), business income (4.16).
**Watch:** total UC in the world and its change per day is shown in the owner's admin dashboard (4.15). If prices
or wages drift, the owner changes the table, not the code.

### 4.14 NPC citizens (100 people) and the living city
The city starts with **100 named NPC citizens** so it is never empty and so many jobs are already taken (and
many are not: see the `Free` column in 4.5.2).

- **Who they are:** generated once from a fixed seed, so they are the same for everyone. Each has a
  Bangladeshi-style English name (for example "Karim Uddin"), age 18–70, an avatar (built by the same code as player
  avatars, with different outfits), a **home** (an apartment unit or a house), a **job** (a real slot) and a
  **personality line** (a short greeting and 3 things they say).
- **Where they work:** they hold the slots listed in the `NPC` column (6 cashiers, 8 clerks, 7 construction
  workers, 3 police, 2 doctors and so on). When a player shops at a counter run by an NPC, the NPC serves them.
  Where a player holds the slot, the player serves.
- **Daily routine** (on the game clock, see 4.19): wake at home, travel to work (walking, bus or car), work,
  lunch at a café or restaurant, work, shop or visit the park, home. About a third go out in the evening.
  They are **simulated simply**: only NPCs within about 150 m of a player are animated; the others are
  "somewhere" and appear at the right place when you come near. This keeps the frame rate.
- **Talking to NPCs:** press E for a greeting and a one-line rumour or tip ("The bank needs tellers", "Watch your
  pockets near the station tonight"). Some NPCs give **errands** (4.18).
- **Customers:** NPCs are also the main customers of player-owned shops and restaurants (4.16), so a
  business earns something even with no player visiting.
- **Crime and police:** NPCs can be **victims** of NPC crimes in the background (the news mentions them), and
  3 NPC officers solve small cases slowly (4.11). Players cannot rob NPCs (no cash gain), so theft is
  player-versus-player only.
- **They never leave their slot**, are never fired, and are not paid in player-visible UC (their wages are
  simulated).
- **Seeded gigs** (4.7) are posted by NPC clients.
- **Count and data:** `npc_citizens` table (id, name, age, outfit, home unit, job, schedule type, lines), 100
  rows seeded by a script with a fixed seed so tests can pin it.
- **Look and fun:** buskers in the park, street vendors in the Bazaar, a lost child event, an NPC thief the
  police must catch when few players are online (low rewards).

### 4.15 Admin, safety and fairness
- **Admin dashboard** (owner only, a separate page): players online, UC in the world, queue sizes (reports,
  disputes, appeals), ban / mute / reverse a transaction, edit job/price/crime tables, announce.
- **Rate limits** on every function (applications, transfers, gigs, chat).
- **Cheat limits:** the server cannot see the physics, so it relies on plausibility (speed, zone, timing) and
  on bounded payouts (shift cap, per-hour caps). A suspected cheater is flagged for the owner.
- **Privacy:** only a display name is public. Email is never shown. A "delete my account" button erases
  personal data and cash/bank, and frees job slots and units.
- **Children/safety notice** and a visible "play money, not real" label stay.

---

### 4.16 Land and property: blank plots, ready buildings, owners
The city's **256 places** (10 on Main Street, 246 standard 48 × 40 m plots in nine districts) stay on the map.
Their meaning changes from "startup rent" to **ownership**.

#### 4.16.1 Three kinds of plot
| Kind | What it is | Count at start (proposal) | Can a player buy it? |
|---|---|---|---|
| **City building** | a hospital, police station, bank, school, mall, fire station, big apartment blocks, bus depot | about 70 | No (public, with NPC and player jobs) |
| **Ready building** | an existing shop, restaurant, office, workshop, small apartment house that an NPC owner sells | about 40 | **Yes**: buy it and you are the owner |
| **Blank plot** | an empty fenced plot with a "For sale" board and a price | about 136 | **Yes**: buy the land and **build** |

(Main Street's 10 places are city-owned: the Job Centre, showroom, cafés and so on.) The For-sale boards, the map
and the sky view show the three kinds in three colours, and the phone has a **Property** app with a list,
filters (district, size, price) and a GPS button.

#### 4.16.2 Buying
- **Price** = base land price of the district × a size factor (all standard plots are the same size) × a
  **demand factor** that rises as more plots in the district are sold (+1.5% per sold plot) and falls back slowly.
  Rough range 12,000 (outer districts) to 40,000 (Startup Square, Riverside, Skyline Heights) for land.
- **Rules to keep it fair** (also the time gate, 4.17): you need **city standing level 2** (reached by working,
  paying rent and completing errands) to buy a plot, level 4 for a second plot; **one purchase per 3 real days**;
  each extra plot you own raises the price of your next by 15%. Maximum 5 plots per player.
- Payment from the bank. Ownership is recorded in `properties`; a **title deed** appears in the Property app.

#### 4.16.3 Building on a blank plot
- Choose a **building type** from the 30 types in a new **Architect** screen (the building-type data and the family 3D modules are reused for a rotating preview; the old Admin Building gallery is deleted):
  floors, footprint, a **construction cost**, and a **build time**. Cost proposal: from 8,000 (1 floor, model 1) up to
  600,000 (15-floor Super Mall); build time: 3 real hours for 1 floor, +3 hours per extra floor, so the Super Mall
  needs about 45 hours.
- During construction the plot shows a **site with scaffolding and a countdown sign**; construction workers
  (players with that job) can **work the site**: each shift cuts 20 minutes off the countdown for that site (up to
  half the total), so building is a shared effort. The owner can also pay "rush" for +50% cost to cut 25% of the time
  (once).
- When done the owner picks the **purpose** (an allowed list per building family): apartments, shop,
  restaurant, office, workshop, clinic, school, showroom and so on, a **name** and a **sign colour**.

#### 4.16.4 What an owner can do
- **Rent out apartments:** an owner of an apartment building sets the rent per unit (within 70–150% of the
  default), gets the rent in the bank each day (city fee 10%), can see tenants and arrears, and can
  end a lease with 3 days' notice. (The apartment rules in 4.10 apply; city blocks use the default rent
  and pay the city.)
- **Open a business:** a shop, restaurant, café, workshop or office with a **business account** (a separate balance).
  - **Create vacancies:** pick jobs from the catalogue that fit the building (a restaurant: cook, waiter,
    cleaner, rider), set the number of slots (up to the building's capacity) and the wage band. These are
    **real vacancies** on every player's Jobs app. The owner approves or declines applications (or sets auto-hire).
  - **Pay the wages** from the business account each shift. If the account is empty the wage is paid late and the
    employee may quit; the owner's reputation drops.
  - **Income:** NPC customers walk in by hour and by footfall (district, time of day, how many staff on shift);
    each sale adds to the business account (a simple model, tuned so that a staffed restaurant returns about
    20–30% of its price in a month); player customers pay at the till and the money goes to the business
    account. The owner withdraws profit to their bank (a 5% fee) at any time.
  - **Owner can work too** in their own business and appears as an employee for the shift.
  - **Fire an employee** (with a reason, one day notice and a visible record) or promote them.
- **Rename, repaint, add rooftop signs**; a fee each time.
- **Sell:** back to the city at 70% of the **land price paid** (not the construction), instantly; or **list** at a
  chosen price to other players (5% fee). A building with a lease or employees can be sold; leases and
  employment continue with the new owner.
- **Land tax:** 1% of the land value per real week, charged from the bank. 14 days unpaid: the property is
  **repossessed** and auctioned (the owner keeps 50% of the land value after debts).
- **Safety:** the owner cannot enter apartment interiors of tenants. Owners cannot steal wages: all money
  moves are server rules and are recorded.

#### 4.16.5 The city as a whole
- New buildings change the city's look and jobs: it is the long-term goal of the game for ambitious players.
- A district shows its **owner board** (the top owners) and tags like "Riverside: 12 of 20 sold".
- ❓ Question 15: can a player own several buildings at once (default: up to 5)? Can one player buy the whole street?

### 4.17 Pacing: why nobody gets everything in one day
The owner's rule: money must **take time**, and the best things must need time on top of money. We use six
separate brakes, so a player who has lots of cash still waits, and a player with lots of time still needs money.

1. **Energy** (4.6): 100 points, 15 per shift, 30 back per hour (and 100 in 20 minutes of sleep). About 6 shifts in a
   burst, then about 2 per hour. This caps wages per hour of play.
2. **Daily earning bands:** the first **1,200 UC** of wages and gig payouts in a real day pay at 100%, the next
   1,200 at 50%, anything above at 25% (a "tired" tag shows). The counter resets at 06:00 Dhaka time. Shown in the
   phone: "Today you earned 960 of 1,200 at full rate."
3. **Waiting timers on purchases:** car delivery (10 minutes to 24 hours by car), construction (3 to 45 hours),
   instalments paid daily, apartment minimum stay (3 days), driving licence (see below), parcel orders (5 to 30
   minutes), plot paperwork (1 hour). The timers run while you are offline.
4. **Level gates:** *city standing* (levels 1–6) comes from days played, shifts worked, rent paid on time and
   errands done, not from money. Level 2: buy a plot. Level 3: a second car. Level 4: second plot. Level 5:
   a building of 4+ floors. Level 6: a Super Mall. Job levels gate better jobs (4.5). **Driving licence:** a
   2-day course (two 10-minute classes by a teacher or an NPC, then a test) before buying or driving a car other than the starter scooter.
5. **Cooldowns and caps:** one plot purchase per 3 days; a price that rises 15% with each plot you own; at most 6 shifts
   per real hour; at most 3 cars; transfers limited to 2,000 UC a day until level 3.
6. **Rising prices:** land price rises with demand in the district (4.16.2).

**What a typical path looks like** (a player at about 3 hours a day; numbers follow from 4.13):

| Day | Typical goals |
|---|---|
| 1 | Create the character, choose a first job, work 5–6 shifts, buy two outfits, rent a studio, pass nothing yet. |
| 2–3 | Start the driving course, meet people, finish errands, reach city standing 2. |
| 4–7 | Buy a City Hatch in instalments, try a second job, first freelance gigs. |
| 2–3 weeks | Better job level, a 1-bed apartment, a Sedan, a first friend group. |
| 4–6 weeks | Buy a blank plot, start building (a small shop), hire your first employee. |
| 3+ months | A larger building or a second business; a tall block of apartments; a leader on the owner board. |

An owner can use the **catch-up rule**: a player who has been away gets full energy and their daily band reset
(no more than that), so coming back is easy.

### 4.18 Things to do (the "interesting" layer)
Systems above give structure. These give the city **reasons to move around and meet people**. Each is small and
data-driven; the build stage is in brackets.

1. **Player-made chains (the heart of the city, stage 10).**
   - **Food orders:** a player opens the phone **Food** app and orders from a restaurant. The order goes to a
     **cook** (if no player is on shift, an NPC cooks it, slower). The **rider** collects and delivers it to the
     orderer's current location. Pay is split: restaurant, rider, delivery fee. The orderer gets the food item
     (an energy boost).
   - **Taxi:** the **Taxi** app calls the nearest player driver (or an NPC cab after 90 seconds) to your
     position; the fare is metered by distance and paid to the driver.
   - **Parcels and errands:** the **Courier** app posts "bring this to that address"; riders and drivers take them.
   - **Repairs and paint:** mechanics repaint and fix cars; electricians and plumbers fix property problems
     (a random "broken light" at an apartment) for a call-out fee.
2. **Daily errands (stage 2):** each day the Job Centre offers 3 small errands (deliver a letter, buy a milk,
   clean a bench); reward 30–80 UC and city standing points. They teach the map.
3. **City events (stage 10):** one every real hour or two, announced on the phone and by the radio NPC:
   a **Friday market** in the Bazaar, a **cricket match** in the park, a **power cut** (traffic lights off), a
   **flood warning** in Riverside, a **parade**, a **marathon**, **new shop opening**. Players who attend get small
   rewards and the city's mood board changes.
4. **City news (stage 9):** an in-game newspaper tab: facts generated from real events (a record
   flat price, a robbery solved, a new building done), plus pieces written by players with the Journalist job.
5. **Skills (stage 4):** small levels by doing: *cooking, driving, fitness, charm (talking), repairs*. They give
   small perks (faster cooking, better handling, more energy, better freelance rating).
6. **Hobbies (stage 5–10):** the gym (+ energy cap), park chess against a friend, fishing at the Riverside, a
   cinema in the mall (watch a short film with friends), an arcade with a score board, street food.
7. **Races (stage 7):** a track at the Harbour Docks; players enter with a car and a fee; the winner takes the
   pot minus 10%. Hatches and supers race in separate classes. A weekly ranking.
8. **Achievements and titles (stage 3):** "First wage", "Zero to Hero" (own a building), "Good Samaritan" (return a
   lost bag), "Detective" (solve 5 cases), "Night Owl". A title can be shown on the name tag. A **leaderboard**
   for richest by net worth, best racer, top police, top employer.
9. **Photo mode (stage 4):** a camera with filters and a frame; photos save to the phone and can be shared in
   **City Moments**, a simple feed the player can like. (No upload of outside images.)
10. **Home life (stage 5):** invite friends for a **party** (music, a seating area), decorate with furniture slots, a
    rooftop garden for the whole building.
11. **Gifts and tips (stage 4):** tip a waiter or driver from the phone; send a gift (an outfit or a food item).
12. **Mysteries (stage 8):** some police cases come with **clues** (a lost wallet, a bike taken from a school):
    players read clues and walk around; solving gives a bounty and a title.
13. **Collectibles (stage 10):** 30 **postcard spots** around the nine districts (take a photo at each), unlocking a
    cosmetic outfit.
14. **Seasons (later):** a new theme every few weeks (Eid, Pohela Boishakh, monsoon) with limited-time outfits
    and event buildings. (Optional; needs the owner's calendar.)

### 4.19 The world clock, weather and sound
- **Game clock:** 1 real minute = 15 game minutes, so a game day is 96 real minutes. Opening hours: shops 08:00–22:00
  game time, offices 09:00–18:00, restaurants until 23:00, hospital and police 24 h. A job's workplace is only
  open in those hours; the Jobs app shows them. Shifts of closed workplaces cannot start.
- **Day and night:** the sun and sky already exist in the engine; add street lights and lit windows at night, and
  fewer NPCs outdoors after midnight. Night gives a small **crime bonus** (pickpocket success +10%) and
  a small **police bonus** (case bounty +10%).
- **Weather:** clear, cloudy, rain and fog, changing about every 40 real minutes. Rain slows cars slightly, adds
  puddles and sound, and raises taxi demand. Fog lowers view distance (also saves frame rate).
- **Sound:** street ambience by district, shop music, crowd murmur at the Bazaar, rain, car engine already exist
  or are small additions. All sounds respect the volume setting.

## 5. Data model (outline; the plan makes it exact)

`profiles` (id, display name, appearance, outfit, spawn, created, last seen) ·
`wallets` (user, cash, bank) · `ledger` (user, amount, kind, ref, at) ·
`jobs` (id, title, building, zones, slots, pay, shift minutes, requirement, levels) ·
`job_slots` (job, index, holder, since) · `applications` · `employment` (user, job, level, xp, since) · `shifts` (user, job, started, progress, last beat) ·
`gigs`, `gig_escrow`, `gig_ratings`, `reputation` ·
`shop_items`, `wardrobe` (user, item), `outfits` ·
`vehicles` (id, owner, model, plate, paint, location: `garage:<unit>` | `street:<x,z,yaw>`, locked, stolen) ·
`properties` (building, unit, type, rent, garage), `leases` (unit, tenant, deposit, paid to, arrears since), `storage_boxes` ·
`events` (public happenings for replay: theft, entry, exit, near; kept 30 minutes), `cameras` ·
`complaints`, `cases`, `case_notes`, `arrests`, `warrants`, `heat` ·
`conversations`, `messages`, `friends`, `blocks`, `reports` ·
`plots_state` (plot, kind: city/ready/blank, owner, price paid, built type, purpose, name, colour, tax paid to, build start/end, crew minutes) ·
`businesses` (plot, account balance, wage band, hours) · `vacancies` (business, job, slots, wage) · `property_listings` ·
`npc_citizens` (id, name, age, outfit, home unit, job slot, routine, lines) · `delivery_orders` (car, parcel, food) · `orders_food` · `taxi_calls` ·
`energy` (user, value, updated) · `earning_day` (user, date, earned) · `standing` (user, level, points) · `licences` · `skills` ·
`errands`, `city_events`, `achievements`, `titles`, `photos`, `moments`, `race_entries` ·
`config` (all tunable numbers).
RLS: a player reads only their own wallet, ledger, messages and complaints; jobs, vacancy counts, gigs, public
profile fields and the public part of vehicles are readable by everyone; police read cases by a role claim.

## 6. Server functions (outline)

`create_profile`, `set_appearance`, `deposit`, `withdraw`, `transfer`, `apply_job`, `quit_job`,
`start_shift`, `shift_beat`, `finish_shift`, `buy_item`, `set_outfit`, `buy_car`, `park_car`, `lock_car`,
`book_unit`, `end_lease`, `charge_rent` (scheduled), `post_gig`, `take_gig`, `deliver_gig`, `settle_gig`,
`start_pickpocket`, `finish_pickpocket`, `lockpick_car`, `file_complaint`, `claim_case`, `arrest`, `fine`,
`request_talk`, `answer_talk`, `send_message`, `report`, `buy_plot`, `buy_ready_building`, `start_construction`,
`work_site_shift`, `finish_construction`, `set_purpose`, `open_vacancy`, `hire`, `fire`, `pay_business_wages`, `withdraw_profit`, `list_property`,
`sell_to_city`, `charge_land_tax`, `set_rent`, `order_food`, `call_taxi`, `post_courier`, `claim_errand`, `use_energy`,
`buy_car_instalment`, `book_test_drive`, `enter_race`, plus admin functions. All use advisory locks on the
wallet; every money function writes a ledger row.

## 7. Interfaces to sketch more (the plan will mock these)

- The **phone** (4.3), a **job card** (title, building, `filled 7/10`, pay, requirement, Apply), the **fitting
  booth**, the **Home app**, the **police case desk**, the **freelance board**, the **Property app and the For-sale
  board**, the **Architect** (choose and place a building, cost and timer), a **construction site sign**, the
  **showroom car card**, the **energy and daily-band meter**, the **nearby chat log and emote/phrase wheels**. The builder offers a visual
  mockup of each before building it.

## 8. Moving from Udyogpur to City Life (it is live)

### 8.0 The rule
The startup idea is **removed completely**: no startup, tenant, booking, agreement, plot rent, building design by a
tenant, startup market, startup furniture, office layout or rooms-on-demand feature stays, in code, database,
tests, docs, scripts or screens. What stays is the **city itself** (map, roads, districts, plots, park, streets),
the **3D engine**, the **30 building shells**, the **cars**, and the plain engine features (sound, input, HUD
frame, PWA). The old **City Center, Bank and Admin Building are deleted and rebuilt from scratch**.
Git history keeps the old code, so nothing is lost for good. The deletion happens in **stage 1**, on a feature
branch, after the owner says go.

### 8.1 What is deleted (the builder confirms each item by searching the code for its uses)
- **Startup economy and data:** `occupancy`, `agreement`, `catalog` (startup market), startup `statement`, `buildingTypes`
  rent/quote logic (the type *data* stays for the Architect), `officePresets`, startup parts of `cityPlan`
  (tenants, booking status), `storesConfig` and the two demo brand stores with their product models and displays,
  `tenantBuilding`, furniture routing, the Phase 4 rooms code and branch `city-v2-phase4-rooms` (a tag keeps it).
- **Old civic buildings and their UI:** `cityCentre`, `civicHall`, `bankHall`, `adminHall`, `config/centre`,
  `config/civic`, the stations (register, furniture, tech, services, booking, agreements, choose-type,
  design-rooms, type-card, balance, statement, daily, lift), `centrePanel`, the Design Gallery, their textures,
  sounds, map labels and tests.
- **Tools and pages of the startup idea:** Office Studio (`public/office-studio.html`), Store Studio (`store-studio/`),
  `analytics.html` and the startup analytics, startup SQL (tables, functions, policies, realtime entries) and
  `supabase` seed data, the startup e2e checks.
- **Docs of the old idea:** the old specs and plans under `docs/superpowers/` (kept in git history), and the
  startup parts of `README`, `AGENTS.md`, `PROJECT_NOTES.md`, `CHECKLIST.md`, which are rewritten for City Life.
- **Language:** the Bangla strings, the language toggle (`L`), the Bangla font and tests for them. The game is English only.
- **Kept on purpose:** the map and plan data (districts, roads, plots, park), the building shells and their
  family modules (`typedBuilding`, `typedLayout`, families, doors, stairs, lifts), materials/textures, street, people
  art, cars and Car Studio, sound, input, controller, graphics, the PWA.

### 8.2 What is built new for the civic row
On the same civic-row sites north of Main Street, three new buildings are designed and built, with new floor
plans, interiors, signs and stations:
- **Job Centre and Town Hall** (replaces the City Center): reception, job boards that match the phone app, the
  driving-licence counter, the land registry (plots and deeds), the errands desk, the city notice board.
- **Bank** (replaces the old Bank): teller counters, ATMs, a vault door set piece, a loans-and-instalments counter
  later; the safe-zone rules in 4.4 and 4.11 apply to it.
- **Police HQ** (replaces the Admin Building): the station, case room, cells, evidence room, garage for patrol cars,
  and the police job counter. The Architect for builders is **not** a building: it is a screen in the phone's
  Property app (and the Job Centre's land-registry counter opens the same screen).

### 8.3 Branch, data and rollout
- **Branch and preview:** all work on a branch; Vercel preview URL for testing; `main` changes only when the owner says.
- **Data:** the live Supabase has startups, bookings, orders, ledger, building designs, office layouts.
  A one-time **migration** (a) exports them to a JSON backup file for the owner, (b) drops the startup
  tables, functions and policies, (c) creates the new ones. Existing visitors' UC is **not** carried over
  (❓ question 9: or convert to a one-time bonus).
- **Anonymous sign-in** stays only for Guest mode; real accounts are required for money and property.

### 8.4 What the existing plots and shells become
Plot **kinds** follow 4.16.1: *City* (not for sale), *Ready* (for sale), *Blank* (land for sale).

| Existing | Becomes | Kind |
|---|---|---|
| Civic row, three sites | New Job Centre/Town Hall, new Bank, new Police HQ (8.2) | City |
| Main Street places | Car showroom, cafés, salons, clothes shops | City |
| Super Mall (15 floors), a few more | Shopping mall: clothes, food court, cinema, security, cleaners | City (one), more can be built |
| Eco family (some) | Hospital, school, pharmacy, fire station | City |
| Glass Office family | Office towers (clerks, developers, journalists) | City and Ready |
| Brick family | Apartment buildings and small shops | City, Ready |
| Workshop family | Garages, mechanics, construction depot | City, Ready |
| Bazaar family | Market, supermarket, restaurants | Ready |
| All other standard plots (about 136) | Blank land with For-sale boards | Blank |

The city decides at the start which 70 plots are City buildings and which 40 are Ready; a script picks them by district
theme (Skyline Heights offices and finance, Innovation Park workshops and labs, Riverside restaurants and flats,
Scholars' Row school and hospital, Bazaar Quarter shops, Old Town tailors and housing, Green Meadows farms and
housing, Harbour Docks depots and garages). Blank plots are spread so every district has some.

## 9. Constraints and budgets (carried over)

- **English only** for all text (no Bangla, no language toggle). Play coin only.
- Draw-call budget: outside at most 1,773 with the biggest building in view (as today); an apartment/mall
  interior at most 450; avatars and cars use instancing/LOD.
- No z-fighting: no coplanar overlapping faces of different materials (a `findCoplanarOverlaps` test exists).
- All money rules in the database, mirrored in `LocalBackend`; `schemaSync` test keeps generated SQL fresh.
- No secrets in the repo; only the anon key in the page.
- E2E tests run on `?backend=local` or `?backend=offline` only.
- Hosting: Vercel Hobby is non-commercial; Supabase free tier limits (verify) are listed in 3.1.

## 10. Stages (each ships on its own, with a "done when")

| # | Stage | Done when |
|---|---|---|
| 1 | **Foundation:** delete the startup idea and the old civic buildings (8.1), English only, real login, profile and avatar basics, cash + bank, phone shell with Bank, world clock, migration, new **Bank** and new **Job Centre/Town Hall** | A new player logs in, sees the city, has 500 UC, deposits and withdraws at the new Bank; nothing of the startup idea is left in code, SQL, screens or docs; tests pass. |
| 2 | **Jobs and citizens:** catalogue (12 jobs), vacancies, apply, shifts with zone/heartbeat, energy and daily bands, uniforms, wages, XP, **100 NPC citizens** holding slots, daily errands | Two accounts compete for the last slot; one gets it; a shift pays once; energy and the daily band stop farming; NPCs hold their slots and walk their routine; many jobs remain vacant. |
| 3 | **Online presence and talking:** `PresenceTransport`, avatars of others, **nearby chat**, shout, private chat by accept, friends, block/report, emote and phrase wheels, achievements. 3b: **voice** | Two browsers see each other; nearby chat works within range; private chat opens only after accept; blocking works; (3b) a voice call between two. |
| 4 | **Shopping, booth, wardrobe, skills, photo mode, tips** | Buy a top in the booth, wear it, another player sees it; a photo saves. |
| 5 | **Housing and home life:** apartments, booking, rent, landlord-ready rent flow, home, wardrobe at home, garage space, parties | Book a unit, rent charges daily, arrears end the lease and store belongings. |
| 6 | **Land and property:** plot kinds, For-sale boards, buy land, the Architect, construction with timers and site crews, purpose, ownership, land tax, selling, owners' businesses and vacancies, apartment rent to owners | Buy a blank plot, build a small shop, hire a player, the player is paid from the business account; a lapse in tax repossesses a plot; tests for races and timers. |
| 7 | **Cars owned, showroom, test drive, instalments, licence, garage, races** | Buy a car, wait for delivery, park it in the home garage, drive it, others see it; a race pays once. |
| 8 | **Police, crime, complaints, mysteries**, and the new **Police HQ** building | A theft is reported, a police player sees the case and arrests with evidence; limits and appeals work. |
| 9 | **Freelance market and city news:** escrow, reputation, slow discovery | A gig is posted, taken, delivered, paid once; a refusal and a timeout both behave. |
| 10 | **Chains and events:** food, taxi and courier orders, city events, hobbies, collectibles, seasons, more jobs, admin dashboard, polish | The owner can tune numbers and resolve reports without code; a food order goes cook → rider → customer. |

## 11. Testing

- **Unit (pure rules):** job slot assignment and races, shift progress validation, wage and XP maths,
  rent and arrears, crime limits and cooldowns, escrow, evidence check for arrest, packers for units.
- **Backend parity:** the same scenarios run against `LocalBackend`; the SQL is reviewed against it (no
  Postgres runs in CI today: the plan adds a local Postgres test run if the owner approves).
- **E2E (`?backend=local`):** a visitor logs in (test login), applies, works a shift, deposits, buys,
  rents a unit; a second page as police.
- **Load:** a bot that joins 20 players and checks message rate and frame rate.
- **Manual on devices:** an old phone, a mid phone, a laptop.

## 12. Risks

| Risk | Impact | Answer |
|---|---|---|
| Realtime limits on the free tier | Few players can move at once | `PresenceTransport`; test early; move to a game server when needed. |
| Too few players online: no police, empty gigs, shops without staff | Dead feel | NPC fillers, seeded gigs, NPC officer, and a **solo-friendly** loop (jobs, clothes, cars work alone). |
| Griefing and harassment | Players leave | Consent chat, block, safe zones, caps, moderation, bans. |
| Economy breaks | Boring or unfair | Config tables, admin metrics, reversible ledger. |
| Position cheating | Free wages | Zones + heartbeat + hourly caps; a server later. |
| Scope: this is several games in one | Never finishes | Strict stages; stage 1–3 give a playable online city. |
| Migration breaks the live site | Visitors lose access | Branch, preview, backup export, switch on the owner's word. |
| Legal/age/safety (user chat, minors) | Harm and liability | 13+ notice, filters, reports, privacy page; owner to confirm policy. |
| Land rush: early players buy all good plots | Late players locked out | Standing and 3-day purchase gates, rising prices, plot cap 5, repossession of unpaid tax, a re-sale market, and new districts/plots can be released. |
| Owner businesses become money machines or sinks | Broken economy | Customer model tuned to 20–30% monthly return; wage bands; admin metrics; config table. |
| 100 NPCs and many avatars slow the frame rate | Slow on phones | Only NPCs near the player are animated; LOD; instancing; test on a low phone. |
| Voice: network blocks peer connections | Calls fail | Show a clear fallback to text; TURN service only if the owner approves the cost. |
| Time gates annoy impatient players | Churn | Show timers clearly; offer useful waiting activities; tune numbers from play data. |

## 13. Questions for the owner (each has my default)

1. **Login:** Google + email link (my default), or something else?
2. **Cash on leaving:** cash bag for 10 minutes (default), pure delete, or keep?
3. **Crime limits:** are the limits in 4.11.2 right (10–25%, cap 400, once per hour per victim, safe zones, 15-minute shield)? More lenient or harsher?
4. **Voice chat:** text only first (default), or voice early?
5. **Online scale:** start on Supabase Realtime (about 20 moving players) (default), or build the game server now?
6. **Offline world:** rent and jobs continue while offline as in 4.5/4.10 (default), or everything pauses?
7. **Shift length:** 10 real minutes (default) or shorter (5) or longer (15)? This changes the whole economy.
8. **Jobs and buildings:** which jobs first (default 12), which are missing, and the building mapping in section 8?
9. **Old visitors' UC:** reset to the new start (default) or convert to a one-time bonus?
10. **First vehicle:** a free starter scooter (default) or a free hatch, or nothing?
11. **Limits:** one character, one unit per player (default), or more?
12. **Fuel and car damage:** none at first (default)?
13. **Adult content / language policy** and **age notice** (13+, default).
14. **Names:** keep the name "Udyogpur"/"Virtual City", or rename the game?
15. **Ownership limits:** up to 5 plots per player (default); city standing needed (level 2 for the first plot)?
16. **Voice cost:** if some networks need a paid relay, do you accept it (default: no, text fallback)?
17. **Plot prices and the share of plots:** 70 city / 40 ready / 136 blank at the start (default); land 12,000–40,000?
18. **Pacing numbers:** 15 energy per shift, 1,200 UC full-rate band a day, one plot per 3 days (default). Too slow or too fast?
19. **NPC citizens:** 100 as asked (default), holding the slots in 4.5.2?
20. **Landlord and business income:** the rent and customer income that go to owners (defaults in 4.16): too generous?
21. **Open nearby chat for everyone by default** (default yes, with filter), or friends-only by default?

## 14. Calls I made (for the owner to check)

- Real login replaces anonymous sign-in; Guest mode may stay.
- Crime is theft only; no weapons.
- Police need evidence to arrest; there is an appeals path and owner oversight.
- Pocket cash is capped at 5,000 UC; jail is 3 minutes.
- Chat default for strangers: bubbles off; private chat needs accept.
- Rent is per real day, with a 3-day grace period; deposit equals two days.
- Items cannot be traded between players in the first release.
- Shifts are capped at 6 per hour per player.
- Cars cost UC (no longer free); one starter scooter is free.
- Office Studio, Store Studio and office layouts are **deleted** with the startup idea; the old civic buildings are deleted and rebuilt.
- The game is English only.
- Players can own land and buildings (up to 5), but not trade items; owners cannot enter tenants' homes.
- NPC citizens hold **real** slots, so about 60% of jobs are vacant on day one; players cannot rob NPCs.
- Nearby chat is **on by default** for everyone, so people can talk easily; private chat and voice still need accept.
- Wages are limited by energy and a daily band, not by a hard daily cap, so play is never blocked outright.
- The showroom sells cars in instalments; cars need a driving licence.
- A game day is 96 real minutes; rent and land tax run on real days and weeks.

## 15. Left to the builder

Exact table columns and function bodies; the visual style of the phone and avatar; the exact colour
tables and clothes meshes; names of NPCs; route design for drivers; the number and placement of cameras, ATMs
and safe zones; the look of the booth; the admin dashboard layout.
