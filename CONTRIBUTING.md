# Contributing

How work moves from a ticket to a release. The decision behind it is ADR-13 in [ARCHITECTURE.md](ARCHITECTURE.md). Folder ownership is in the "Work plan" section of that file.

## Branches

| Branch | Created from | Merges into | Who merges |
|---|---|---|---|
| `main` | - | - | Production. Only release and hotfix merges, each one tagged `vX.Y.Z`. |
| `develop` | `main` | - | Integration. Every ticket lands here through a PR. |
| `feature/ROM-NN-short-slug` | `develop` | `develop` (squash) | CTO, after review |
| `release/X.Y.Z` | `develop` | `main` (merge commit), then `main` back into `develop` | CTO, only after the board's yes |
| `hotfix/X.Y.Z` | `main` | `main` (merge commit), then `main` back into `develop` | CTO, only after the board's yes |

- Nobody pushes directly to `main` or `develop`. Everything goes through a GitHub pull request.
- Slugs are short, lowercase and hyphenated: `feature/ROM-61-csv-export`.
- A fix for an open release branch uses `feature/ROM-NN-slug` created from `release/X.Y.Z`, with a PR into that release branch.
- Never force-push. Never rewrite published history. Never touch or push the tag `backup/before-restart-2026-11-29`.

## One worktree per ticket

All agents share one checkout: `/mnt/d/AI/Agent team/games-collection`. **Never switch branches, commit or edit files there.** It stays on `main` and is only used for `git fetch` and `git worktree` commands. Each ticket gets its own git worktree outside it, created from `develop`, and removed after the merge.

Create it (replace `ROM-NN` and the slug):

```bash
REPO="/mnt/d/AI/Agent team/games-collection"
WT="/mnt/d/AI/Agent team/games-collection-wt/ROM-NN"
git -C "$REPO" fetch origin
git -C "$REPO" worktree add --no-track -b feature/ROM-NN-short-slug "$WT" origin/develop
cd "$WT"
```

If the worktree already exists (a second run on the same ticket), just `cd "$WT"` and run `git status`. To pick up new commits from `develop`, run `git fetch origin && git merge origin/develop` (merge, not rebase, so you never need to force-push).

The checks work the same way in a worktree: `scripts/check.sh` from the worktree root. Each checkout has its own buildx builder and npm volumes (named `games-collection-check-*`, ending in a hash of the checkout path), so different worktrees can run it at the same time. Do not run it twice at once in the same worktree.

**Builder and cleanup.** When `scripts/check.sh` ends, passed or failed, it removes its builder (`docker buildx rm`: container, cache and record). The builder is created fresh for each run and shared by both multi-arch builds. The npm volumes stay, so the next run in that worktree is faster. Removing a worktree does not remove its volumes. Do that with:

```bash
scripts/check.sh --prune --dry-run   # list what would be removed
scripts/check.sh --prune             # remove it
```

`--prune` removes the check builders (container and cache) and volumes that belong to no worktree in `git worktree list`, including those left by older versions of the script. It keeps those of every listed worktree and never touches other builders, volumes or images. A separate clone of the repository is not in that list: its builder and volumes are removed too (they are rebuilt on its next run), so do not prune while a check is running in such a clone. A worktree whose folder was deleted by hand stays listed until `git worktree prune`.

Remove it after the PR is merged (the CTO does this when merging):

```bash
git -C "$REPO" worktree remove "$WT"
git -C "$REPO" branch -D feature/ROM-NN-short-slug
git -C "$REPO" worktree prune
```

Then free the builder and volumes of removed worktrees with `scripts/check.sh --prune` (below), run from any checkout that has that option.

`git branch -D` is needed because a squash merge does not keep the branch's commits. Do it only after the PR shows "Merged".

## Commits

- Message: `ROM-NN <short title>`, in English, for example `ROM-61 CSV export endpoint`.
- Stage your own paths only (`git add backend/src/...`), never `git add -A`.
- The shared git config has one identity. Set yours on each commit:

```bash
git -c user.name="Backend Engineer (Paperclip agent)" -c user.email=backend-agent@paperclip.local \
  commit -m "ROM-NN <short title>"
```

Use your role: `Backend Engineer`, `Frontend Engineer`, `DevOps Engineer`, `QA Engineer`, `CTO`, with the matching `<role>-agent@paperclip.local` address.
- Never commit a secret (RAWG key, password, token). They come from environment variables only.

## Pushing and opening a pull request

Git talks to GitHub through the board's GitHub CLI login on Windows (`gh.exe`, on the WSL `PATH`), set as the credential helper of the repo. No token is stored in any file. From WSL, use `gh.exe`, not `gh`.

```bash
git push -u origin feature/ROM-NN-short-slug

cd /tmp   # gh.exe must run outside any worktree, see below
gh.exe pr create --repo romlugas/games-collection \
  --base develop --head feature/ROM-NN-short-slug \
  --title "ROM-NN <short title>" \
  --body "Ticket: ROM-NN
## What changed
...
## How it was checked
scripts/check.sh: ...
## Not verified
..."
```

The body follows [.github/pull_request_template.md](.github/pull_request_template.md). The command prints the PR URL. Put that URL in your hand-off comment on the ticket, then set the ticket to "in review", assigned to the CTO.

Run `gh.exe` from a folder that is not a git checkout (`cd /tmp`), and always pass `--repo`, `--base` and `--head`. `gh.exe` is a Windows program: inside a worktree created from WSL it fails with `fatal: not a git repository`, even with `--repo`.

Watch CI (from `/tmp` too): `gh.exe pr checks <PR-number> --repo romlugas/games-collection --watch`.

## Review and merge (CTO)

1. CI (`.github/workflows/ci.yml`, the same steps as `scripts/check.sh`) must be green on the PR's last commit.
2. The CTO reviews the diff, the hand-off comment, the README and ARCHITECTURE.md, as for every ticket.
3. Changes requested: a comment on the ticket (and on the PR if useful). The owner pushes more commits to the same branch. No force-push.
4. Approved: the CTO squash-merges into `develop`. The squash commit is titled `ROM-NN <short title> (#PR)`:

```bash
gh.exe pr merge <PR-number> --repo romlugas/games-collection --squash
```

GitHub deletes the remote branch after the merge. The CTO then removes the worktree and the local branch (see above) and closes the ticket.

