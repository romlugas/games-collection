# ROM-162 scripts (release 0.10.0)

Fake upstreams, fake values and throw-away data only.

| Script | What it does | How to run |
|---|---|---|
| `upgrade.mjs` | Creates 0.9.0 data, starts 0.10.0 on a copy, compares rows, ids, covers and schema, restarts | Build the images `rom163:0.9.0` and `rom163:0.10.0` from the two commits, then `node docs/qa/rom-162-scripts/upgrade.mjs` |
| `security.mjs` | IGDB credentials on the real image: login, refused pairs, file serving, logs, env fallback | Build `rom163:0.10.0`, then `node docs/qa/rom-162-scripts/security.mjs` |
| `p2.mjs` | Browser additions to the `igdb` suite (keyboard, logo placements, themes, batch stop, API down, no IGDB action without credentials) | Copy to `qa/checks/p2.mjs` in a scratch copy of `qa/`, set `ALL = ['p2']` in `run.mjs`, run as `scripts/qa.sh` does |
| `measure.mjs` | Search button sizes and the relink sheet footer (ROM-166, ROM-167) | As `p2.mjs` (copy it to `qa/checks/p2.mjs`) |

For the commit, only the path of `qa/fake-upstreams.mjs` was changed in `upgrade.mjs` and `security.mjs`; those two
copies were syntax-checked, not rerun.
