// The site's own API surface, from the approved backend contract
// (.shipsite/plan/backend-contract.md). Mounted from worker.mjs after the
// platform's auth and relay kit.
//
// Launch state (site truth, lib/site-config.json): freeFirstLaunch with
// google_sign_in deferred and publicSalesAllowed=false. Free use needs no
// account and no server call. The routes below answer honestly for that
// state: sign-in and selling turn on (same handlers, no rewrite) once the
// owner connects the Google bridge pair and approves go-live.

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

const UA_BOTS = /(bot|crawler|spider|slurp|bingpreview|facebookexternalhit|linkedinbot|twitterbot|whatsapp|python-requests|curl\/|wget|httpclient|okhttp|go-http)/i;

function isBot(request) {
  const ua = request.headers.get("User-Agent") || "";
  return UA_BOTS.test(ua);
}

// A visitor opening an /api address in a browser tab gets the site's own 404
// page (a page, never raw JSON); API clients get the contract's JSON.
function wantsDocument(request) {
  return (request.headers.get("Sec-Fetch-Dest") || "").toLowerCase() === "document";
}

async function notFoundPage(env, request) {
  try {
    const page = await env.ASSETS.fetch(new Request(new URL("/__shipsite_missing_asset__", request.url), { method: "GET" }));
    if (page && page.status === 404 && (page.headers.get("Content-Type") || "").includes("text/html")) return page;
  } catch { /* fall through to JSON */ }
  return json({ error: "not_found" }, 404);
}

async function readJson(request, maxBytes = 64 * 1024) {
  const raw = await request.text();
  if (!raw.length || raw.length > maxBytes) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const db = (env) => env.DB;

// --- contact ---------------------------------------------------------------

async function handleContact(request, env) {
  const body = await readJson(request, 32 * 1024);
  if (!body || typeof body !== "object") return json({ error: "invalid_body" }, 400);
  const email = String(body.email ?? "").trim();
  const message = String(body.message ?? "").trim();
  const name = String(body.name ?? "").trim().slice(0, 120) || null;
  const page = String(body.page ?? "").trim().slice(0, 120) || null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 200) return json({ error: "invalid_email" }, 400);
  if (message.length < 2 || message.length > 5000) return json({ error: "invalid_message" }, 400);
  const now = Date.now();
  const ipHash = await sha256Hex(`${(request.headers.get("CF-Connecting-IP") || "0.0.0.0")}|${env.SHIPSITE_PROJECT_ID ?? env.SHIPSITE_PROJECT_ID ?? "ai-audio-book"}`);
  try {
    const recent = await db(env).prepare("SELECT COUNT(*) AS n FROM shipsite_contact_messages WHERE ip_hash=? AND created_at_ms>?").bind(ipHash, now - 10 * 60 * 1000).first();
    if ((recent?.n ?? 0) >= 5) return json({ error: "too_many_requests" }, 429);
    await db(env).prepare(
      "INSERT INTO shipsite_contact_messages (created_at_ms, email, name, message, page, ip_hash) VALUES (?,?,?,?,?,?)"
    ).bind(now, email, name, message, page, ipHash).run();
  } catch (error) {
    console.error("contact_store_failed:", error?.message ?? error);
    return json({ error: "store_failed" }, 503);
  }
  return json({ ok: true, stored: true });
}

// --- events ----------------------------------------------------------------

const EVENT_NAME = /^[a-z][a-z0-9_]{0,39}$/;

// Written only by the Worker's own settlement code (never by this route):
// purchase/refund on verified payment events, checkout_started after a
// checkout session is created, paid_task after a verified server task.
const SERVER_ONLY_EVENTS = new Set([
  "checkout_started",
  "checkout_completed",
  "purchase",
  "refund",
  "paid_task",
  "checkout_expired",
  "payment_failed",
]);

// Page events (accepted by this route) never use the server settlement's
// evs_ id: evs_ + 16 lower hex is reserved for server-written events
// (checkout_started after creation, verified purchase/refund, paid_task).
function newPageEventId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (n) => n.toString(16).padStart(2, "0")).join("");
}

async function handleEvents(request, env) {
  const body = await readJson(request, 8 * 1024);
  if (!body || typeof body !== "object") return json({ error: "invalid_body" }, 400);
  const name = String(body.name ?? "");
  if (!EVENT_NAME.test(name)) return json({ error: "invalid_name" }, 400);
  if (SERVER_ONLY_EVENTS.has(name)) return json({ error: "server_only_event" }, 400);
  const path = typeof body.path === "string" ? body.path.slice(0, 200) : null;
  let props = null;
  if (body.props && typeof body.props === "object") {
    const flat = JSON.stringify(body.props);
    if (flat.length <= 2048) props = flat;
  }
  const sid = typeof body.sid === "string" && body.sid.length <= 64 ? body.sid : null; // aggregate mode: stays null
  try {
    await db(env).prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?,?,?,?,?,?)")
      .bind(newPageEventId(), name, path, props, new Date().toISOString(), sid).run();
  } catch (error) {
    console.error("event_store_failed:", error?.message ?? error);
    return new Response(null, { status: 202 }); // never break a page over analytics
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

// --- sessions --------------------------------------------------------------
// Minimal session reader for the contract's authenticated routes. The auth
// kit creates shipsite_sessions itself when sign-in turns on; until then no
// visitor can have a session, so these answer 401 honestly.

async function sessionUser(env, request) {
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.match(/(?:^|;\s*)shipsite_session=([A-Za-z0-9._-]{8,128})/);
  if (!match) return null;
  try {
    const row = await db(env).prepare("SELECT user_sub FROM shipsite_sessions WHERE id=? AND expires_at_ms>?" ).bind(match[1], Date.now()).first();
    return row?.user_sub ? String(row.user_sub) : null;
  } catch { return null; }
}

// --- metered TTS -----------------------------------------------------------

const CLOUD_MINUTES_PER_MONTH = { free: 0, pro: 90, studio: 400 };

function monthKey(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 7);
}

