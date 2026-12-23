# Atlas

A self-hosted manager for your video game collection, built to run on a **Synology NAS** (DSM 7, Container Manager) or any Docker host.

- Import and sync Steam games in a separate [Virtual collection](#17-steam-and-the-virtual-collection).
- Keep each game in **Owned** or **Wishlist**. Owned games can have a separate status of **Unplayed**, **Backlog**, **Playing**, **On Hold**, **Completed**, **100% Completed**, **Dropped** or **Replaying**. You can also leave it unset, rate the game from 1 to 10 and add notes.
- **Now playing** shows Playing and Replaying. The completion rate includes Completed, 100% Completed and Replaying. Moving a game to the wishlist clears its status and preserves the personal records below.
- Open a game to change its status, rating or favorite mark. Select the cover to enlarge it. The **…** menu contains RAWG actions and deletion.
- **My copy** records the edition, format, region, condition, contents, storage location, purchase details and estimated value in euros. Add separate front, back and contents photos (JPG, PNG or WebP up to 5 MiB each). Choosing a file saves or replaces that photo immediately.
- **My playthrough** records time played, progress percentage, completions and dates manually. **Wishlist details** lets you record the edition, format, region, priority, target price and store link. Switching collections hides fields that no longer apply and keeps their values.
- On upgrade, Playing and Completed games keep their progress and become Owned. Existing Owned games have no progress set. Use the **Not set** filter to review them.
- Track your consoles too, owned or wished: model, condition, accessories, price paid and estimated value, with the serial number hidden until you choose to show it. Each console shows how many of your games share its platform.
- **Platforms** for games and consoles: Sony PlayStation, Nintendo, **Xbox** (Xbox, Xbox 360, Xbox One, Xbox Series X|S) and **Sega** (Master System, Mega Drive, Mega-CD, 32X, Saturn, Dreamcast, Game Gear), with console models for each ([section 16](#16-console-models-and-editions)).
- Search, filter by status, platform or genre, and sort the collection (by rating too). Works on a phone too.
- Optional **RAWG** lookup: type a title, pick the match, and the release date, genres, description and cover art are filled in. Covers are downloaded once and stored on your NAS.
- **Link a game to RAWG** (or fix a wrong link) from its sheet, and **search something else** when the photo import guessed wrong. Both need a RAWG key ([section 13](#13-add-games-from-a-photo-of-spines), [section 14](#14-link-or-fix-the-rawg-link-of-a-game)).
- Optional **IGDB** images: pick a cover for a game or a logo for a console, or fill the missing ones in one go ([IGDB images](#igdb-images)).
- Add games by hand with a release date, genres and **your own cover image** (JPG, PNG or WebP, up to 5 MiB), or replace a RAWG cover with your own.
- Optional **password login** (`APP_PASSWORD`): one shared password, no accounts. Recommended whenever the app is reachable beyond your LAN.
- Everything lives in one folder (`data/`): a single SQLite database plus the cached and uploaded covers. Back that folder up and you've backed up everything.

One container, one port, one folder. Runs on Intel/AMD (x86_64) and ARM64 NAS models.

```
Browser ──HTTP :8080──▶ games-collection container
                          ├─ /          web app
                          ├─ /api/*     REST API
                          └─ /covers/*  cached and uploaded covers
                        ./data ──▶ /data  (games.db + covers/)
```

---

## Contents

1. [Get a RAWG API key (optional)](#1-get-a-rawg-api-key-optional)
2. [Install on Synology DSM 7](#2-install-on-synology-dsm-7)
3. [Finding your PUID / PGID](#3-finding-your-puid--pgid)
4. [Updating](#4-updating)
5. [Backing up](#5-backing-up)
6. [Reverse proxy / HTTPS (optional)](#6-reverse-proxy--https-optional)
7. [Using a prebuilt image (Portainer, Container Manager)](#7-using-a-prebuilt-image-portainer-container-manager)
8. [Building and publishing multi-arch images](#8-building-and-publishing-multi-arch-images)
9. [Running on any other Docker host](#9-running-on-any-other-docker-host)
10. [Local development](#10-local-development)
11. [Configuration reference](#11-configuration-reference)
12. [Troubleshooting](#12-troubleshooting)
13. [Add games from a photo of spines](#13-add-games-from-a-photo-of-spines)
14. [Link or fix the RAWG link of a game](#14-link-or-fix-the-rawg-link-of-a-game)
15. [IGDB images](#igdb-images)
16. [Console models and editions](#16-console-models-and-editions)
17. [Steam and the virtual collection](#17-steam-and-the-virtual-collection)
18. [Install Atlas and browse offline](#18-install-atlas-and-browse-offline)

---

## 1. Get a RAWG API key (optional)

The app works without a key (you type game details by hand). With a key, it can look games up and download covers.

1. Create a free account at <https://rawg.io/signup>.
2. Open <https://rawg.io/apidocs> and click **Get API Key**. Fill in the short form; any name and URL are fine for personal use.
3. Copy the key. Either paste it in the app's **Settings** screen once the app is running, or put it in `.env` as `RAWG_API_KEY=...`. Both are optional.

The key is only ever used by the server. A key you type in **Settings** is sent to your server once and never sent back to the browser: the app only shows its last 4 characters. The server checks it with RAWG before saving it, applies it without a restart and stores it in `data/rawg-key`. **A saved key wins over `RAWG_API_KEY`**; removing it in Settings falls back to `RAWG_API_KEY`, if set. Without a login password, anyone who can open the app can replace or remove the key ([section 6](#6-reverse-proxy--https-optional)).

---

## 2. Install on Synology DSM 7

**Requirements:** DSM 7.2 or later with **Container Manager** installed (Package Center → search "Container Manager" → Install). On DSM 7.0/7.1 the package is called "Docker" and has no *Project* feature; use [section 9](#9-running-on-any-other-docker-host) over SSH instead.

### Step 1 — Create the project folder

1. Open **File Station**.
2. If there is no `docker` shared folder yet, Container Manager creates one on install. Otherwise create it under **Control Panel → Shared Folder → Create** with the name `docker`.
3. Inside `docker`, create a folder named **`games-collection`**.
4. Inside `games-collection`, create a folder named **`data`**.

   > Create `data` yourself, in File Station. If Docker has to create it, it will belong to `root` and the app can't write to it. See [Troubleshooting](#permission-denied--sqlite_cantopen--app-keeps-restarting).

You should end up with `/volume1/docker/games-collection/data`. Your volume number may differ.

### Step 2 — Copy the project files

Upload the project into `docker/games-collection` (drag and drop in File Station works). You need at least:

```
docker/games-collection/
  Dockerfile
  docker-compose.yml
  .env.example
  .dockerignore
  backend/
  frontend/
  data/            ← the empty folder from step 1
```

If you got the project as a ZIP, extract it on your computer first and upload the contents, not the ZIP. Or upload the ZIP and use File Station's **Extract** action.

> Using Portainer, or a prebuilt image instead of building on the NAS? You only need `docker-compose.portainer.yml`, your settings and `data/`. See [section 7](#7-using-a-prebuilt-image-portainer-container-manager).

### Step 3 — Create `.env`

`.env` holds your settings and your RAWG key. The project won't start without it.

1. On your computer, copy `.env.example` to a new file named `.env`. Note the leading dot and that there is no extension.
2. Edit it:

   ```ini
   RAWG_API_KEY=paste-your-key-here   # or leave empty and set it later in Settings
   IGDB_CLIENT_ID=                    # optional, with the next line (see IGDB images)
   IGDB_CLIENT_SECRET=
   APP_PASSWORD=                      # your login password, or leave empty (see section 6)
   TRUST_PROXY=false
   HOST_PORT=8080
   PUID=1026
   PGID=100
   TZ=Europe/Paris
   ```

   Check that `PUID`/`PGID` match your NAS user ([section 3](#3-finding-your-puid--pgid)). `1026`/`100` is right for the first admin account on most Synology NAS.
3. Upload `.env` into `docker/games-collection`.

   File Station hides files starting with a dot by default. To check it's there, open **Settings → General → Show hidden files** (or look over SSH with `ls -la`).

### Step 4 — Create the project in Container Manager

1. Open **Container Manager → Project → Create**.
2. **Project name:** `games-collection`.
3. **Path:** click *Set Path* and select `docker/games-collection`.
4. **Source:** choose **Use existing docker-compose.yml**. Container Manager shows the file's contents; don't change anything.
5. Click **Next**. Skip the *Web portal* page (you can turn on Web Station portal if you like, but it isn't needed).
6. Click **Done**. Leave **Start the project once it is created** ticked.

Container Manager now **builds the image on the NAS**. Expect a few minutes, longer on ARM models. When it finishes, the project shows a green *Running* state. Open the project and select the `games-collection` container → **Log** to see startup messages.

### Step 5 — Open the app

Browse to:

```
http://<nas-ip>:8080
```

Replace `8080` with your `HOST_PORT` if you changed it. Find the NAS IP in **Control Panel → Network → Network Interface**.

If the Synology firewall is enabled (**Control Panel → Security → Firewall**), add an allow rule for TCP port `8080`.

---

## 3. Finding your PUID / PGID

The container runs as the user and group in `PUID`/`PGID`, so the files in `data/` belong to that user and you can read, copy and back them up normally.

1. Enable SSH: **Control Panel → Terminal & SNMP → Enable SSH service**.
2. Connect from your computer: `ssh your-dsm-user@<nas-ip>`.
3. Run:

   ```sh
   id
   ```

   Example output:

   ```
   uid=1026(alice) gid=100(users) groups=100(users),101(administrators)
   ```

   Here `PUID=1026` and `PGID=100`.

4. Put those numbers in `.env`. You can disable SSH again afterwards.

The `data` folder must be writable by this user. That's automatic if you created it in File Station while logged in as that user.

---

## 4. Updating

All your data is in `data/`, outside the container, so updating never touches it. Rebuilding or recreating the container is safe.

**Building on the NAS (default):**

1. Optional but recommended: [back up `data/`](#5-backing-up).
2. Replace the project files in `docker/games-collection` with the new version: `Dockerfile`, `docker-compose.yml`, `backend/`, `frontend/`, and so on. **Don't delete or overwrite `data/` or `.env`.** If the new `.env.example` adds settings, copy them into your `.env`.
3. **Container Manager → Project → games-collection → Action → Build**. Container Manager rebuilds the image and recreates the container with the new version. On older Container Manager versions, use **Stop**, then **Build**, then **Start**.

Database migrations run automatically when the new version starts.

**Upgrading to 0.12.0 (Xbox and Sega platforms):** no migration, no new variable and no change to the compose files or `.env`: pull the new image (or rebuild) and restart. Existing entries are never rewritten. See the [upgrade note in section 16](#upgrade-note-0120).

**Upgrading to 0.11.0 (console models):** this release runs **migration 5**, which adds one column to `games.db`. Before you update, **stop the project**, copy the whole `data/` folder, then pull the new image or rebuild. The folder holds `games.db`, covers, logos and any saved keys, so protect the copy like `.env`. To roll back, stop the project, restore that copy and start the old image. Details in [section 16](#16-console-models-and-editions).

**Using a prebuilt image (Portainer or Container Manager):** see the *Updating* notes in [section 7](#7-using-a-prebuilt-image-portainer-container-manager).

**Over SSH (build mode):**

```sh
cd /volume1/docker/games-collection
sudo docker compose up -d --build
```

---

## 5. Backing up

Everything is in `docker/games-collection/data/`:

```
data/
  games.db        ← your collection
  covers/         ← covers and console logos: from RAWG, IGDB or your uploads
  rawg-key        ← your RAWG key, only if you saved one in Settings
  igdb-credentials ← your Twitch Client ID and Secret, only if you saved them in Settings
```

The simplest consistent backup is to **stop the project**, copy `data/`, then **start it** again. Stopping makes sure SQLite has flushed everything to `games.db`.

- **Hyper Backup:** add the `docker/games-collection` folder (or the whole `docker` shared folder) to a backup task. Schedule it for when you're not using the app.
- **Snapshot Replication** (Btrfs volumes): snapshot the `docker` shared folder. Snapshots are effectively instant.
- **Manual:** copy `data/` somewhere else with File Station.

To restore, stop the project, put the backed-up `games.db` (and `covers/`, plus `rawg-key` and `igdb-credentials` if present) back in `data/`, and start it again.

Backups are manual: nothing is backed up automatically. Uploaded covers exist only in `data/covers/`, so a backup without that folder loses them.

**Backups contain your RAWG key** if you saved one in Settings: `data/rawg-key` is plain text. Keep copies of `data/` (File Station copies, Hyper Backup targets, snapshots) somewhere only you can read, and don't share them. If one leaks, get a new key from RAWG and save it in Settings.

**Backups also contain your Twitch credentials** if you saved them in Settings: `data/igdb-credentials` holds the Client ID and Secret in plain text. Protect copies of `data/` like `.env`. If one leaks, generate a **New Secret** in the Twitch console and save the new pair in Settings ([IGDB images](#igdb-images)).

Keep `.env` in a safe place too. It's not needed to restore data, but it holds your RAWG key, Twitch credentials, login password and port/user settings.

---

## 6. Reverse proxy / HTTPS (optional)

To use a nice name like `https://games.example.com` instead of `http://nas:8080`, use DSM's built-in reverse proxy.

1. **Control Panel → Login Portal → Advanced → Reverse Proxy → Create.**
2. **Source:** protocol `HTTPS`, hostname `games.example.com` (or your DDNS name), port `443`.
3. **Destination:** protocol `HTTP`, hostname `localhost`, port `8080` (your `HOST_PORT`).
4. Save. Then assign a certificate for that hostname in **Control Panel → Security → Certificate → Settings**. Let's Encrypt is free.

### Password login

By default the app has **no login**, which is fine on a private LAN. **If it is reachable from outside your LAN** (internet, port forwarding, a public reverse-proxy rule), **set `APP_PASSWORD`**.

- **Compose / Container Manager:** put `APP_PASSWORD=your-password` in `.env`, then recreate the project (**Action → Build**, or `docker compose up -d`; a plain restart doesn't reload `.env`).
- **Portainer:** add `APP_PASSWORD` under the stack's **Environment variables**, then update the stack.
- Leave it empty to turn the login off.

It is one shared password for everyone, with no user accounts. Sessions last 30 days. Changing the password logs everyone out. Choose a long password and avoid `$` in it (Compose treats `$` as a variable). Login attempts are rate limited. The password is only ever in your `.env` / Portainer settings, never in the image or the repo. The login does not encrypt traffic, so use HTTPS (above) when you reach the app over the internet.

### Behind a reverse proxy

- **`TRUST_PROXY=true`**: set it when the app sits behind DSM's reverse proxy. The app then uses the real client IP (from `X-Forwarded-For`) for rate limits and knows the connection is HTTPS, so the login cookie is marked `Secure`. Only set it when the container can't be reached directly, otherwise clients can spoof their IP: set `HOST_PORT=127.0.0.1:8080` too. Leave it `false` without a proxy. If it's `false` behind a proxy, every client shares one limit of 30 metadata searches per minute.
- **CSP:** the app already sends a Content-Security-Policy, so don't add a second one in the proxy. If your proxy sets its own, it must allow `img-src 'self' data: blob: https://media.rawg.io https://images.igdb.com` (search previews load RAWG and IGDB thumbnails directly), or covers and previews break.
- **HSTS:** the app sends no `Strict-Transport-Security`. Add it on the proxy if it terminates HTTPS.
- **Upload size:** the proxy must accept request bodies of at least **6 MiB** for cover uploads (nginx: `client_max_body_size 6m;`; the default 1m breaks them). DSM's reverse proxy has no such limit by default.
- **Rate limits** are kept in memory, so they reset when the container restarts.

Other protection to consider: keep it LAN-only, use a VPN (Tailscale, or DSM's VPN Server), or restrict the reverse-proxy rule with **Access Control Profile**. Once the proxy works, you can stop publishing the port to the whole LAN: set `HOST_PORT` to `127.0.0.1:8080` in `.env`; it then becomes `127.0.0.1:8080:8080` in compose.

---

## 7. Using a prebuilt image (Portainer, Container Manager)

The project ships two compose files. **You never need to edit either of them.**

| File | Image | Settings come from | Use it for |
|---|---|---|---|
| `docker-compose.yml` | **built on the NAS** from the source (`build: .`) | `.env` next to it | the default install in [section 2](#2-install-on-synology-dsm-7) |
| `docker-compose.portainer.yml` | **pulled** from a registry (`IMAGE`) | environment variables: Portainer's stack editor, or `.env` next to it | Portainer, or Container Manager without the source |

Pulling a prebuilt image is faster and the NAS needs no source code. The official image is `ghcr.io/romlugas/games-collection`, built by the release workflow ([section 8](#8-building-and-publishing-multi-arch-images)). Use `:latest` to follow the newest release, or pin a version such as `:0.12.0` so an update never surprises you. Docker picks the right architecture (amd64 or arm64) automatically when it pulls.

In prebuilt mode you configure these variables (see the [configuration reference](#11-configuration-reference)):

| Variable | Example | Notes |
|---|---|---|
| `IMAGE` | `ghcr.io/romlugas/games-collection:latest` | The default. Pin a version with `ghcr.io/romlugas/games-collection:X.Y.Z` |
| `DATA_PATH` | `/volume1/docker/games-collection/data` | Absolute host folder for `games.db` and `covers/`. This is the default, so only set it if your path differs |
| `OCR_IMAGE` | `ghcr.io/romlugas/games-collection-ocr:latest` | Image of the photo-import service. Pin `:X.Y.Z` to match `IMAGE` ([section 13](#13-add-games-from-a-photo-of-spines)) |
| `OCR_URL` | `http://ocr:8000` | Empty = photo import off ([section 13](#13-add-games-from-a-photo-of-spines)) |
| `RAWG_API_KEY` | | Optional, secret. Can also be set in the app's Settings, and a saved key wins. No key at all = metadata lookup disabled |
| `STEAM_API_KEY` | *(empty)* | Optional server secret for the [Steam virtual collection](#17-steam-and-the-virtual-collection) |
| `IGDB_CLIENT_ID` | | Optional. Twitch Client ID for [IGDB images](#igdb-images). Used only with the secret |
| `IGDB_CLIENT_SECRET` | | Optional, secret. Its Client Secret. A pair saved in Settings wins |
| `APP_PASSWORD` | | Optional, secret. Empty = no login. Set it if exposed beyond your LAN |
| `UPDATE_CHECK` | `true` | `false` disables the update check ([details](#update-check)) |
| `UPDATE_CHECK_TOKEN` | | Optional, secret. GitHub token for the update check. Empty = the UI only shows the version ([details](#update-check)) |
| `TRUST_PROXY` | `false` | `true` only behind a reverse proxy ([section 6](#6-reverse-proxy--https-optional)) |
| `PUID` / `PGID` | `1026` / `100` | See [section 3](#3-finding-your-puid--pgid) |
| `HOST_PORT` | `8080` | Port of the web UI |
| `TZ` | `Europe/Paris` | Timezone |

In every case, **create the data folder yourself first** and make it writable by `PUID:PGID`, as in [section 2, step 1](#step-1--create-the-project-folder), or over SSH:

```sh
sudo mkdir -p /volume1/docker/games-collection/data
sudo chown -R 1026:100 /volume1/docker/games-collection   # use your PUID:PGID
```

The ghcr.io package is **private by default**, so log in to the registry once on the NAS before the first pull. Create a GitHub personal access token (classic) with **only the `read:packages` scope**, then either run over SSH:

```sh
sudo docker login ghcr.io -u <your-github-user>   # paste the token at the password prompt
```

or add it in Portainer under **Registries → Add registry → Custom registry** (URL `ghcr.io`), or in Container Manager under **Registry → Settings → Add**. Type the token into these screens only: never put it in `.env`, a compose file or the repo.

### With Portainer

Works with Portainer CE or BE on any Docker host, including a Synology NAS.

1. In Portainer, select your environment, then **Stacks → Add stack**.
2. **Name:** `games-collection`.
3. **Build method:** **Web editor**. Paste the full contents of `docker-compose.portainer.yml`. Leave it unchanged.
4. Under **Environment variables**, click **Add an environment variable** for each setting in the table above. At least set `IMAGE`, and set `DATA_PATH` if your data folder is not `/volume1/docker/games-collection/data`. Put the RAWG key here, never in the compose text.
5. Click **Deploy the stack**.
6. Open **Containers → games-collection**. After about 20 seconds it should show as *healthy*. Then browse to `http://<nas-ip>:<HOST_PORT>`.

**Updating:** **Stacks → games-collection → Editor**, click **Update the stack**, and turn on **Re-pull image and redeploy**. Your data in `DATA_PATH` is not touched. To change a setting, edit it under *Environment variables* on the same page and update the stack the same way.

### Test develop on an iPad with Portainer

After a push to `develop`, **Actions → Develop images** runs CI and publishes
the app and OCR images to GHCR with the `:develop` tag for amd64 and arm64.
Wait for **publish** to succeed before pulling both images. Deployment is manual.

1. Configure access to the private GHCR packages as above. Create
   `/volume1/docker/games-collection-dev/data` on the NAS and give the
   stack's `PUID:PGID` write access. Keep this directory separate from production
   so preview migrations and edits only affect test data.
2. In Portainer, create a **new** stack named `games-collection-dev` and paste
   [docker-compose.develop.yml](docker-compose.develop.yml) into the web editor.
   The preview uses `DEV_DATA_PATH` and `DEV_HOST_PORT` (default `8090`).
   Set a separate `APP_PASSWORD` and any optional RAWG or IGDB credentials
   in the stack's environment variables. Deploy the stack.
3. On the same LAN, open `http://<nas-ip>:8090` in Safari. The orange
   `DEV · abc1234` badge in the top bar shows the first seven characters of
   the Git commit built into the app. Compare it with the workflow run.
4. For each new build, select **games-collection-dev → Editor → Update the stack**
   with **Re-pull image and redeploy** enabled. Reload Safari and check the badge.

### With Container Manager (no build on the NAS)

1. Create `docker/games-collection/data` as in [section 2, step 1](#step-1--create-the-project-folder).
2. Copy `.env.example` to `.env` on your computer and fill it in ([section 2, step 3](#step-3--create-env)). Optionally add an `IMAGE=` line to pin a version, and a `DATA_PATH=` line if your data folder is not `/volume1/docker/games-collection/data`:

   ```ini
   IMAGE=ghcr.io/romlugas/games-collection:0.12.0
   OCR_IMAGE=ghcr.io/romlugas/games-collection-ocr:0.12.0
   ```

3. Upload `.env` into `docker/games-collection`. You do **not** need `Dockerfile`, `backend/`, `frontend/` or `docker-compose.yml`.
4. **Container Manager → Project → Create.** Project name `games-collection`, path `docker/games-collection`, and **Source: Create docker-compose.yml**. Paste the full contents of `docker-compose.portainer.yml`, unchanged. Container Manager saves it as `docker-compose.yml` in that folder and reads your values from `.env`.
5. Click **Next**, then **Done**. Container Manager pulls the image instead of building it.

**Updating:** **Project → games-collection → Action → Stop**, then **Container Manager → Image**, select the image and choose **Update** if offered. Start the project again. Over SSH, use the commands below.

### Over SSH

Put `docker-compose.portainer.yml` and `.env` (optionally with `IMAGE=` set, as above) in the same folder, then:

```sh
cd /volume1/docker/games-collection
sudo docker compose -f docker-compose.portainer.yml up -d
# update to the latest image:
sudo docker compose -f docker-compose.portainer.yml pull
sudo docker compose -f docker-compose.portainer.yml up -d
```

---

## 8. Building and publishing multi-arch images

**Official images are built by the release workflow** (`.github/workflows/release.yml`). Nobody pushes an image by hand. Pushing a tag `vX.Y.Z` on a commit that is on `main` runs the checks, then builds `linux/amd64` and `linux/arm64` and publishes `ghcr.io/romlugas/games-collection:X.Y.Z` and `:latest` with `GITHUB_TOKEN` (no other secret). It refuses to publish if the tagged commit is not on `main` or if `version` in `backend/package.json` and `frontend/package.json` is not `X.Y.Z`. Running the workflow manually (**Actions → Release → Run workflow**) builds both architectures without pushing. The branch and release flow is in [CONTRIBUTING.md](CONTRIBUTING.md).

The `Dockerfile` builds for **linux/amd64** and **linux/arm64**. The frontend and the TypeScript compile run on your machine's native architecture. Only the production `node_modules` are installed for each target platform: `better-sqlite3` ships prebuilt binaries for both, and the build falls back to compiling from source if none matches.

To build your own image, for example for a fork or a test, on a machine with Docker Desktop, or Docker + buildx + QEMU:

```sh
# one-time: create a builder that can do multi-platform builds
docker buildx create --name multiarch --driver docker-container --use
docker buildx inspect --bootstrap     # should list linux/amd64 and linux/arm64

# log in to your registry (example: GitHub Container Registry)
echo "$GHCR_TOKEN" | docker login ghcr.io -u <your-user> --password-stdin

# build both architectures and push them as one multi-arch tag
docker buildx build \
  --platform linux/amd64,linux/arm64 \
  -t ghcr.io/<your-user>/games-collection:0.12.0 \
  -t ghcr.io/<your-user>/games-collection:latest \
  --push .
```

Without `--push`, a multi-platform result stays in the build cache. To just test that both architectures build, use `--output type=cacheonly`. To load one architecture into your local Docker, use `--platform linux/arm64 --load`.

Check which NAS architecture you have: **Control Panel → Info Center → General → CPU**. Intel/AMD CPUs (Celeron, Ryzen, Xeon…) are `amd64`. Realtek RTD1296/RTD1619 and similar are `arm64`. Very old 32-bit ARM models (armv7) aren't supported.

---

## 9. Running on any other Docker host

Or over SSH on a Synology:

```sh
cd /path/to/games-collection
cp .env.example .env          # then edit it
mkdir -p data                 # create it yourself so it's owned by you
id                            # put your uid/gid into PUID/PGID in .env
docker compose up -d --build
docker compose logs -f
```

Open `http://localhost:8080`. Stop with `docker compose down`. Your data stays in `./data` and is picked up again by the next `docker compose up -d`.

On a Synology, prefix the commands with `sudo`.

---

## 10. Local development

Requirements: Node.js 22+.

```sh
# backend: API on http://localhost:8080
cd backend
npm install
RAWG_API_KEY=your-key DATA_DIR=../data npm run dev

# frontend: Vite dev server, proxies /api and /covers to :8080
cd frontend
npm install
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`). Run the backend tests with `npm test` in `backend/`.

### Development checks

Run one command from the repo root before a release:

```sh
scripts/check.sh
```

It runs, in order: backend `npm ci`, typecheck and tests; frontend `npm ci`, typecheck, tests (skipped with a message until the frontend has an `npm test` script) and build; then the `ocr` tests (`docker build --target test ocr`), then `docker buildx build --platform linux/amd64,linux/arm64` of the app (`.`) and of `ocr`, without `--push` or `--load`, so nothing is published. It stops at the first failing step, prints a summary and exits non-zero.

The only requirement is Docker with buildx. The npm steps run in a `node:22-bookworm` container, so the host needs no Node.js and no C toolchain (`better-sqlite3` has no prebuilt binaries and is compiled during `npm ci`). `node_modules` and the npm cache live in named Docker volumes (`games-collection-check-*`), not in your working tree. The volume names (and the builder, if created) end with a hash of the checkout path, so two worktrees can run `scripts/check.sh` at the same time. If your default builder can't do multi-platform builds, the script creates a `games-collection-check-<hash>` builder, and stops it when it ends (its cache is kept). `scripts/check.sh --prune` removes the builders and volumes of checkouts that no longer exist (see [CONTRIBUTING.md](CONTRIBUTING.md)).

GitHub Actions runs the same checks with Node 22 and QEMU + buildx on pull requests and pushes to `main` and `develop`. Keep `.github/workflows/ci.yml` in sync with `scripts/check.sh`. Both `develop.yml` and `release.yml` reuse this read-only CI workflow before publishing. Pushes to `develop` publish [preview images](#test-develop-on-an-ipad-with-portainer) tagged `:develop`. The release workflow reserves version tags and `:latest` for validated `vX.Y.Z` releases.

To run a single step by hand, for example the backend tests:

```sh
docker run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:/repo" -v games-collection-check-backend-node_modules:/repo/backend/node_modules -w /repo/backend node:22-bookworm npm test
```

To test the production image locally:

```sh
cp .env.example .env
mkdir -p data
# on Linux/WSL, set PUID/PGID in .env to the output of `id -u` / `id -g`
docker compose up --build
```

---

## 11. Configuration reference

Set in `.env`:

| Variable | Default | Purpose |
|---|---|---|
| `RAWG_API_KEY` | *(empty)* | Optional, secret. RAWG key; it can also be set in the app's Settings, and a saved key wins ([section 1](#1-get-a-rawg-api-key-optional)). No key at all = metadata lookup disabled, manual entry still works |
| `STEAM_API_KEY` | *(empty)* | Optional server secret for the [Steam virtual collection](#17-steam-and-the-virtual-collection) |
| `IGDB_CLIENT_ID` | *(empty)* | Optional. Twitch Client ID for IGDB covers and console logos. Used only when `IGDB_CLIENT_SECRET` is set too ([IGDB images](#igdb-images)) |
| `IGDB_CLIENT_SECRET` | *(empty)* | Optional, secret. Twitch Client Secret. A pair saved in the app's Settings wins over both variables |
| `APP_PASSWORD` | *(empty)* | Login password. Empty = no login. Set it if the app is reachable outside your LAN ([section 6](#6-reverse-proxy--https-optional)) |
| `UPDATE_CHECK` | `true` | `false` turns the update check off. See [Update check](#update-check) |
| `UPDATE_CHECK_TOKEN` | *(empty)* | Optional, secret. Read-only GitHub token so the app can see new releases of the private repo. Empty = the UI only shows its version. See [Update check](#update-check) |
| `TRUST_PROXY` | `false` | `true` only behind a reverse proxy that sends `X-Forwarded-For`, when the container isn't reachable directly. Real client IP for rate limits, `Secure` cookie |
| `OCR_URL` | `http://ocr:8000` | URL of the `ocr` service (photo import). Empty = feature off. See [section 13](#13-add-games-from-a-photo-of-spines) |
| `HOST_PORT` | `8080` | Port published on the NAS (`http://<nas-ip>:HOST_PORT`). May include a bind address, e.g. `127.0.0.1:8080` |
| `PUID` | `1026` | User id the container runs as. Must be able to write `data/` |
| `PGID` | `100` | Group id the container runs as |
| `TZ` | `UTC` | Timezone, e.g. `Europe/Paris` |

Only used by `docker-compose.portainer.yml` (prebuilt image, [section 7](#7-using-a-prebuilt-image-portainer-container-manager)). Set them in Portainer's stack editor or in `.env`:

| Variable | Default | Purpose |
|---|---|---|
| `IMAGE` | `ghcr.io/romlugas/games-collection:latest` | Image to pull. Pin a version with `:X.Y.Z` |
| `DATA_PATH` | `/volume1/docker/games-collection/data` | Absolute host folder mounted as `/data` |
| `OCR_IMAGE` | `ghcr.io/romlugas/games-collection-ocr:latest` | Photo-import image to pull. Pin a version with `:X.Y.Z` |

Fixed inside the image (you normally don't change these): `PORT=8080`, `DATA_DIR=/data`, `STATIC_DIR=/app/public`, `NODE_ENV=production`.

The container has a health check on `GET /api/health`. Container Manager shows it as *healthy* once the app is up.

### Update check

The app shows its version in the UI and can tell you when a newer release exists. Once every 24 hours it makes **one call to the GitHub Releases API** of the private repository `romlugas/games-collection`. Apart from this check, the app calls out only to RAWG and, if configured, to Twitch and IGDB. Set `UPDATE_CHECK=false` to turn it off.

The repository is private, so the call needs a token. **Without `UPDATE_CHECK_TOKEN` the UI only shows the version**, with no "update available" indicator. Everything else works the same.

Create the token (read-only, limited to this one repository):

1. On GitHub: **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. **Resource owner:** `romlugas`.
3. **Repository access:** **Only select repositories** → `romlugas/games-collection`.
4. **Repository permissions → Contents: Read-only**. Metadata (read-only) is added automatically. Grant nothing else.
5. Set an **expiry date** and note it in your calendar: an expired token silently turns the indicator off, so renew it before that date and paste the new value the same way.
6. Click **Generate token** and copy it right away (GitHub shows it once).

Where to put it:

- **Portainer:** stack → **Environment variables** → add `UPDATE_CHECK_TOKEN` with the token → **Update the stack**.
- **Compose / Container Manager:** `UPDATE_CHECK_TOKEN=...` in `.env`, then recreate the project.

Never put the token in a compose file or commit it.

---

## 12. Troubleshooting

### Permission denied / `SQLITE_CANTOPEN` / app keeps restarting

The container can't write to `data/`. Usually either the folder was created by Docker (owned by `root`), or `PUID`/`PGID` don't match the folder's owner.

- Check `PUID`/`PGID` in `.env` against `id` ([section 3](#3-finding-your-puid--pgid)). After changing them, rebuild/restart the project.
- Check who owns the folder: `ls -ln /volume1/docker/games-collection` (over SSH). The `data` line should show your uid/gid.
- Fix the ownership:

  ```sh
  sudo chown -R 1026:100 /volume1/docker/games-collection/data   # use your PUID:PGID
  ```

  Or in File Station: right-click `data` → **Properties → Permission**, give your user **Read & Write**, and tick *Apply to this folder, sub-folders and files*.

### "Port is already allocated" / "address already in use"

Something else on the NAS already uses port 8080 (common culprits: another container, Web Station, Download Station add-ons).

- Pick a free port in `.env`, e.g. `HOST_PORT=8095`, then rebuild/restart the project and open `http://<nas-ip>:8095`.
- To see what's using a port over SSH: `sudo netstat -tlnp | grep 8080` or `sudo docker ps --format '{{.Names}} {{.Ports}}'`.

Only `HOST_PORT` needs to change. The container always listens on 8080 internally.

### Project creation fails with "env file .env not found"

`.env` is missing from `docker/games-collection`, or it was saved as `.env.txt`. Turn on hidden files in File Station to check (**Settings → Show hidden files**) and rename it if needed.

### Game search says "Metadata lookup disabled"

No RAWG key is in force. The quickest fix is to save one in the app's **Settings** (no restart needed). To use `RAWG_API_KEY` instead: it is empty or wasn't picked up. Set it in `.env`, then **recreate** the container: **Project → Action → Build**, or `docker compose up -d` over SSH. A plain restart doesn't reload `.env`. Check with `GET http://<nas-ip>:8080/api/health`, which should return `"metadataEnabled": true`.

### Build fails on the NAS

- Out of memory on small models: building needs roughly 1 GB free RAM. Build the image on a PC instead and use a [prebuilt image](#7-using-a-prebuilt-image-portainer-container-manager).
- No internet access from the NAS: the build downloads Node packages from npmjs.org. Check DNS/proxy settings in **Control Panel → Network**.

### Covers upload fails

Files must be JPG, PNG or WebP and at most 5 MiB (the file type is checked from its content, not its name). Behind a reverse proxy, the proxy's body limit must be at least 6 MiB ([section 6](#behind-a-reverse-proxy)).

### I can't log in / I locked myself out

Check `APP_PASSWORD` in `.env` (or Portainer) and recreate the container. To turn the login off, empty the value and recreate. Too many wrong attempts return "429 Too Many Requests": wait a minute. Restarting the container also resets the limit.

### The page loads but covers are missing

Covers are downloaded when a game is added with a RAWG match, or on **Refresh metadata**. If the NAS couldn't reach RAWG at that moment, use refresh on that game. Cached covers live in `data/covers/`.

### Look at the logs

Container Manager → **Container** → `games-collection` → **Log**, or over SSH:

```sh
sudo docker logs --tail 100 games-collection
```

---

## 13. Add games from a photo of spines

Take a photo of a shelf of games and the app suggests the titles it reads on the **spines**. You see one row per suggestion, tick or correct the ones you want, and only those are added. **Results are suggestions: always check them.** Only spines are supported (not front covers, not boxes lying flat), and reading is best with a sharp, well-lit photo taken straight on.

- **Where.** Open **Add a game** (the **+** button at the bottom right, then **Add game**, or **Add your first game**): it opens on the **From photo** tab, next to **Search RAWG** and **Manual entry**. From the Wishlist, and from "Add …" after a search with no results, it opens on **Search RAWG**; the photo tab is one tap away. Switching tabs keeps the analysis and its suggestions; closing the dialog cancels them. When photo import is off, there is no photo tab and the dialog opens on **Search RAWG**.
- **Local photo processing.** The `ocr` container processes the photo in memory and discards it. It can only communicate with the app. If RAWG is enabled, the app sends detected title queries to RAWG before you review the results. Only the games you confirm are added.
- **Title suggestions.** The app can review up to 120 candidates per photo. For each distinct title, it ranks up to 20 RAWG results by title, episode number and platform, then shows up to three. Uncertain readings, close ties and conflicting numbers or platforms start unticked.
- **Local spelling corrections.** The OCR image includes a [game title catalogue](ocr/catalog/README.md) for all 31 consoles. Check suggested corrections against the original reading. Changes to the words or episode number start unticked. If RAWG has no result or is off, a corrected title is editable in the review form.
- **Platform hints.** Platform words on a spine or box, such as PS5, Nintendo Switch, Xbox 360 or Mega Drive, pre-fill the platform of the suggestion. Xbox words and the unambiguous Sega ones (Mega Drive, Sega Genesis, Master System, Mega-CD / Sega CD, 32X, Sega Saturn, Dreamcast, Game Gear) give a hint since 0.12.0. A bare "Genesis" or "Saturn" does not, as they are common title words. Always check the platform before you confirm.
- **Needs login if you set `APP_PASSWORD`**, like the rest of the app.
- **Resources.** Both Compose files set an upper limit of **4 GiB of RAM and 1 CPU** for the `ocr` service. Memory is used on demand. The service processes one photo at a time. The [photo benchmark](spike/ocr/README.md#p7-title-area-retries) compares title suggestions, time and memory on a development PC. Actual time on a DS218+ still needs to be measured.
- **Search something else.** In the check step, every row (including "No match" rows) has a **Search something else** button. It opens a RAWG search: type a title, press **Search**, and pick the right game. The pick applies at once to that row only (the row is still a suggestion): its title, cover, year and RAWG link change, the row is ticked and shows "Picked by you". Platform and status are kept. Nothing is added until you confirm the import, and the photo is never sent again or stored. It needs a RAWG key ([section 1](#1-get-a-rawg-api-key-optional)): without one the button is hidden.
- **Turn it off.** Either remove the `ocr:` service block from the compose file, or set `OCR_URL=` (empty) in `.env` or in Portainer. The app then works as before and the **From photo** tab is not shown. Check with `GET /api/import/status`: `{"enabled": false}`. If you remove the service, keep the `networks:` section at the end of the file: `app` still uses `ocr-net`, and deleting that section alone makes the stack fail with `service "app" refers to undefined network ocr-net`. To remove the network too, also delete `- ocr-net` under `app`. After a restart the app may report `{"enabled": false}` for a few seconds while `ocr` starts (it checks again every 5 s while `ocr` is down).
- **Portainer variables** (`docker-compose.portainer.yml`): `OCR_URL` (default `http://ocr:8000`, empty = off) and `OCR_IMAGE` (default `ghcr.io/romlugas/games-collection-ocr:latest`; pin `:X.Y.Z` to the same version as `IMAGE`). Do not set `OCR_URL=` unless you want the feature off.
- **Registry login.** The `ocr` image is published to ghcr.io on the same `vX.Y.Z` tag as the app and is private too. The `docker login ghcr.io` (or Portainer registry) you did in [section 7](#7-using-a-prebuilt-image-portainer-container-manager) covers both images.
- **Architectures.** amd64 (the NAS) is the target. The image also builds for arm64 and gave the same result under emulation on an amd64 host, but it has **not been run on a real arm64 machine**.
- **Network.** `ocr` is on an `internal` Docker network shared with `app` only. It publishes no port, has no volume and runs read-only as a non-root user.

## 14. Link or fix the RAWG link of a game

Open the **…** menu on a game's sheet. Choose **Link to RAWG** for a game added by hand or **Fix RAWG link** to correct an existing match. Search for a title, pick a game, then check the before/after list and confirm. The current match is tagged "Linked now" and can't be picked. You can still select a game already in your collection, for example on another platform.

For games with a personal or IGDB cover, the banner loads the separate RAWG illustration from media.rawg.io when available. Choose **… → Refresh metadata** once to populate it for older entries. The saved cover remains available offline.

- **What is replaced:** the RAWG link, release date, genres, description, the cover and, unless you choose to keep it, the title. Developer and publisher are not stored by the app, so they are not affected.
- **What is never touched:** platform, status, rating, notes, the date you added the game, and the console link (it follows the platform).
- **Uploaded covers are kept.** Only a cover that came from RAWG is replaced. If the new cover can't be downloaded, the old RAWG cover (it belongs to the previous game) is removed and the link still succeeds; use **Refresh metadata** later to retry.
- **If RAWG is unreachable** nothing is changed.
- **No undo.** The confirmation lists what will change. You can always link back to the previous game.
- **Needs a RAWG key** ([section 1](#1-get-a-rawg-api-key-optional)). Without one, **Link to RAWG** / **Fix RAWG link** are hidden, like **Refresh metadata**.
- **Nothing to change on the NAS.** Same image, no migration, no new variable, and both compose files are unchanged.

<a id="igdb-images"></a>

## 15. IGDB images

Optional. [IGDB](https://www.igdb.com/) is used for **images only: game covers and console logos**. RAWG stays the source of search, game details (title, release date, genres, description) and RAWG links: IGDB never changes them. It works with or without a RAWG key.

- When adding a game from **Search RAWG**, select a result and click **Choose cover (IGDB)**. Pick an image and click **Use this cover** to preview it. You can switch back to **Use RAWG cover** before adding the game. You can also choose a cover from an existing game's sheet.
- Open a console's sheet and use **Choose logo (IGDB)** to add a secondary logo. Changing the logo preserves the hardware photo.
- **Fill the gaps:** **Settings → IGDB images → Find missing images…** searches for games without a cover and consoles without a logo. You review the matches, and nothing is saved before you confirm.
- **Your covers are safe:** the batch never replaces an existing image, refreshing or relinking with RAWG keeps an IGDB cover, and replacing a photo you uploaded asks for confirmation.
- **Storage:** chosen images are downloaded into `data/covers/`. The picker loads its previews directly from `images.igdb.com`.

Without credentials the IGDB actions are hidden and the rest of the app works as before.

### Get Twitch credentials

IGDB belongs to Twitch, so you register a Twitch application. It is **free for non-commercial use** under the [Twitch Developer Service Agreement](https://www.twitch.tv/p/legal/developer-agreement/).

1. Create or sign in to a Twitch account and turn on **two-factor authentication (2FA)**. It is required to register an application.
2. Open the [Twitch developer console](https://dev.twitch.tv/console) → **Applications → Register Your Application**.
3. **Name:** any name not already taken. **OAuth Redirect URL:** `http://localhost`. **Category:** pick one that fits, for example *Application Integration*. **Client Type:** **Confidential** (a public application has no secret).
4. Create the application, then open it with **Manage**.
5. Copy the **Client ID**, click **New Secret** and copy the **Client Secret** right away. Generating a new secret later invalidates the old one.

### Where to enter them

- **In the app (easiest):** **Settings → IGDB images**, paste both values and save. The server checks them with Twitch before storing them in `data/igdb-credentials` and applies them without a restart. The secret is never sent back to the browser: the app shows only the last 4 characters of the Client ID. Without a login password, anyone who can open the app can replace or remove them ([section 6](#6-reverse-proxy--https-optional)).
- **Or as environment variables:** set **both** `IGDB_CLIENT_ID` and `IGDB_CLIENT_SECRET` in `.env` (then recreate the container: **Project → Action → Build**, or `docker compose up -d`) or in Portainer's stack variables (then update the stack).

A pair saved in Settings wins over the variables; removing it in Settings falls back to them, if both are set. Never put the values in a compose file or commit them.

**Backups of `data/` contain `data/igdb-credentials`** when you saved them in Settings: protect them like `.env` ([section 5](#5-backing-up)).

---

## 16. Console models and editions

Since 0.11.0 a console can have a **model** (for example PS3 Slim, Game Boy Advance SP AGS-101, Switch OLED) besides its **Edition / colour** (for example Atomic Purple, 120 GB). Each physical unit is still its own card, so you can own three PS3s or several Game Boy Color colours with their own condition, price and serial number.

- **Model.** In **Add a console** and **Edit**, choose the platform first, then a **Model** from the list shipped with the app (release order, with the hardware codes), or **Other / not listed**. A platform with a single model (Game Boy Color) has it preselected. Changing the platform clears the model.
- **Edition / colour.** The former "Edition" field, still free text (1-60 characters). Use it for colours, special editions or storage size.
- **Names.** A unit is shown as platform, model and edition, for example "PS3 Slim · 120 GB".
- **Grouped grid.** Sorted by **Platform** (the default), the Consoles grid has one header per platform, such as "PS3 · 3 consoles · 41 games", and the units below it. The games are counted once per platform, not once per unit. Other sorts show a flat grid.
- **Games.** Games still link to your consoles by platform only: a PS3 game shows on every PS3 you own. There is no per-game console.
- **Statistics.** "Consoles owned" counts units and also shows the number of platforms. "Games per platform" has one bar per platform.
- **Add another.** On a console's sheet or its card menu, **Add another PS3** opens the Add dialog filled in from that unit (platform, model, edition / colour, status, condition, accessories, estimated value). Serial number, purchase date, price and notes are left empty. If the unit has a logo, the new one gets its own copy, so deleting one never removes the other's logo. Nothing is created until you save.
- Each model has a local [hardware image and source credit](frontend/public/consoles/credits.html). Changing the model updates the preview. For older entries without a model, a single matching edition alias can select an image without editing the record. Otherwise the app shows a representative unit for the platform, then the IGDB logo or an illustration if photos are unavailable.
- Use **Add personal photo** on the console sheet to override the catalogue image for one unit. JPG, PNG and WebP files up to 5 MiB are stored in the same data folder as covers. **Remove photo** restores the automatic image. **Add another** leaves the personal photo behind.
- **Logos.** In **Choose logo (IGDB)**, the logo that matches the unit's model is listed first as **Matches your model**. A logo you chose is never replaced automatically.
- **Match models (one-time review).** After the upgrade, existing consoles keep exactly what you typed. The Consoles page shows a banner "N consoles could get a model" with a **Review** button. The review lists one row per console, before and after. Confident rows are ticked and unclear ones (several possible models) are not, until you pick a model. **Keep my text as is** sets the model and leaves the edition as you typed it. Nothing is written until you apply, and consoles you leave alone keep no model, which is fine.
- **Missing model?** Pick **Other / not listed** and put the details in Edition / colour. The list is part of the app, so a new model arrives with a new release.

### Upgrade note (0.11.0)

- **Migration 5** adds the `model` column to the consoles table, nothing else: no console, edition or file is changed. It runs automatically at startup.
- **Back up first.** Stop the project, copy the whole `data/` folder ([section 5](#5-backing-up)), then pull the new image (or rebuild). `data/` holds `games.db`, covers, logos and saved keys (`rawg-key`, `igdb-credentials`): protect the copy like `.env`.
- **Rollback.** Stop the project, restore the copy of `data/`, and start the previous image. An older image started on a migrated database still runs but ignores the model.
- **Nothing to change on the NAS.** Same image, no new service or variable, and both compose files and `.env` are unchanged. It works with or without RAWG and IGDB.

### Upgrade note (0.12.0)

- **Xbox and Sega added**, for games and consoles: Xbox, Xbox 360, Xbox One, Xbox Series X|S, Master System, Mega Drive, Mega-CD, 32X, Saturn, Dreamcast and Game Gear. Each has console models in the **Model** list.
- **No migration, no new variable.** Existing games and consoles are never rewritten.
- **Existing Xbox entries.** Entries typed `Xbox`, `Xbox 360` or `Xbox One` become listed values automatically and link to consoles with the same platform. Other spellings (`Xbox Series X`, `Genesis`, ...) stay as typed (kept as a separate first option in the Platform list, marked "(current)" for consoles) until you pick the new label (for example `Xbox Series X|S` or `Mega Drive`) in **Edit**.
- **Nothing to change on the NAS.** Same image, both compose files and `.env` unchanged. Backing up `data/` first is still a good habit ([section 5](#5-backing-up)).

## 17. Steam and the virtual collection

Use **Virtual collection** (`/virtual`) for Steam titles. A physical box, a wishlist entry and a Steam license for the same title can coexist. Each keeps its own rating, status and notes. Steam never contributes to physical collection counts, console counts, Now playing, physical exports or financial estimates. Upgrading keeps every existing entry in place, including games previously entered with a digital format.

### Connect one account

1. Set `STEAM_API_KEY` in the server environment or the stack's environment variables and recreate the app container. Obtain the key through [Steam Web API](https://steamcommunity.com/dev/apikey). Keep it out of the browser and repository. Use the existing app password when sharing access. Like the rest of the app, everyone with access shares this library.
2. Open **Settings → Steam**, enter the 17-digit SteamID64 and select **Test and save**. No Steam password is needed. The test reads the game count without importing. If access fails, check the key, ID and visibility of Game details to that key. The server treats an incomplete response as an error. A linked library with games or exclusions cannot switch accounts.
3. In **Virtual collection**, choose whether to include free games you have played. After the first import, open **Steam** in the page header for import, sync, playtime totals and history. Select **Import from Steam** to review games, including those not installed locally. A new preview replaces the previous one and expires after 30 minutes. Use one tab at a time.
4. Choose **Import**, **Skip once** or **Exclude**. Bulk actions affect every matching search result, including rows beyond the visible page. Cancelling leaves the library and exclusions unchanged. Confirm to import. **Sync history** shows the last 50 operations and lets you allow an excluded game again.

### Covers and personal details

With [IGDB configured](#igdb-images), the server looks up [external games](https://api-docs.igdb.com/#external-game) by Steam AppID. A unique AppID match is preselected. For missing AppIDs, the server searches for the full PC title including edition names. Select **Needs review** to check suggestions. Choose a match, search the PC catalogue manually or select **Steam only**. The progress bar shows how many games have been checked in each pass. IGDB is optional. During outages you can import and add artwork later from the virtual game page. Images load from IGDB when displayed. Missing images use the same placeholder as the physical collection.

Both collections use the same shelf, list and game page design. Virtual games carry a Steam badge. Combine **Store** with title, platform, genre and status. You can sort by Steam playtime or date imported. Open a game to zoom its cover, update its status, favorite, rating and notes, or follow its Steam link. The virtual copy has its own fields and no physical purchase, photo or wishlist actions. **Delete** removes that virtual copy and its personal data after confirmation and excludes its AppID. Allowing import again restores eligibility only.

### Synchronization

**Sync Steam** previews new games and refreshes playtime for existing ones on confirmation. The server reads [GetOwnedGames](https://partner.steamgames.com/doc/webapi/IPlayerService#GetOwnedGames) and replaces known totals in minutes. Hidden or missing time preserves the last value. Only a reported zero counts as never played. Missing games stay in the local library. Repeating an import skips existing AppIDs. The report lists duplicates, exclusions and errors. If an individual write fails, **Retry failed games** repeats only the failed operations with your original choices. **Finish** keeps successful changes. A retry expires with the original 30-minute preview or when the server restarts. If the connection drops, refresh the library and check **Sync history** before starting again. A new import skips previous successes. Invalid source rows require a fresh Steam read. A partial sync leaves the previous success date unchanged.

### Virtual statistics

**Statistics** opens the physical collection by default. Switch to **Virtual collection** or bookmark `/stats?collection=virtual`. The two views keep independent totals, statuses, ratings and playtimes. A store selector appears when multiple stores are present. An identical title or ID in the physical collection has no effect on a virtual chart. There is no combined total.

The virtual view counts each imported license once per store and external ID. Total and average playtime use known durations, including zero. Unknown durations are shown separately. Completed includes Completed, 100% Completed and Replaying. Both completion and never-played percentages use all virtual games in scope. Only a recorded zero counts as never played.

Select a status in the ring, legend or table, a playtime range, a genre in either chart, or a rating in the chart or table to open the matching games in **Virtual collection**. Non-empty rows have keyboard links. Use Tab and Enter, click or tap. Remove individual filters using their chips or choose **Clear all**. **Not set** means no progress has been chosen, independent of playtime.

**Most played** offers the top 5, 10 or 20 games with a positive duration. Rankings and highlights link to the virtual copy by store and external ID. **Back to statistics** and browser Back restore the store, period, ranking size, expanded genres, open tables and scroll position. A bookmark to a filtered list such as `/virtual?store=Steam&rating=8` also works after reloading. The physical collection ignores the virtual rating, playtime and untagged parameters.

**Playtime distribution** groups games by zero minutes, under one hour, 1 to under 10 hours, 10 to under 50 hours, 50 through 100 hours, and over 100 hours. Unknown times have a separate row. Percentages include all games in the selected store or across all virtual stores.

**Genres** ranks tagged games by count and by cumulative playtime. Expand either ranking with **Show all genres**. Each license counts once in each distinct genre. A multi-genre game can contribute to several bars, so adding them can exceed the library total. The report and the shelf ignore leading and trailing spaces, case and differences in Unicode composition when grouping tags. Choose **View games without a genre** to inspect missing tags in the selected store. The link appears only when there are matches. Selecting a genre removes the missing-genre filter. No metadata lookup is triggered.

**Rating distribution** uses personal virtual scores from 1 to 10. The average is the sum of scores divided by the number of rated copies. Rating coverage divides that count by all copies in scope. **Collection highlights** links to the most played and highest rated virtual games. Ties are resolved by title, external ID and store. Backlog and 100% completion use explicit statuses. Library played is the share of all virtual games with positive recorded playtime, including games with unknown time in the denominator.

Successful imports and manual or scheduled syncs record each reported cumulative playtime at its UTC observation time. For existing games the first known reading after upgrade establishes the baseline. A missing duration preserves the last known total without creating a sample. Removing a virtual copy also removes its samples. These readings cannot reconstruct individual sessions.

### Virtual activity

In **Statistics → Virtual collection**, Activity opens on the current month. Weeks start on Monday. Weeks, months and years use the browser's local time zone. The calendar and the top five use the same store filter and the same changes in cumulative playtime for currently owned virtual games. A first reading or a decrease sets a new baseline. Equal readings measure zero. A day without comparable readings has no measured duration. The period total sums nonnegative differences between consecutive samples for each game. For example, 120 → 165 → 165 → 30 → 50 minutes adds 45, then zero, skips the correction and adds 20, for 65 minutes in total.

The full increase is assigned to the date of the **ending reading**, even across a week, month or year boundary. The report flags intervals starting before the period. Select a day by touch or with the arrow keys to see both timestamps. Minutes are never spread across days or interpreted as exact play sessions.

Library size starts with a per-store inventory at upgrade (migration 12). Only actual additions to the collection, removals and reimports change it. These dates do not indicate purchases. Removing a game preserves the aggregate inventory history. The chart and table show daily counts for weeks and months, monthly counts for years and the latest available count for the current day or month. Physical copies and manually entered physical playtime are excluded throughout.

The [virtual statistics test report](qa/virtual-stats.md) describes the simulated tablet checks, performance measurements and steps to reproduce them. The [acceptance audit for epic #188](qa/audit-188.md) maps all 67 criteria to the corresponding checks.

### Automatic sync

Automatic sync starts **off**. In Settings choose every six hours, daily or weekly. The running server checks once a minute, deferring while a preview is active. Scheduled runs add all eligible titles, including games skipped once. Exclude games you never want added. **Pause automatic sync** works even if Steam is offline. With Steam unavailable, previously imported games stay readable and editable.

See the [Steam QA results](docs/qa/steam-integration.md) and [criterion-by-criterion audit in French](docs/qa/steam-audit.md).

## 18. Install Atlas and browse offline

1. Open the production build at the root of your [HTTPS address](#6-reverse-proxy--https-optional). Use a certificate trusted by your device. Plain HTTP on a LAN IP works for online browsing only. Local development can use `localhost`.
2. On iPhone or iPad, use Safari’s **Share → Add to Home Screen**, then choose **Open as Web App** when offered. Launch Atlas from the new icon. On desktop and Android, use the browser’s install command if available.
3. While connected to the NAS, sign in if prompted and open **Settings → Offline & sync → Make available offline**. Do this in the installed app on each trusted device. Wait for **Last sync** and check the thumbnail count before leaving home.
4. Test with airplane mode. Reopen Atlas, search a title or note, and open a game. **Offline** indicates a read-only copy. When you return, Atlas checks the server automatically. **Sync now** refreshes the copy manually.

The copy includes physical and digital games, consoles, wishlist items and statistics. Virtual activity covers the month of the last sync. Atlas downloads small cover and logo previews when possible. A missing image does not prevent browsing. Personal photos, original artwork and API keys are excluded from the offline database. Editing, imports, external lookups and Steam sync require the server.

**Use a trusted device.** Anyone with access to this browser profile can read the saved collection offline, including notes, purchase prices and serial numbers. A password change on the NAS cannot remotely erase a disconnected device. Signing out or receiving an expired session clears the copy. **Clear offline data** removes it even when disconnected and leaves the server untouched. The browser may reclaim local storage. Keep backing up the NAS.

If Atlas offers an update, finish editing before choosing **Reload**. The app can also update after all open Atlas windows are closed.
