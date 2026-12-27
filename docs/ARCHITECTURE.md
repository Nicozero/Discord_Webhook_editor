# Frontend-only architecture

## Overview

This repository is a static browser application.

- `index.html` contains the interface and application JavaScript.
- GitHub Pages serves the static page.
- The browser stores local preferences and history in `localStorage`.
- Browser requests go directly to Discord's webhook and API endpoints.

There is no application backend.

## Data storage

The browser stores webhook entries, UI preferences, drafts, templates, cached metadata and recent-message history locally. This data is scoped to the browser profile and does not synchronize across devices.

Use the application's backup export before clearing browser storage or moving to another browser.

## Discord token handling

The optional server emoji/sticker loader supports both bot-token and user-token modes. The token and authorization header are held only in page memory; they are not included in the persisted application state or webhook backup. **Forget token** clears the active credentials and the in-memory server list. A successful connection replaces the active session only after identity and server-list requests both succeed.

Bot tokens are the supported bot integration method and can access only servers the bot has joined. User-token mode is retained for compatibility, but Discord does not support automating normal user accounts as bots; using a user token may put the account at risk. Prefer a bot token when possible.

Discord REST requests use a 20-second timeout and at most three retries after rate-limit responses. This prevents an indefinitely recurring 429 response from keeping a request alive forever.

Webhook URLs contain posting credentials. Treat them as secrets and keep exported backups private.

## Features not provided

The frontend-only version does not provide:

- Cross-device or shared synchronization.
- Password-protected site access.
- Server-side API endpoints.
- Background scheduled message delivery after the page is closed.
- Server-side storage of webhook credentials.

## Deployment

GitHub Actions publishes the repository root to GitHub Pages. The entry point is `index.html`.

No Cloudflare Worker, D1 binding, Cron Trigger, or Cloudflare secret is required.