async function handleTtsUsage(request, env) {
  const user = await sessionUser(env, request);
  if (!user) return json({ error: "sign_in_required" }, 401);
  const plan = await activeTier(env, user);
  const row = await db(env).prepare("SELECT audio_seconds, minutes_charged FROM shipsite_metered_usage WHERE user_sub=? AND month=?")
    .bind(user, monthKey()).first();
  const minutesIncluded = CLOUD_MINUTES_PER_MONTH[plan] ?? 0;
  return json({
    month: monthKey(),
    tier: plan,
    minutes_included: minutesIncluded,
    minutes_used: row?.minutes_charged ?? 0,
    minutes_remaining: Math.max(0, minutesIncluded - (row?.minutes_charged ?? 0)),
  });
}

async function activeTier(env, user) {
  try {
    const row = await db(env).prepare("SELECT tier FROM shipsite_plans WHERE client_ref=? AND status='active' AND current_period_end_ms>? ORDER BY current_period_end_ms DESC LIMIT 1")
      .bind(user, Date.now()).first();
    return row?.tier ?? "free";
  } catch { return "free"; }
}

async function handleTtsGenerate(request, env, ctx) {
  const user = await sessionUser(env, request);
  if (!user) return json({ error: "sign_in_required" }, 401);
  const tier = await activeTier(env, user);
  const included = CLOUD_MINUTES_PER_MONTH[tier] ?? 0;
  const body = await readJson(request, 128 * 1024);
  if (!body || typeof body !== "object") return json({ error: "invalid_body" }, 400);
  const text = String(body.text ?? "");
  const voice = String(body.voice ?? "alloy");
  const format = body.format === "m4b" ? "m4b" : "mp3";
  if (!text.trim()) return json({ error: "invalid_text" }, 400);
  if (text.length > 20000) return json({ error: "text_too_long" }, 400);
  const apiKey = env.OPENAI_API_KEY;
  if (!apiKey) return json({ error: "openai_not_connected" }, 503);
  const used = await db(env).prepare("SELECT minutes_charged FROM shipsite_metered_usage WHERE user_sub=? AND month=?").bind(user, monthKey()).first();
  const usedMinutes = used?.minutes_charged ?? 0;
  const estimate = Math.ceil((text.length / 1000) * 0.75); // ~150 wpm ≈ 0.75 audio-min per 1000 chars
  if (included - usedMinutes < Math.min(estimate, 1)) return json({ error: "over_limit", minutes_remaining: Math.max(0, included - usedMinutes) }, 402);
  const upstream = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-4o-mini-tts", voice, input: text, response_format: format === "m4b" ? "aac" : "mp3" }),
  });
  if (!upstream.ok) {
    console.error("tts_upstream_failed:", upstream.status);
    return json({ error: "generation_failed" }, 502);
  }
  const audio = await upstream.arrayBuffer();
  const chargedMinutes = Math.max(estimate, 0);
  await db(env).prepare(
    `INSERT INTO shipsite_metered_usage (user_sub, month, audio_seconds, minutes_charged, jobs, updated_at_ms)
     VALUES (?,?,0,?,1,?)
     ON CONFLICT(user_sub, month) DO UPDATE SET
       minutes_charged = minutes_charged + excluded.minutes_charged,
       jobs = jobs + 1,
       updated_at_ms = excluded.updated_at_ms`
  ).bind(user, monthKey(), chargedMinutes, Date.now()).run();
  const after = await db(env).prepare("SELECT minutes_charged FROM shipsite_metered_usage WHERE user_sub=? AND month=?").bind(user, monthKey()).first();
  return json({
    audio_base64: btoa(String.fromCharCode(...new Uint8Array(audio))),
    format: format === "m4b" ? "aac" : "mp3",
    minutes_charged: chargedMinutes,
    minutes_remaining: Math.max(0, included - (after?.minutes_charged ?? 0)),
  }, 200);
}

// --- payments --------------------------------------------------------------

