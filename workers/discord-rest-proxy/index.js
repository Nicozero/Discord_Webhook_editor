const SITE_ORIGIN = "https://nicozero.github.io";
const DISCORD_API = "https://discord.com";
const DISCORD_USER_AGENT =
  "DiscordBot (https://github.com/Nicozero/Discord_Webhook_editor, 0.1.0)";

const ALLOWED_METHODS = new Set(["GET", "POST", "PATCH", "DELETE"]);
const SNOWFLAKE = "\\d{17,20}";

function isAllowedRoute(method, pathname) {
  if (method === "GET") {
    return (
      pathname === "/api/v10/gateway/bot" ||
      pathname === "/api/v10/users/@me" ||
      pathname === "/api/v10/users/@me/guilds" ||
      new RegExp("^/api/v10/users/" + SNOWFLAKE + "$").test(pathname) ||
      new RegExp("^/api/v10/guilds/" + SNOWFLAKE + "(?:/(?:channels|emojis|stickers))?$").test(pathname) ||
      new RegExp("^/api/v10/guilds/" + SNOWFLAKE + "/members/" + SNOWFLAKE + "$").test(pathname) ||
      new RegExp("^/api/v10/guilds/" + SNOWFLAKE + "/members/search$").test(pathname) ||
      new RegExp("^/api/v10/guilds/" + SNOWFLAKE + "/webhooks$").test(pathname) ||
      new RegExp("^/api/v10/channels/" + SNOWFLAKE + "(?:/messages(?:/" + SNOWFLAKE + ")?|/webhooks)?$").test(pathname)
    );
  }

  if (method === "POST") {
    return new RegExp("^/api/v10/channels/" + SNOWFLAKE + "/messages$").test(pathname) ||
      new RegExp("^/api/v10/channels/" + SNOWFLAKE + "/webhooks$").test(pathname);
  }

  if (method === "PATCH" || method === "DELETE") {
    return new RegExp("^/api/v10/channels/" + SNOWFLAKE + "/messages/" + SNOWFLAKE + "$").test(pathname);
  }

  return false;
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept",
    "Access-Control-Expose-Headers":
      "Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, X-RateLimit-Reset-After, X-RateLimit-Bucket, X-RateLimit-Scope, X-RateLimit-Global, X-Discord-Request-Id, X-Request-ID, X-Upstream-CF-Ray",
    "Access-Control-Max-Age": "600",
    "Vary": "Origin",
  };
}

function jsonError(status, message, origin) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export default {
  async fetch(request) {
    const origin = request.headers.get("Origin");
    if (origin !== SITE_ORIGIN) {
      return new Response("Forbidden", { status: 403 });
    }

    const url = new URL(request.url);
    const cors = corsHeaders(origin);

    if (request.method === "OPTIONS") {
      if (!url.pathname.startsWith("/api/v10/")) {
        return jsonError(404, "Unknown proxy route.", origin);
      }
      return new Response(null, {
        status: 204,
        headers: { ...cors, "Cache-Control": "no-store" },
      });
    }

    if (!ALLOWED_METHODS.has(request.method)) {
      return jsonError(405, "HTTP method is not allowed.", origin);
    }

    if (!isAllowedRoute(request.method, url.pathname)) {
      return jsonError(404, "Discord API route is not enabled by this prototype.", origin);
    }

    const authorization = request.headers.get("Authorization") || "";
    if (!authorization.startsWith("Bot ") || authorization.length <= 4 || authorization.length > 512 ||
        /[\r\n]/.test(authorization)) {
      return jsonError(401, "A bot Authorization header is required.", origin);
    }

    if (url.search.length > 4096) {
      return jsonError(414, "Query string is too long.", origin);
    }

    const upstreamHeaders = new Headers({
      Authorization: authorization,
      "User-Agent": DISCORD_USER_AGENT,
      Accept: request.headers.get("Accept") || "application/json",
    });
    const contentType = request.headers.get("Content-Type");
    if (contentType) upstreamHeaders.set("Content-Type", contentType);

    try {
      const upstreamUrl = new URL(url.pathname + url.search, DISCORD_API);
      const upstream = await fetch(upstreamUrl, {
        method: request.method,
        headers: upstreamHeaders,
        body: request.method === "GET" ? undefined : request.body,
        redirect: "manual",
      });

      const responseHeaders = new Headers(cors);
      for (const name of [
        "Content-Type",
        "Retry-After",
        "X-RateLimit-Limit",
        "X-RateLimit-Remaining",
        "X-RateLimit-Reset",
        "X-RateLimit-Reset-After",
        "X-RateLimit-Bucket",
        "X-RateLimit-Scope",
        "X-RateLimit-Global",
        "X-Discord-Request-Id",
        "X-Request-ID",
      ]) {
        const value = upstream.headers.get(name);
        if (value) responseHeaders.set(name, value);
      }
      const upstreamRay = upstream.headers.get("CF-Ray");
      if (upstreamRay) responseHeaders.set("X-Upstream-CF-Ray", upstreamRay);
      responseHeaders.set("Cache-Control", "no-store");

      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: responseHeaders,
      });
    } catch {
      // Never log request headers, bodies, or Discord credentials.
      return jsonError(502, "The proxy could not reach Discord.", origin);
    }
  },
};
