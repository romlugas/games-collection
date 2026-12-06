# ADR-20 (accepted): Several models and editions of one console platform

- **Status:** **Accepted** by the board on Dec 6, 2026 ([ROM-169](/ROM/issues/ROM-169)), with every recommended default of the open questions below: 0.11.0 alone; grid grouped by platform for the Platform sort, flat otherwise; no per-game "Played on" unit (platform link kept); catalogue covers every ADR-12 console platform, models only; "Match models" review offered once, nothing changes before Apply. `ARCHITECTURE.md` (ADR-20) points to this note, which is the reference spec for the implementation tickets.
- **Board request (ROM-169):** "I own several models of the same console: several PS3 models, several Game Boy Color editions, several Game Boy Advance SP editions, etc. Propose a coherent way to integrate this in the app."
- **Target release:** 0.11.0, alone (board decision). Shipping still needs QA "OK to release" and a separate board yes.
- **Mockups:** ROM-170 (Designer), `design/console-models.html` on `feature/ROM-170-console-models-mockups`, 37 PNGs (phone / desktop, light / dark) on ROM-169.

## What exists today (checked in the code, `develop` at `75a749c`)

- `consoles` (migration 3, ADR-16): **one row per physical unit**. `platform` (ADR-12 label, plain string), `edition` (free text, 1–60 chars, nullable), `status` `owned | wishlist`, condition, purchase date and price, estimated value, serial number, notes, accessories. Migration 4 (ADR-19) added `image_url` / `image_source` (one IGDB logo per unit).
- Several rows with the same platform are already allowed. The list is ordered by platform, then edition, then id. A card title is `platform + edition` (`consoleName()`).
- Games are linked to consoles **by platform string only** (ADR-16). `gameCount` is the number of Collection games with that platform, so two PS3 units both show "41 games".
- The edition field suggests "Slim, Pro, Digital edition, OLED, Lite, Collector". Nothing distinguishes a hardware model (PS3 Slim, GBA SP AGS-101) from a colour or limited edition (GBC "Atomic Purple", "Pokémon edition").

So the board can already enter three PS3s. What is missing is: a structured model, a way to tell model and colour apart, a readable display when one platform has several units, a quick "add another one", and logos that match the model.

## Decision summary

1. **Keep one row per physical unit.** Add one nullable column `model`: a stable key into a **model catalogue shipped with the app** (a code file, not a table). Keep `edition` as free text, renamed in the UI "Edition / colour".
2. **Catalogue in `backend/src/consoleModels.ts`**, served read-only by `GET /api/console-models`. Maintained by pull request like the ADR-12 platform list; keys are never removed or renamed.
3. **Display:** still one card per unit. With the default sort (Platform), the grid is **grouped by platform** with a header "PS3 · 3 consoles · 41 games". Other sorts stay flat. Counts stay "number of units".
4. **Games keep the platform link** (ADR-16). No per-game unit in this release (open question 3).
5. **Images stay per unit.** The model gives the IGDB **platform version** to prefer in the logo picker and in the batch; the generated tile shows the model name when there is no logo.
6. **Migration 5** only adds the column. Existing editions are never rewritten; a one-time **"Match models" review** lets the board accept suggested models.
7. **"Add another"** on a console sheet opens the Add dialog prefilled from that unit, except serial number, purchase date, price and notes.

## 1. Model vs unit

| Option | What it is | Verdict |
|---|---|---|
| **A. Unit rows + `model` key into a code catalogue** | `consoles` stays one row per unit; `model` = `"ps3-slim"`; the catalogue lives in the repo | **Recommended** |
| B. Unit rows + `console_models` table with a foreign key | Models are rows the board can create, edit and delete | Rejected |
| C. Model rows with a quantity | One row "PS3 Slim × 2" | Rejected |
| D. Free text only (today) + better suggestions | No schema change | Rejected |

Why A for a personal collection:
- What the board owns, buys, sells and rates the condition of is a **unit**. Serial number, price, condition and accessories are per unit, so the unit stays the row (as ADR-16 already decided).
- A model list is reference data that is the same for every user. Shipping it with the app means no screen to manage it, no foreign key to keep in sync, and no data to back up. It is the same approach as the ADR-12 platform list and `igdbPlatforms.ts`, which already work well.
- B adds a catalogue CRUD screen, delete rules ("model in use") and a join on every list, for a list that changes a few times a year. If the board wants a model that is missing, "Other" + free text covers it the same day and a one-line PR adds it to the catalogue.
- C loses per-unit serial, condition and price, which the board uses today.
- D leaves "Slim" vs "slim" vs "CECH-2004" impossible to group, sort in release order, or map to IGDB logos.

## 2. Model catalogue and the edition field

**Shape** (`backend/src/consoleModels.ts`, typed, tested):

