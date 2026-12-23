# Atlas — frontend

React + Vite + TypeScript SPA. Built into `dist/`, which the backend serves at `/`.
It talks to the backend only through relative `/api` and `/covers` URLs, and it holds no API keys.

```sh
npm install
npm run dev        # http://localhost:5173, proxies /api and /covers → http://localhost:8080
npm run build      # type-check + production build → dist/
```

Without a backend you can use the bundled mock of the v1 API contract (in-memory, no dependencies):

```sh
npm run build && MOCK_PORT=8099 node mock-server.mjs   # add --no-metadata to simulate a missing RAWG key; --no-igdb a missing IGDB pair; --no-consoles starts without consoles (first-run state)
```

Filter, sort, view and the open game are all kept in the URL query string, so views can be bookmarked and the back button works.

### Offline checks

The service worker runs in production builds. Use a dedicated loopback port for the mock so a cached production shell cannot shadow the Vite dev server. Set `MOCK_HOST=127.0.0.1` and `MOCK_PORT=5190`, then run `npm run mock`. Visit `http://127.0.0.1:5190/settings` and enable **Offline & sync**.

For browser regression checks, install dependencies in `frontend`, `backend` and `qa`, build both projects and run the following from the repository root with Chrome and Playwright WebKit available.

```sh
node qa/pwa.mjs
node qa/pwa.mjs --webkit
```

The tests use the production shell, Fastify, an in-memory SQLite fixture and an isolated browser context. Screenshots go to `qa/out/pwa`. Check installation from Safari, safe areas and a cold start in airplane mode separately on physical iOS devices.
