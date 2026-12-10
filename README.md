# Priority Calendar

A calendar you scroll down through, made for phones. Each day shows what is due and up to two priorities. It started as a plain-text planning file. This app keeps that file's layout: every day has the same height, so the space between two dates on screen shows how far apart they really are. Pinch to zoom out and see the coming weeks at a glance.

**Live:** https://prioritycalendar.andreumoran.dev

<p align="center">
  <img src="docs/images/screenshot-light.png" alt="Priority Calendar in light theme: a list of days, each with due items in yellow and priorities in blue" width="260">
  <img src="docs/images/screenshot-dark.png" alt="The same calendar in dark theme" width="260">
  <img src="docs/images/screenshot-zoomed-out.png" alt="The calendar zoomed out, showing about three weeks at once" width="260">
</p>

The app works with no account: entries stay in your browser. Accounts, which add sync between devices, are invite-only for now. If you would like one, write to andreu@andreumoran.dev.

## Why priorities

The design is inspired by the book *Make Time* by Jake Knapp and John Zeratsky. They argue that each day should have one main focus, chosen on purpose, rather than a long to-do list. The English edition calls it the *Highlight*; I read the Spanish one, where it is the *prioridad*, which is where this app gets its name. Priority Calendar adapts that idea to two priorities a day: what is due can pile up, but each day has room for only two priorities, and they sit right beside what is due.

## Features

- **Scrolling timeline:** an endless list of days that grows as you scroll, with today highlighted and a **Today** button to jump back. Pinch (or Ctrl + scroll wheel) zooms the whole timeline in and out.
- **Due items and priorities:** tap a day to edit it. A day can hold any number of due items but at most two priorities, adapted from *Make Time*.
- **Works offline and can be installed:** you can install it like an app on your phone or computer. After one visit it opens with no connection, and updates download quietly in the background.
- **Sync across devices:** sign in with a passkey, or with a one-time code sent by email to recover your account. Changes sync in the background; the browser keeps the main copy, so the app never waits for the network.
- **Account safety:** a list of your passkeys with when each was last used, a button to sign out every other device, and an email alert whenever a passkey is added, the account is recovered or an agent token is created.
- **AI agent access (MCP):** a built-in [Model Context Protocol](https://modelcontextprotocol.io) server lets your own AI agents (Claude Code, for example) read and plan your days, using tokens you can revoke at any time.
- **Light and dark themes**, and a design that works with keyboards and screen readers.

### Connecting an AI agent

Signed-in users can create a token in **Settings → Agent access** (read only, or read and write). The token is shown once; only its hash is stored. Then add the server to your MCP client, for example Claude Code:

```bash
claude mcp add --transport http priority-calendar https://prioritycalendar.andreumoran.dev/mcp --header "Authorization: Bearer <token>"
```

Tools: `get_day` and `list_entries` work with any token. `add_due_item`, `remove_due_item`, `set_priorities`, `clear_day` and `update_days` need a read-and-write token. `update_days` can plan up to 31 days in one call. Anything an agent reads is sent to that agent's model provider.

## How it works

```
  Browser (React PWA)                         Cloudflare
+-----------------------------+            +----------------------------------+
|  Timeline / Day editor      |            |  Worker                          |
|          |                  |  /api/*    |   +-- auth: passkeys, email codes|
|          v                  | ---------> |   |   sessions, rate limits      |
|  IndexedDB (source of truth)|            |   +-- sync: push / pull days     |
|          ^                  |            |   +-- account, alerts (SMTP2GO)  |
|  Sync engine (background)   |            |   |                              |
|  Service worker (offline)   |            |   +-- /mcp  <--- AI agents       |
+-----------------------------+            |         (bearer tokens)          |
                                           |              |                   |
                                           |              v                   |
                                           |   D1 (SQLite): accounts, days    |
                                           |   Static Assets: the built app   |
                                           +----------------------------------+
```

- **Local-first.** Every edit is written to IndexedDB right away and the screen updates from there. When you are signed in, a sync engine sends your changes and pulls changes from other devices: when the app opens, when it regains focus, when the connection returns, and after each edit. When two devices edit the same day, the newer edit wins. A cleared day syncs as a deletion.
- **One Worker serves everything.** The built app is served as static assets from the same Worker that handles `/api/*` and `/mcp`, backed by a Cloudflare D1 database.
- **The MCP server** uses the same data and the same limits as the app. Agent edits reach your devices through normal sync.

## Engineering highlights

- **Passwordless auth, built from scratch:** WebAuthn passkeys ([SimpleWebAuthn](https://simplewebauthn.dev)), email one-time codes for sign-up and recovery, sessions in HttpOnly cookies with only hashed tokens stored, and CSRF protection through an origin allowlist plus a custom header.
- **Abuse limits:** atomic rate limits in D1 for each email address and IP, a cap on wrong code attempts, a lockout after too many failures, and invite-only sign-ups that answer the same way whether or not an address is on the list.
- **Security headers:** a strict Content-Security-Policy (no inline scripts except one, allowed by its hash), HSTS, `frame-ancestors 'none'`, and CI actions pinned to commit SHAs and kept up to date by Dependabot.
- **Accessibility:** native `<dialog>` with focus restore, a spoken summary for each day, and [axe-core](https://github.com/dequelabs/axe-core) checks in the test suite. See [docs/accessibility-checklist.md](docs/accessibility-checklist.md).
- **Tests:** about 300 tests with Vitest and Testing Library, covering the UI, the sync engine and the Worker. Worker tests run against an in-memory SQLite stand-in for D1.
- **CI/CD:** every pull request runs tests, a build and a Wrangler dry run. Merging to `main` applies database migrations and deploys.

## How it was made

I built this project with [Claude Code](https://claude.com/claude-code), using a spec-driven workflow with [OpenSpec](https://github.com/Fission-AI/OpenSpec). Each feature started as a written proposal, which became a design and a task list. Claude Code implemented the tasks, I tested the result on my own devices, and the change was archived into the living specs. Each cycle ran on its own branch and reached `main` through a pull request.

- [`openspec/specs/`](openspec/specs/): what the app does today, as requirements and scenarios (timeline, planning, sync, accounts, agent access, accessibility and more).
- [`openspec/changes/archive/`](openspec/changes/archive/): every change so far, each with its proposal, design, tasks and spec changes. This is the project's history, in the order it was built.

My part was the product: deciding what to build and what to leave out, reviewing every plan, catching what didn't feel right on a real phone, and choosing the security and privacy trade-offs.

## Tech stack

React 19, TypeScript, Vite, vite-plugin-pwa · Cloudflare Workers, Static Assets, D1 · SimpleWebAuthn · MCP TypeScript SDK, Zod · SMTP2GO · Vitest, Testing Library, axe-core · GitHub Actions

## Run it locally

You need Node.js 24 or later.

```bash
npm install
npm run dev        # front end only, on http://localhost:5173 (entries stay in the browser)
npm test
```

To run the full app with accounts and sync on your machine, see [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md). To deploy your own copy, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## License

[MIT](LICENSE) © Andreu Moran