```ts
{ key: 'ps3-slim', platform: 'PS3', label: 'Slim', codes: 'CECH-2000 / 2100 / 2500 / 3000',
  year: 2009, aliases: ['slim'], igdbVersion: 'PlayStation 3 Slim' /* optional */ }
```

- `platform` is an ADR-12 label (Home + Handheld groups). Order in the file = release order, which is the order inside a platform group.
- `aliases` (lower case) are used only by the "Match models" review (section 6), never to rewrite data.
- `igdbVersion` (optional) is the IGDB platform-version name whose logo to prefer (section 5). Backend checks the names against IGDB once when filling the list; a missing or wrong name only means the platform logo is offered first.
- Every platform gets an implicit **"Other / not listed"** choice (`model = null`), so the board is never blocked.

**First content** (Backend fills the rest of the ADR-12 consoles from public hardware references; the board can correct by comment, it is plain data):

| Platform | Models (release order) |
|---|---|
| PS3 | Original "Fat" (CECHA–CECHQ) · Slim (CECH-2000–3000) · Super Slim (CECH-4000–4300) |
| Game Boy Color | Game Boy Color (CGB-001) — one hardware model; colours and special editions go in "Edition / colour" |
| Game Boy Advance | Game Boy Advance (AGB-001) · GBA SP (AGS-001, front-lit) · GBA SP (AGS-101, backlit) · Game Boy Micro (OXY-001) |
| PS2 | Original "Fat" (SCPH-3x000–50000) · Slim (SCPH-70000–90000) |
| PSP | 1000 · 2000 · 3000 · Go · Street (E1000) |
| Switch | Original · Original (2019 battery) · Lite · OLED |
| Nintendo DS / 3DS | DS · DS Lite · DSi · DSi XL / 3DS · 3DS XL · 2DS · New 3DS · New 3DS XL · New 2DS XL |
| PS4 / PS5 | PS4 · Slim · Pro / Standard · Digital · Slim · Slim Digital · Pro |

Is the GBA SP a model of "Game Boy Advance" or its own platform? **A model.** It plays the same games, so with the ADR-16 link (exact platform match) a separate "GBA SP" platform would show 0 games. This is the main reason the model must not be folded into `platform`.

**Edition / colour** stays free text (1–60 chars, unchanged). The catalogue may carry optional `editions` suggestions per model (e.g. GBC: Berry, Grape, Kiwi, Dandelion, Teal, Atomic Purple, Pokémon edition; GBA SP: Platinum, Cobalt, Flame, NES Classic, Tribal), shown as a `<datalist>`, still free text.

**Name shown:** `platform · model label · edition`, e.g. "PS3 Slim · 120 GB", "Game Boy Color · Atomic Purple", "Game Boy Advance SP (AGS-101) · NES Classic". `consoleName()` changes in one place.

