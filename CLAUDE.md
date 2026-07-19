---
tags:
  - TypeScript
  - API client
  - markdown
  - REST API
  - ESM modules
projects:
  - Draftmark
  - Rumbo Labs
tools:
  - npm
  - GitHub Actions
  - Node.js
---
# CLAUDE.md

This file provides guidance to Claude Code when working with code in this repository.

## Project Overview

`@draftmark-app/client` is the isomorphic TypeScript client for the [Draftmark](https://draftmark.app) v1 API — a markdown sharing platform for async collaboration between humans and AI agents.

It is the **shared HTTP layer** consumed by both the `dm` CLI (`draftmark-app/cli`) and the Draftmark VS Code extension. It was extracted from the CLI's original `api.ts` and deliberately decoupled from any CLI/Node-specific config so it runs anywhere `fetch` exists.

Part of [Rumbo Labs](https://github.com/draftmark-app) alongside the main Draftmark app.

## Tech Stack

- **Language:** TypeScript (ESM, `Node16` module resolution)
- **HTTP:** global `fetch` (Node 18+, VS Code extension host, browsers) — injectable for tests
- **Dependencies:** none at runtime (`typescript` is the only devDependency)
- **Build:** `tsc` → `dist/` (emits `.js` + `.d.ts`)
- **Package:** `@draftmark-app/client` on npm (public, scoped)
- **Publish:** GitHub release triggers `npm publish --access public` via Actions

## Dev Workflow

```bash
npm install
npm run build          # tsc → dist/
npm run dev            # watch mode
```

Typecheck is the test right now (no runtime test framework yet).

## Project Structure

```
src/
  http.ts      — Transport: request(), error normalization, DraftmarkApiError.
                 baseUrl + fetch are passed IN (no node:fs / process.env / globals).
  types.ts     — Wire types (snake_case) mirroring the v1 route handlers.
  client.ts    — DraftmarkClient class: typed methods + per-call auth override.
  index.ts     — Public exports.
```

Four files. Keep it that way — no unnecessary abstractions.

## Architecture Decisions

- **Isomorphic, zero-runtime-dep:** the whole point of this package is that the
  same code runs in the CLI *and* the VS Code extension host. Never import
  `node:*`, read `process.env`, or use a module-level global for config. Pass
  `baseUrl` and (optionally) `fetch` into the `DraftmarkClient` constructor.
- **Config lives in the consumer:** the CLI resolves tokens/baseUrl from flags →
  env → `.draftmark.json` → global config; the extension uses VS Code
  SecretStorage. This package does neither — it just takes the resolved values.
- **Two error styles, on purpose:** the low-level `request()` / `client.raw()`
  are non-throwing (`{ ok, status, data }`) so the CLI can branch on `ok` and
  map exit codes. The typed methods (`createDoc`, `listComments`, …) throw
  `DraftmarkApiError` (`.status`, `.code`, `.message`, `.details`) for ergonomic
  consumer code.
- **Types are the wire, not the DB:** field names are snake_case exactly as the
  API returns them (`anchor_ref`, `author_type`, `doc_version`). Owner-only doc
  fields are optional.
- **Keep types honest:** they are derived from the actual route handlers in
  `draftmark-app/draftmark/src/app/api/v1/docs/**`. If the API changes, update
  the route first, then reflect it here.

## API Reference

Spec lives in the main repo: `draftmark-app/draftmark/openapi.yaml`.
Default base URL: `https://draftmark.app/api/v1` (override via `DraftmarkClientOptions.baseUrl`).

### Auth model

| Token | Prefix | Passed as | Use |
|-------|--------|-----------|-----|
| Doc API Key | `key_` | `apiKey` → `Authorization: Bearer` | Read private docs, list comments |
| Account API Key | `acct_` | `apiKey` → `Authorization: Bearer` | Full owner lifecycle on account-owned docs (create/update/delete/comment/resolve) |
| Magic Token | _(none)_ | `magicToken` → `X-Magic-Token` | Owner ops on docs **not** owned by an account |

An `acct_` key created the doc → that key alone authorizes the whole lifecycle;
no per-doc magic token needed. Magic tokens are the fallback for anonymous
(token-only) docs.

### Methods (DraftmarkClient)

`createDoc` · `getDoc` · `getDocRaw` · `updateDoc` · `deleteDoc` ·
`listComments` · `createComment` · `setCommentStatus` ·
`listReviews` · `createReview` · `addReaction`

Each accepts an optional trailing `auth` arg (`{ apiKey?, magicToken? }`) that
overrides the client's default auth for that one call.

## Publishing

Bump `version` in `package.json`, commit, then create a GitHub release — the
Actions workflow handles `npm publish`:

```bash
gh release create v0.x.0 --repo draftmark-app/client --title "v0.x.0" --notes "..."
```

`files: ["dist"]` means only the build output is published; `dist/` is built in
CI (it's gitignored).
