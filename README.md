# Sheet Set

Sheet Set is a roofing job workspace. The first web increment creates draft jobs, keeps each customer and property linked to its job, and lets the operator search and reopen saved work by customer name or property address.

## Run locally

Requires Node.js 22.18 or later.

```sh
npm ci
npm run dev
```

Open the localhost address printed by Vite. The browser stores jobs and pending create mutations in IndexedDB. A loaded app can save without network access, and a saved job survives a reload when the app is available again at the same origin. This increment has no login, server sync, offline app-shell loading, or native builds. Use test records for development.

## Boundaries

- `packages/jobs` owns the platform-independent job input validation, linked records, versioned create mutation and search.
- `apps/web` renders the workspace and adapts storage to IndexedDB. The customer, property, job and pending create mutation commit in one transaction. Future clients can reuse the domain package with a platform-specific storage adapter.

## Verify

```sh
npm test
npm run build
npx playwright install chromium
npm run test:browser
```