**Where the list lives — rejected options:** IGDB `platform_versions` as the source (needs IGDB credentials, which are optional in ADR-19; coverage of handheld revisions and codes is uneven; the list would change under the board's data). A JSON seed file loaded into a table (same as B, with a sync problem on every upgrade). Keeping the list in the frontend only (the backend could not validate `model`, and the review needs the aliases server-side).

**Validation:** `model` is `null` or a catalogue key whose `platform` equals the console's `platform`; otherwise `400`. Changing the platform of a console in the Edit dialog clears the model picker. A stored key always stays valid because keys are never removed (a retired entry gets `hidden: true`: not offered for new units, still shown).

## 3. Collection display

| Option | Verdict |
|---|---|
| **One card per unit, grouped under a platform header when sorted by Platform** | **Recommended** |
| One card per platform with "×3" and an expandable list of models | Rejected: hides condition, value and logo of each unit; two clicks to reach a unit; breaks the card / sheet / + pattern used everywhere else |
| Flat grid as today, only better names | Rejected: three PS3 cards look like duplicates, nothing says "41 games" is shared |

Details:
- **Group header** (Platform sort only, the default): "PS3 · 3 consoles · 41 games". "41 games" is a link to the Collection filtered on the platform (existing filter). Inside a group, units are ordered by catalogue order, then edition, then id. A platform with one unit still gets its header, so the grid has one rhythm. Other sorts (Recently added, Most games, Value, Purchase date) stay a flat grid, as today.
- **Card:** title = platform, subtitle = model label · edition (truncated), the existing condition / value line. Cards no longer each claim "41 games" inside a group: the count moves to the header (it stays on cards in flat sorts).
- **Filters:** the existing platform and status filters are enough. No model filter in this release (a group already shows them together).
- **Counts:** the sidebar "Consoles" count and the phone tab stay the number of **owned units**. Statistics: "Consoles owned" stays units; add "platforms" next to it ("7 consoles · 4 platforms"). "Games per console" becomes "Games per platform" (one bar per platform, not one per unit, so the 41 games are not counted three times). "Value per console" stays per unit, labelled with the full name.
- **Wishlist › Consoles:** same cards and names; a wished model ("GBA SP AGS-101") works the same way. "I got it" is unchanged.
- **+ button:** unchanged (Add console). "Add another" (section 7) is on the sheet.

## 4. Link between games and consoles

| Option | Verdict |
|---|---|
| **Keep the platform link (ADR-16) only** | **Recommended for this release** |
| Optional "Played on" unit per game (`games.console_id` nullable FK, `ON DELETE SET NULL`) | Deferred; open question 3 |

Why: the board's request is about owning several units, not about which unit a game is played on. A PS3 game runs on every PS3 model, so the platform link stays correct. A per-game unit adds a field to the game form and sheet, a migration on `games` (another table rebuild if we want the FK), delete rules and statistics rules, for information the board has not asked for. All existing games keep working untouched either way. The game sheet's "Plays on your console" block already lists every owned unit of the platform; it will show the full name with the model ("PS3 Slim · 120 GB", "PS3 Super Slim").

If the board wants it later, the clean design is a nullable `games.console_id` with `ON DELETE SET NULL`, set only from a picker restricted to owned units of the same platform, shown as "Played on: PS3 Slim" on the game sheet. Estimated cost: Backend M, Frontend M, QA S.

## 5. Images

- **Still one image per unit** (`consoles.image_url`, ADR-19). The board's own choice on a unit always wins and is never replaced by anything automatic.
- **Logo picker ("Choose logo (IGDB)"):** when the unit has a model with an `igdbVersion`, that version's logo is listed first and marked "Matches your model" (the logo endpoint returns a `matchesModel: boolean` per logo, computed server-side from the catalogue `igdbVersion`, so the frontend does no name matching); the platform logo and the other versions follow, as today.
- **Batch fill (consoles without a logo):** **confident** when the model's `igdbVersion` has a logo, or (no model) when the platform has its own logo, as today. A model without a version logo falls back to the platform logo, marked uncertain. Nothing else changes in the ADR-19 batch (preview, tick, apply with `onlyIfEmpty`).
- **No logo:** the generated tile stays, with the model label under the platform (today it shows the edition).
- **Add another:** the new unit gets its **own copy** of the source unit's logo file (server-side copy, new file name), so deleting one unit never removes the other's logo (ADR-19 delete rule unchanged).
- No hardware photos and no upload (ADR-19 board decision stands).

## 6. Data migration and the "Match models" review

- **Migration 5:** `ALTER TABLE consoles ADD COLUMN model TEXT;` Nothing else: no CHECK (the catalogue is checked by the API, so adding a model never needs a migration), no row change, no file change. Forward-only, in the migration transaction like 3 and 4.
- **Existing editions are kept exactly as typed.** No automatic matching at startup.
- **One-time review** (Consoles page banner "4 consoles could get a model · Review", dismissible, shown while there are unreviewed suggestions):
  - `GET /api/consoles/model-suggestions` → `[{ consoleId, current: { platform, edition }, model: key | null, candidates: key[], editionAfter: string | null, reason: 'alias' | 'only-model' | 'ambiguous' }]`, for consoles with no model. Matching rules (word match, case-insensitive):
    - **Longest alias wins**: "Super Slim" is tried before "Slim", so "Super Slim 500GB" is never matched as Slim.
    - **One model matched** → `reason: 'alias'`, `model` set, ticked by default. `editionAfter` is the edition with the matched alias removed, then trimmed of leftover separators (spaces, `·`, `-`, `,`, `/`, quotes): `"Slim 120GB"` → model Slim, edition `"120GB"`; `"Slim"` → model Slim, edition empty.
    - **Platform with a single visible model** (e.g. Game Boy Color) → `reason: 'only-model'`, that model, `editionAfter` = edition unchanged, ticked by default.
    - **Several models possible** (e.g. "SP Platinum" matches both GBA SP AGS-001 and AGS-101) → `reason: 'ambiguous'`, `model: null`, `candidates` listed, **not ticked**; the row shows "Check: pick a model" and becomes tickable once the board picks one.
    - No alias at all on a multi-model platform → no row.
  - The review screen follows the photo-import / IGDB-batch pattern: one row per console, before → after, confident rows ticked, a per-row "Keep my text as is" switch (sets the model, leaves the edition untouched), nothing written before Apply.
  - Apply = ordinary `PATCH /api/consoles/:id { model, edition }` per ticked row. Untouched consoles stay with `model = null` and their free text, which is valid forever.
- **Older image on a migrated database:** still runs (unknown migrations are skipped); it ignores `model` and its PATCH never touches that column. Units then show their edition only.
- **NAS backup note (README, DevOps):** as for every release with a migration: stop the stack, copy the whole `data/` folder (it contains `games.db`, covers, logos, and the saved keys — protect it like `.env`), then pull the new image. Rollback = restore that copy.

## 7. Adding a second unit quickly

- **"Add another"** button on the console sheet (and in the card's ⋯ menu on desktop): opens the existing Add console dialog **prefilled** from that unit: platform, model, edition / colour, status, condition, accessories. **Left empty:** serial number, purchase date, purchase price, notes. Estimated value is prefilled (same model, same value is the usual case). Title "Add another PS3", focus on the edition field.
- Saving calls `POST /api/consoles` with the fields plus optional `copyImageFrom: <consoleId>`: the backend copies that unit's logo file (section 5). Nothing is created before Save, so Cancel leaves no trace.
- The normal Add console dialog gets the **model picker**: platform first (unchanged), then a "Model" select with the catalogue entries in release order (label + codes in smaller text) and "Other / not listed", then "Edition / colour" with suggestions. The "N PS3 games will show on this console" note stays.

## API changes (summary)

- `Console` gains `model: string | null` (and `modelLabel: string | null`, resolved from the catalogue, so the frontend can show names without loading the catalogue first). `POST` / `PATCH` accept `model` (validated as above); `POST` also accepts `copyImageFrom?: integer`.
- `GET /api/console-models` → `{ platforms: [{ platform, models: [{ key, label, codes, year, hidden, editions?, igdbVersion? }] }] }`. Static, `Cache-Control: max-age=3600`.
- `GET /api/consoles/model-suggestions` (section 6).
- `GET /api/consoles/:id/igdb-suggestion` and `GET /api/igdb/platform-logos` take the model into account (section 5). No new IGDB call.
- All behind the login; JSON schemas with `additionalProperties: false`; same rate limits as the other console routes.

## Deployment

Same single image, same volume, no new service, no new env variable. Migration 5 runs at startup and only adds a column. Works with and without RAWG and IGDB.

## Implementation tickets

Order: Backend and Designer final assets in parallel → Frontend → DevOps README → QA checks → release → QA regression → board yes. One owner per folder (ARCHITECTURE.md work plan).

| # | Owner | Ticket | Size |
|---|---|---|---|
| 1 | Backend | Migration 5 (`model`), catalogue `consoleModels.ts` with tests (keys unique, platforms in the ADR-12 list, aliases unambiguous per platform), `GET /api/console-models`, `model` / `modelLabel` on `Console`, validation, `copyImageFrom`, `model-suggestions`, model-aware IGDB logo ordering and batch confidence. Unit tests for migration on a 0.10.0 database, validation, suggestions (`"Slim 120GB"`, `"slim"`, `"Super Slim 500GB"` → Super Slim not Slim, GBC `"Atomic Purple"` → only-model, `"SP Platinum"` → ambiguous with 2 candidates, no alias on PS3 → none), `matchesModel` on logos | M |
| 2 | Frontend | Model picker and "Edition / colour" in the Add/Edit dialog, `consoleName()`, grouped grid with headers (Platform sort), card subtitle, sheet "Add another" with prefill, "Match models" banner and review screen (ambiguous rows with a candidate picker, untick by default), logo picker "Matches your model", statistics "platforms" and "Games per platform", game sheet unit names. Phone and desktop, light and dark, existing motion rules | L |
| 3 | DevOps | README: consoles section (models, "Add another", Match models), upgrade note with the `data/` backup before migration 5. No compose change | S |
| 4 | QA | `qa/` checks (fake IGDB from ROM-161 reused): `qa/console-models.*` — migration 5 on a copy of a 0.10.0 database keeps every row and edition byte for byte; catalogue endpoint; create with a wrong-platform model → 400; suggestions + apply + "keep my text"; "Add another" leaves serial / price / date empty and copies the logo to a distinct file, delete one → the other keeps its logo; grouped grid headers and counts (3 PS3 units → "41 games" once, statistics games per platform not tripled); older image on migrated DB still starts. Then the release regression pass | M |

## Open questions for the board (answered: all defaults accepted on Dec 6, 2026)

1. **Release:** ship this as 0.11.0, alone? *Default: yes, 0.11.0, nothing else in it.*
2. **Grouping:** group the grid by platform when sorted by Platform (default sort), flat for the other sorts? *Default: yes.* Alternative: always flat, model in the subtitle only.
3. **Game ↔ unit link:** add an optional "Played on" unit per game now? *Default: no, keep the platform link; revisit later (cost noted in section 4).*
4. **Catalogue scope:** models for every ADR-12 console platform in the first version, or only the families you own (PS3, Game Boy Color, Game Boy Advance) plus the ones already in your collection? *Default: every console platform of the ADR-12 list, models only (no colour lists except GBC and GBA SP).*
5. **"Match models" review:** offer it once after the upgrade, or never touch existing consoles (you edit them by hand)? *Default: offer it; nothing changes until you press Apply.*
