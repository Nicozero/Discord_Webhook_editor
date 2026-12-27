# Discord Webhook Sender

A self-hosted Discord webhook sender with a browser-based interface and a Cloudflare Worker scheduler.

**Live app:** https://discord_webhook.nicozeronico.workers.dev  
**Repository:** https://github.com/Nicozero/Discord_Webhook_editor

## What it does

- Sends messages through Discord webhooks from the browser interface.
- Supports message content and the richer payload options implemented by the web app, including embeds, components, polls, and file attachments for immediate sends.
- Stores app data and shared message history/settings in Cloudflare D1.
- Schedules text/payload webhook deliveries using a one-minute Cron Trigger.
- Provides a password-protected web interface and authenticated scheduler endpoints.

Scheduled messages currently do not support file attachments; the interface checks this before scheduling.

## Repository layout

| Path | Purpose |
| --- | --- |
| `Webhook.html` | Complete browser application. |
| `worker.js` | Cloudflare Worker: login, app serving, shared sync, scheduler API, and Cron delivery. |
| `wrangler.toml` | Worker name, entry point, D1 binding, and Cron configuration. |
| `.github/workflows/deploy.yml` | GitHub Actions deployment workflow. |
| `docs/ARCHITECTURE.md` | Runtime architecture, routes, data storage, and operational notes. |

## Important: the HTML app is stored in D1

The Worker does **not** serve `Webhook.html` directly from the Git repository. It reads the HTML from the D1 `kv` table, where the row key is `app`.

That is why a successful Worker deployment alone does not publish HTML changes. When updating the interface, update the `app` value in D1 as a separate release step. The current live app was initialized from the repository's `Webhook.html`.

Do not delete the D1 `app` row unless you intend to make the upload screen appear again.

## Cloudflare configuration

The Worker is named `discord_webhook` and uses:

- D1 binding: `DB`
- D1 database: `discord-scheduler`
- Cron: `* * * * *` (every minute)
- Worker secrets:
  - `PASS`: password used to log in to the web interface.
  - `KEY`: API bearer key used by external clients calling the scheduler API.

Set secrets with Wrangler or the Cloudflare dashboard. Never commit secret values to this repository.

Example Wrangler commands (run from the repository root):

```sh
npx wrangler secret put PASS
npx wrangler secret put KEY
npx wrangler deploy
```

The D1 binding and Cron Trigger are defined in `wrangler.toml`.

## GitHub Actions deployment

The workflow in `.github/workflows/deploy.yml` deploys the Worker when changes are pushed to `main` that touch:

- `worker.js`
- `wrangler.toml`
- `.github/workflows/deploy.yml`

It can also be started manually with **Actions → Deploy Discord Webhook Worker → Run workflow**.

Configure this repository secret:

| Secret | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare API token authorized to deploy Workers for the target account. |

The account ID is configured in the workflow. The token should be scoped to the minimum permissions required for Worker deployment. Do not put the token in source files, commit messages, or chat.

**A green workflow run confirms a Worker deployment, not an update to the HTML stored in D1.** See [Architecture and operations](docs/ARCHITECTURE.md) for details.

## Use the scheduler API

The browser app uses the Worker's `/jobs` endpoint. External integrations can use the same endpoint with the `KEY` secret:

```sh
curl https://discord_webhook.nicozeronico.workers.dev/jobs \
  -H "Authorization: Bearer $KEY"
```

Create a scheduled job:

```sh
curl -X POST https://discord_webhook.nicozeronico.workers.dev/jobs \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "at": 1893456000000,
    "url": "https://discord.com/api/webhooks/WEBHOOK_ID/WEBHOOK_TOKEN",
    "payload": {"content": "Hello later"}
  }'
```

- `at` is a Unix timestamp in **milliseconds**.
- `url` must be a Discord or Discord-app webhook URL accepted by the Worker.
- `payload` is the JSON body to send to Discord.

List jobs with `GET /jobs`. Cancel one with `DELETE /jobs?id=JOB_ID`. Keep the bearer key private. The example timestamp is illustrative; replace it with a future timestamp.

## Local development

Install Wrangler and authenticate with a Cloudflare account that has access to the configured Worker and D1 database:

```sh
npm install --save-dev wrangler
npx wrangler dev
```

The Worker expects the configured D1 binding and the `PASS` and `KEY` secrets. For local development, configure local secrets without committing them.

## Further documentation

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for request routing, authentication, D1 tables, scheduler behavior, and troubleshooting.