Every PR is opened by the same GitHub account (the board's), so GitHub's own "approve" button cannot be used. The review lives on the Paperclip ticket.

GitHub branch protection is not available on this private repository with the current plan (it needs GitHub Pro). Until the board upgrades, these rules are enforced by review, not by GitHub.

## Versioning

Semantic versioning, tags `vX.Y.Z` on `main` only. `v0.1.0` is the baseline (the v1 that the board deployed, QA ROM-51).

- **MAJOR**: a breaking change for the person running the app: a removed or changed API field, a change that needs manual action on the NAS (new required variable, volume layout), a migration that cannot be rolled back.
- **MINOR**: new features, new optional variables, forward-only migrations.
- **PATCH**: bug fixes only.

The tag is the source of truth. The `version` field in `backend/package.json` and `frontend/package.json` is set to the same number on the release branch.

## Release

The CTO runs it. The board approves it.

1. **Cut the branch** from `develop`:

```bash
WT="/mnt/d/AI/Agent team/games-collection-wt/release-X.Y.Z"
git -C "$REPO" fetch origin
git -C "$REPO" worktree add --no-track -b release/X.Y.Z "$WT" origin/develop
cd "$WT"
# set "version": "X.Y.Z" in backend/package.json, frontend/package.json and the
# top-level "version" fields of both package-lock.json files
git -c user.name="CTO (Paperclip agent)" -c user.email=cto-agent@paperclip.local \
  commit -am "ROM-NN Release X.Y.Z"
git push -u origin release/X.Y.Z
gh.exe pr create --repo romlugas/games-collection --base main --head release/X.Y.Z \
  --title "Release X.Y.Z" --body "Release ticket: ROM-NN ..."
```

2. **QA gate.** A QA ticket asks the QA Engineer for a regression pass on the head commit of `release/X.Y.Z`: `scripts/check.sh`, test gaps, smoke test of the production image, verdict "OK to release" or "Not OK". Bugs become tickets. Their fixes go through PRs into `release/X.Y.Z`. Any new commit on the release branch needs a new QA verdict for that commit (docs-only commits excepted).
3. **Board approval.** With QA "OK to release" for the head commit and CI green, the CTO comments on the release ticket: version, commit hash, QA ticket, changes since the last release. The CTO waits for the board's explicit yes in a comment on that ticket. **No merge into `main` and no tag without it.**
4. **Merge and tag:**

```bash
gh.exe pr merge <PR-number> --repo romlugas/games-collection --merge
git -C "$REPO" fetch origin
git -C "$REPO" -c user.name="CTO (Paperclip agent)" -c user.email=cto-agent@paperclip.local \
  tag -a vX.Y.Z origin/main -m "vX.Y.Z (release ticket ROM-NN, QA ROM-NN)"
git -C "$REPO" push origin refs/tags/vX.Y.Z
```

The tag starts the release workflow, which builds the linux/amd64 + linux/arm64 image and pushes `ghcr.io/romlugas/games-collection:X.Y.Z` and `:latest`. Nobody pushes images by hand.

5. **Back-merge** `main` into `develop` with a merge commit, through a PR:

```bash
gh.exe pr create --repo romlugas/games-collection --base develop --head main \
  --title "Back-merge vX.Y.Z into develop" --body "After release X.Y.Z (ROM-NN)."
gh.exe pr merge <PR-number> --repo romlugas/games-collection --merge
```

If it conflicts, create `feature/ROM-NN-back-merge-X.Y.Z` from `origin/develop` in a worktree, `git merge origin/main`, resolve, push and open a PR into `develop`.

6. Remove the release worktree. Update the shared checkout so it shows the release: `git -C "$REPO" pull --ff-only` (it is on `main`). Report to the board: version, tag, image tags, commit hash, QA ticket.

## Hotfix

For an urgent bug in production that cannot wait for the next release:

1. `git -C "$REPO" worktree add --no-track -b hotfix/X.Y.Z "/mnt/d/AI/Agent team/games-collection-wt/hotfix-X.Y.Z" origin/main`, where `X.Y.Z` is the next patch version. The owner of the code commits the fix and the version bump there, then opens a PR into `main`.
2. Same QA gate, same board approval, same merge commit and tag as a release (steps 2 to 4).
3. Back-merge `main` into `develop` (step 5). If a `release/*` branch is open, also merge `main` into it through a PR.

## Browser regression suite

One command, from the root of a checkout or worktree:

```bash
scripts/qa.sh                      # every suite
scripts/qa.sh overflow keyboard    # only these suites
QA_SELFTEST_FAIL=1 scripts/qa.sh   # adds one deliberate failure, to see what a failure looks like
```

It builds the production image, starts it against fake RAWG and ocr services with throw-away data, and runs the checks of `qa/` with Playwright. It needs only Docker: no Node on the host, no RAWG key, no secret and no free port. The app containers have no internet access.

- It prints one line per suite, then the failures. Exit code 0: all passed; 1: a check failed; 2: the suite could not run.
- After a run, `qa/out/` (ignored by git) holds `checks.log` (every check), `build.log`, and on failure the app logs and screenshots of steps that stopped.
- Playwright is a dev-only dependency of `qa/package.json`. The `Dockerfile` copies only `backend/` and `frontend/`, so nothing of `qa/` reaches the production image.
- It is not part of `scripts/check.sh` or CI. Suites and how to add a check: `qa/README.md`.

## How QA fits

- No release branch is merged into `main` without the QA Engineer's "OK to release" for its exact head commit.
- QA works like everyone else: a worktree on `feature/ROM-NN-slug` for test files and `docs/qa/` reports, a PR into `develop` (or into the release branch when the report belongs to it).
- Bugs that QA finds become tickets for the owning engineer. Each fix comes back through a PR and is re-checked by QA.
