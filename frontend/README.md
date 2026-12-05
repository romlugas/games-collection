# Games Collection — frontend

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
