# Architecture and operations

## Overview

The project has three runtime pieces:

1. **Browser application** — `Webhook.html` is the Discord-style UI.
2. **Cloudflare Worker** — `worker.js` serves the UI, protects the site, synchronizes browser data, and exposes the scheduling API.
3. **Cloudflare D1** — stores the HTML app, shared UI data, login throttling state, and scheduled jobs.

GitHub Actions deploys the Worker code and configuration. It does not currently publish the HTML file into D1.

## Request flow

### Website

- `GET /` checks that `PASS` is configured, then requires a valid signed session cookie.
- If the D1 `kv` table has no `app` row, the Worker displays the **Upload Webhook.html** page.
- If `app` exists, the Worker returns its stored HTML and injects a small client bootstrap script before the app's own code.
- `POST /login` validates the submitted password and sets a signed, HttpOnly, Secure, SameSite=Strict cookie with a 30-day lifetime.
- `GET /logout` redirects to the login screen and expires the session cookie.

### Shared browser data

After the app loads, the injected client calls `GET /sync` to retrieve the shared data version and stored state. It periodically posts changes to `POST /sync`.

The sync API uses a version number to detect concurrent edits. A stale version receives HTTP 409; the client displays a warning and asks the user to reload.

The client keeps selected local-only preferences on the device. Shared app data is stored in the D1 `kv` row named `data`.

### Scheduler API

The app calls `/jobs` with a bearer header. The Worker accepts either the configured `KEY` bearer secret or a valid signed browser session.

| Method | Path | Behavior |
| --- | --- | --- |
| `GET` | `/jobs` | List scheduled jobs. |
| `POST` | `/jobs` | Validate and create a scheduled job. |
| `DELETE` | `/jobs?id=...` | Cancel a job by ID. |
| `OPTIONS` | `/jobs` | CORS preflight response. |

Create-job request shape:

```json
{
  "at": 1893456000000,
  "url": "https://discord.com/api/webhooks/WEBHOOK_ID/WEBHOOK_TOKEN",
  "payload": {
    "content": "Hello later"
  }
}
```

Validation requires a recognized Discord webhook URL, a finite timestamp, and a non-empty payload. The timestamp is milliseconds since the Unix epoch.

The API returns JSON. Authentication failures return HTTP 401. Invalid job input returns HTTP 400.

## D1 data model

The Worker creates tables as needed.

### `kv`

| Column | Meaning |
| --- | --- |
| `k` | Primary key identifying a stored value. |
| `v` | Integer version. |
| `val` | Stored text value. |

Known keys:

- `app` — complete HTML source used to render the browser application.
- `data` — shared browser state and message history, serialized as JSON.
- `fails` — failed-login counter and its timestamp.

### `jobs`

| Column | Meaning |
| --- | --- |
| `id` | Unique job ID. |
| `at` | Scheduled delivery time in milliseconds. |
| `url` | Discord webhook URL. |
| `body` | JSON payload to send. |

## Scheduled delivery

The Cron Trigger runs every minute. On each invocation the Worker:

1. Creates the jobs table if it does not exist.
2. Claims up to 20 due jobs by deleting them with a `RETURNING` query.
3. Sends each claimed payload to its Discord webhook.
4. Re-inserts a job when Discord returns HTTP 429 or a 5xx response.

Other non-success HTTP responses are logged and are not retried. Network exceptions are logged; the current implementation does not reinsert a job after a network exception.

Because due jobs are claimed before network delivery, a process interruption after the delete and before the send can lose a claimed job. Review this behavior before relying on the scheduler for critical notifications.

## Configuration and secrets

| Name | Where | Purpose |
| --- | --- | --- |
| `DB` | Wrangler D1 binding | Access to `discord-scheduler`. |
| `PASS` | Worker secret | Website login password. |
| `KEY` | Worker secret | Bearer credential for API clients. |
| `CLOUDFLARE_API_TOKEN` | GitHub Actions repository secret | Lets the deployment workflow publish the Worker. |

Never commit secret values. If a secret is exposed, rotate it in Cloudflare and update any dependent clients or GitHub secret.

## Deployment and HTML publishing

### Worker deployment

Push a change to `worker.js`, `wrangler.toml`, or the deployment workflow on `main`, or manually run the GitHub Actions workflow.

### Browser app publishing

The app HTML is a D1 value, not a static asset bundled by Wrangler. Updating `Webhook.html` in GitHub alone does not change the live UI.

To publish an HTML update, write the complete contents of `Webhook.html` into the D1 `kv` row with key `app`. Preserve the other `kv` rows, especially `data`, which contains shared application state. Verify the website after publishing.

Do not delete the `app` row as a troubleshooting shortcut: doing so intentionally returns the Worker to the upload screen.

## Troubleshooting

### The website says “Upload Webhook.html”

The Worker could not find the `app` row in the D1 `kv` table. Confirm that the correct D1 database is bound as `DB` and that `kv` contains a non-empty `app` value.

### The website says PASS is not configured

Set the Worker secret named `PASS`.

### Login fails

Check that the entered password matches the current `PASS` secret. The Worker rate-limits repeated failed attempts using the `fails` key; after the limit is reached, wait for the cooldown or reset the failed-login counter in D1 after verifying the cause.

### GitHub Actions fails to deploy

Check that the repository secret `CLOUDFLARE_API_TOKEN` exists, is valid, and has permission to deploy Workers in the configured Cloudflare account. Inspect the failed job logs in the Actions tab.

### The scheduled job is not sent

Check that the Cron Trigger is active, the job timestamp is in the past, the webhook URL is valid, and the Discord endpoint accepts the payload. Inspect Worker logs for rejected responses or network errors.

## Security notes

- Treat Discord webhook URLs as credentials: anyone holding the URL and token can post to that webhook.
- Keep `PASS`, `KEY`, and `CLOUDFLARE_API_TOKEN` private.
- The Worker currently returns permissive CORS headers for its JSON API. Authentication is still required for protected operations; consider restricting CORS origins if the API is used by other websites.
- The browser app stores some preferences locally. Shared settings/history are synchronized through D1.
- The login cookie is signed with HMAC using the concatenation of `PASS` and `KEY`. Rotating either secret invalidates existing signed sessions.
