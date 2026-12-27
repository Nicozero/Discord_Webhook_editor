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
