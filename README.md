# Discord Webhook Editor

A browser-only Discord webhook editor. The complete app is a static HTML page; there is no application backend.

**Live app:** https://nicozero.github.io/Discord_Webhook_editor/
**Repository:** https://github.com/Nicozero/Discord_Webhook_editor

## Features

- Send Discord webhook messages directly from the browser.
- Rich message composition, embeds, components, polls and file attachments.
- Manage multiple webhooks, names and avatars, with search by channel, server, name or URL.
- Edit or delete messages sent during previous sessions when Discord still permits it.
- Templates, drafts, webhook backups, and recent-message history.
- Emoji and sticker tools.

## Architecture

- `src/template.html`, `src/styles.css`, and ordered `src/js/` files are the development sources.
- `npm run build` assembles those sources into the single-file production `index.html`.
- `index.html` remains the complete standalone application deployed to GitHub Pages.
- GitHub Pages hosts the static file.
- Browser `localStorage` stores app preferences, webhook entries, drafts, templates and local message history.
- The browser sends requests directly to Discord.

There is no Cloudflare Worker, D1 database, login service, shared synchronization API, or background scheduler.

## Data and privacy

- Browser data is local to the browser profile and device; it does not sync between devices.
- Export a backup before clearing browser data or changing browsers.
- Discord webhook URLs contain credentials. Anyone with a webhook URL can post to that webhook. Keep backups private and avoid using shared or untrusted devices.
- Discord tokens entered for optional server emoji/sticker loading are kept in memory by the page only. They are not written to localStorage, drafts, or exported backups; use **Forget token** to clear the active in-memory credentials.
- Both bot-token and user-token connection modes are retained. Bot tokens are the supported integration model and can access only servers the bot has joined. User-token mode is a compatibility feature for loading account-visible server metadata; Discord does not support automating normal user accounts as bots, so using a user token may risk the account. Never share a token or paste it into an untrusted page.
- API requests have a 20-second timeout and bounded rate-limit retries so a persistent 429 response cannot cause an endless retry loop.
- Static hosting does not provide a secure server-side secret store.

## Scheduling

Background scheduled delivery is not available in this frontend-only edition. A browser page cannot reliably deliver messages after it is closed.

## Deploy

GitHub Pages is configured to deploy the repository root from the `main` branch. Changes to `index.html` are published by the GitHub Pages workflow.

If Pages has not been enabled for this repository yet, open **Settings → Pages**, select **GitHub Actions** as the build and deployment source, and rerun the workflow.

## Local use

Open `index.html` in a modern browser. Some browser APIs and Discord cross-origin requests may behave differently when opened as a local file; use the hosted GitHub Pages site for normal use.