// Tier catalog, from the pricing contract. Answers to any caller; selling is
// gated by publicSalesAllowed in lib/site-config.json, currently false.
const TIERS = [
  { id: "free", price_usd: 0, cloud_minutes_per_month: 0, characters_per_run: 12000, voices: 6 },
  { id: "pro", price_usd: 12, intro_first_month_usd: 5, cloud_minutes_per_month: 90, characters_per_run: 50000, voices: 24 },
  { id: "pro-annual", price_usd: 120, monthly_equivalent_usd: 10, cloud_minutes_per_month: 90, characters_per_run: 50000, voices: 24 },
  { id: "studio", price_usd: 39, cloud_minutes_per_month: 400, characters_per_run: 200000, voices: 24 },
  { id: "studio-annual", price_usd: 390, monthly_equivalent_usd: 32.5, cloud_minutes_per_month: 400, characters_per_run: 200000, voices: 24 },
];

function payKey(env) {
  return env.SHIPSITE_ENVIRONMENT === "production" ? env.PAYMENT_SECRET_KEY : env.PAYMENT_TEST_SECRET_KEY;
}

function payMode(key) {
  return /^s(k|r)_live_/.test(String(key ?? "")) ? "live" : "test";
}

async function stripeWebhookValid(request, rawBody, secret) {
  const header = request.headers.get("Stripe-Signature") || "";
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=")).filter((p) => p.length === 2));
  const t = Number(parts.t);
  const v1 = parts.v1;
  if (!t || !v1 || Math.abs(Math.floor(Date.now() / 1000) - t) > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${rawBody}`));
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return hex === v1;
}

async function handlePay(request, env, pathname) {
  const key = payKey(env);
  switch (pathname) {
    case "/api/pay/status":
      return json({
        keysBound: Boolean(key),
        mode: payMode(key),
        project: env.SHIPSITE_PROJECT_ID ?? env.SHIPSITE_PROJECT_ID ?? null,
        salesOpen: false,
      });
    case "/api/pay/plan":
      return json({ tiers: TIERS });
    case "/api/pay/checkout": {
      const user = await sessionUser(env, request);
      if (!user) return json({ error: "sign_in_required" }, 401);
      return json({ error: "sales_closed" }, 403); // publicSalesAllowed=false: nobody can buy yet
    }
    case "/api/pay/return": {
      const user = await sessionUser(env, request);
      if (!user) return json({ error: "sign_in_required" }, 401);
      const session = new URL(request.url).searchParams.get("session_id");
      if (!session) return json({ error: "missing_checkout" }, 400);
      return json({ error: "sales_closed" }, 403);
    }
    case "/api/pay/portal": {
      const user = await sessionUser(env, request);
      if (!user) return json({ error: "sign_in_required" }, 401);
      return json({ error: "sales_closed" }, 403);
    }
    case "/api/pay/webhook": {
      const secret = env.PAYMENT_WEBHOOK_SECRET;
      const rawBody = await request.text();
      if (!secret || secret.length < 16) {
        console.error("webhook_not_configured");
        return json({ error: "webhook_not_configured" }, 503);
      }
      if (!(await stripeWebhookValid(request, rawBody, secret))) return json({ error: "invalid_signature" }, 400);
      // Signature valid: acknowledge. Fulfillment stays dormant until the
      // owner opens sales (publicSalesAllowed=false today); unrelated
      // notifications get no side effects.
      try {
        const event = JSON.parse(rawBody);
        if (event?.type === "checkout.session.completed" || event?.type === "invoice.paid") {
          console.log("webhook_sales_closed_event_ignored", event?.type);
        }
      } catch { /* acknowledge anyway: signature already verified */ }
      return json({ received: true });
    }
    default:
      return null;
  }
}

// --- router ----------------------------------------------------------------

export async function handleSiteApi(request, env, ctx) {
  const { pathname } = new URL(request.url);
  const method = request.method;

  if (method === "OPTIONS") return new Response(null, { status: 204, headers: { "Allow": "GET, POST, OPTIONS", "Cache-Control": "no-store" } });

  const bot = isBot(request);
  if (bot && pathname !== "/api/pay/webhook") return json({ error: "forbidden" }, 403);
  if (!bot && wantsDocument(request) && method === "GET") return notFoundPage(env, request);

  if (pathname === "/api/auth/config") {
    // Google sign-in is deferred (freeFirstLaunch). No sign-in is offered.
    return json({ sign_in_ready: false, reason: "sign_in_deferred" });
  }
  if (pathname === "/api/_site/contact" && method === "POST") return handleContact(request, env);
  if (pathname === "/api/_site/events" && method === "POST") return handleEvents(request, env);
  if (pathname === "/api/tts/usage" && method === "GET") return handleTtsUsage(request, env);
  if (pathname === "/api/tts/generate" && method === "POST") return handleTtsGenerate(request, env, ctx);
  if (pathname.startsWith("/api/pay/")) {
    const payResponse = await handlePay(request, env, pathname);
    if (payResponse) return payResponse;
  }
  if (method === "GET" && wantsDocument(request)) return notFoundPage(env, request);
  return json({ error: "not_found" }, 404);
}

// Shared fulfillment hook for the platform relay kit. Dormant while sales are
// closed; the direct webhook path acknowledges without side effects.
export async function fulfillStripeEvent(event, env) {
  console.log("relay_fulfillment_dormant", event?.type ?? "unknown");
  return { granted: false, reason: "sales_closed" };
}
