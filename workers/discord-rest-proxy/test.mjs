import assert from "node:assert/strict";
import worker from "./index.js";

const origin = "https://nicozero.github.io";
const token = "Bot test-token-that-is-never-logged";
const originalFetch = globalThis.fetch;
const calls = [];

try {
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify([{ id: "123" }]), {
      status: 200,
      headers: { "Content-Type": "application/json", "X-RateLimit-Remaining": "4", "CF-Ray": "test-ray" },
    });
  };

  const options = await worker.fetch(new Request(
    "https://proxy.example.workers.dev/api/v10/users/@me",
    { method: "OPTIONS", headers: { Origin: origin } },
  ));
  assert.equal(options.status, 204);
  assert.equal(options.headers.get("Access-Control-Allow-Origin"), origin);

  const foreign = await worker.fetch(new Request(
    "https://proxy.example.workers.dev/api/v10/users/@me",
    { headers: { Origin: "https://attacker.example" } },
  ));
  assert.equal(foreign.status, 403);

  const unknownRoute = await worker.fetch(new Request(
    "https://proxy.example.workers.dev/api/v10/unknown",
    { headers: { Origin: origin, Authorization: token } },
  ));
  assert.equal(unknownRoute.status, 404);
  assert.equal(calls.length, 0);

  const noAuth = await worker.fetch(new Request(
    "https://proxy.example.workers.dev/api/v10/users/@me",
    { headers: { Origin: origin } },
  ));
  assert.equal(noAuth.status, 401);
  assert.equal(calls.length, 0);

  const response = await worker.fetch(new Request(
    "https://proxy.example.workers.dev/api/v10/users/@me/guilds?limit=100",
    { headers: { Origin: origin, Authorization: token } },
  ));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(response.headers.get("X-RateLimit-Remaining"), "4");
  assert.equal(response.headers.get("X-Upstream-CF-Ray"), "test-ray");
  assert.match(response.headers.get("Access-Control-Expose-Headers"), /X-Upstream-CF-Ray/);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://discord.com/api/v10/users/@me/guilds?limit=100");
  assert.equal(calls[0].init.headers.get("Authorization"), token);
  assert.match(calls[0].init.headers.get("User-Agent"), /^DiscordBot \(/);

  const payload = JSON.stringify({ content: "proxy send test" });
  const postResponse = await worker.fetch(new Request(
    "https://proxy.example.workers.dev/api/v10/channels/12345678901234567/messages",
    {
      method: "POST",
      headers: {
        Origin: origin,
        Authorization: token,
        "Content-Type": "application/json",
      },
      body: payload,
    },
  ));
  assert.equal(postResponse.status, 200);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, "https://discord.com/api/v10/channels/12345678901234567/messages");
  assert.equal(calls[1].init.method, "POST");
  assert.equal(calls[1].init.headers.get("Content-Type"), "application/json");
  assert.equal(await new Response(calls[1].init.body).text(), payload);


  const memberResponse = await worker.fetch(new Request(
    "https://proxy.example.workers.dev/api/v10/guilds/12345678901234567/members/22345678901234567",
    { headers: { Origin: origin, Authorization: token } },
  ));
  assert.equal(memberResponse.status, 200);
  assert.equal(calls.length, 3);
  assert.equal(calls[2].url, "https://discord.com/api/v10/guilds/12345678901234567/members/22345678901234567");
  assert.equal(calls[2].init.headers.get("Authorization"), token);
  const userResponse = await worker.fetch(new Request(
    "https://proxy.example.workers.dev/api/v10/users/32345678901234567",
    { headers: { Origin: origin, Authorization: token } },
  ));
  assert.equal(userResponse.status, 200);
  assert.equal(calls.length, 4);
  assert.equal(calls[3].url, "https://discord.com/api/v10/users/32345678901234567");
  assert.equal(calls[3].init.headers.get("Authorization"), token);

  const searchResponse = await worker.fetch(new Request(
    "https://proxy.example.workers.dev/api/v10/guilds/12345678901234567/members/search?query=alice&limit=8",
    { headers: { Origin: origin, Authorization: token } },
  ));
  assert.equal(searchResponse.status, 200);
  assert.equal(calls.length, 5);
  assert.equal(calls[4].url, "https://discord.com/api/v10/guilds/12345678901234567/members/search?query=alice&limit=8");
  assert.equal(calls[4].init.headers.get("Authorization"), token);
  const channelListResponse = await worker.fetch(new Request(
    "https://proxy.example.workers.dev/api/v10/guilds/12345678901234567/channels",
    { headers: { Origin: origin, Authorization: token } },
  ));
  assert.equal(channelListResponse.status, 200);
  assert.equal(calls.length, 6);
  assert.equal(calls[5].url, "https://discord.com/api/v10/guilds/12345678901234567/channels");

  const webhookListResponse = await worker.fetch(new Request(
    "https://proxy.example.workers.dev/api/v10/guilds/12345678901234567/webhooks",
    { headers: { Origin: origin, Authorization: token } },
  ));
  assert.equal(webhookListResponse.status, 200);
  assert.equal(calls.length, 7);
  assert.equal(calls[6].url, "https://discord.com/api/v10/guilds/12345678901234567/webhooks");

  const webhookPayload = JSON.stringify({ name: "Webhook Editor" });
  const createWebhookResponse = await worker.fetch(new Request(
    "https://proxy.example.workers.dev/api/v10/channels/12345678901234567/webhooks",
    { method: "POST", headers: { Origin: origin, Authorization: token, "Content-Type": "application/json" }, body: webhookPayload },
  ));
  assert.equal(createWebhookResponse.status, 200);
  assert.equal(calls.length, 8);
  assert.equal(calls[7].url, "https://discord.com/api/v10/channels/12345678901234567/webhooks");
  assert.equal(calls[7].init.method, "POST");
  assert.equal(await new Response(calls[7].init.body).text(), webhookPayload);

  console.log("Worker proxy tests passed.");
} finally {
  globalThis.fetch = originalFetch;
}
