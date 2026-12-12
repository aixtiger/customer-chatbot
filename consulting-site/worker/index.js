// Cloudflare Worker: serves the static site and the chat API at /api/chat.
// The Anthropic API key lives only here, as the secret ANTHROPIC_API_KEY.
import Anthropic from "@anthropic-ai/sdk";
import { BUSINESS, SYSTEM_PROMPT, ESCALATION_TOOL } from "./business.js";

const MODEL = "claude-haiku-5-5";
const MAX_MESSAGE_CHARS = 1000; // per visitor message
const MAX_MESSAGES = 40; // per conversation (visitor + assistant)
const MAX_BODY_BYTES = 64 * 1024;
const MAX_TOOL_ROUNDS = 3;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/chat") return handleChat(request, env);
    if (url.pathname.startsWith("/api/")) return json({ error: "Not found" }, 404);
    return env.ASSETS.fetch(request);
  },
};

async function handleChat(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = allowedOrigin(origin, env);
  const cors = allowed
    ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" }
    : {};

  if (request.method === "OPTIONS") {
    if (!allowed) return new Response(null, { status: 403 });
    return new Response(null, {
      status: 204,
      headers: {
        ...cors,
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Max-Age": "86400",
      },
    });
  }
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, cors);
  if (!allowed) return json({ error: "Forbidden" }, 403);

  // Rate limit per visitor IP (Cloudflare rate limiting binding).
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (env.CHAT_LIMITER) {
    const { success } = await env.CHAT_LIMITER.limit({ key: ip });
    if (!success) {
      return json({ error: "You're sending messages too quickly. Please wait a minute and try again." }, 429, cors);
    }
  }

  if (!env.ANTHROPIC_API_KEY) {
    return json({ error: `The chat assistant isn't available right now. Please email ${BUSINESS.contactEmail}.` }, 503, cors);
  }

  // Parse and validate the transcript sent by the widget.
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return json({ error: "Conversation too long." }, 413, cors);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid request." }, 400, cors);
  }
  const check = validateMessages(body && body.messages);
  if (check.error) return json({ error: check.error }, 400, cors);
  const messages = check.messages;

  const client = new Anthropic({
    apiKey: env.ANTHROPIC_API_KEY,
    ...(env.ANTHROPIC_BASE_URL ? { baseURL: env.ANTHROPIC_BASE_URL } : {}),
  });

  let escalated = false;
  try {
    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
      const response = await client.messages.create({
        model: MODEL,
        max_tokens: 2000,
        system: SYSTEM_PROMPT,
        tools: [ESCALATION_TOOL],
        output_config: { effort: "low" },
        messages,
      });

      if (response.stop_reason === "refusal") {
        return json({ reply: `Sorry, I can't help with that here. For anything else, please email ${BUSINESS.contactEmail}.`, escalated }, 200, cors);
      }

      if (response.stop_reason === "tool_use" && round < MAX_TOOL_ROUNDS) {
        // Keep the whole assistant turn (thinking blocks included) unchanged.
        messages.push({ role: "assistant", content: response.content });
        const results = [];
        for (const block of response.content) {
          if (block.type !== "tool_use") continue;
          if (block.name === ESCALATION_TOOL.name) {
            const outcome = await forwardToOwner(block.input, messages, env);
            if (outcome.ok) escalated = true;
            results.push({
              type: "tool_result",
              tool_use_id: block.id,
              content: outcome.ok
                ? `Forwarded successfully. The next business day is ${nextBusinessDay(BUSINESS.timeZone)}.`
                : `Forwarding failed: ${outcome.error}`,
              ...(outcome.ok ? {} : { is_error: true }),
            });
          } else {
            results.push({ type: "tool_result", tool_use_id: block.id, content: "Unknown tool.", is_error: true });
          }
        }
        messages.push({ role: "user", content: results });
        continue;
      }

      const reply = response.content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim();
      return json({ reply: reply || "Sorry, could you rephrase that?", escalated }, 200, cors);
    }
    return json({ reply: `Sorry, something went wrong. Please email ${BUSINESS.contactEmail}.`, escalated }, 200, cors);
  } catch (err) {
    console.error("Chat error:", err && err.status, err && err.message);
    const busy = err instanceof Anthropic.RateLimitError || err instanceof Anthropic.InternalServerError;
    return json(
      { error: busy ? "The assistant is busy right now. Please try again in a moment." : `The chat assistant isn't available right now. Please email ${BUSINESS.contactEmail}.` },
      busy ? 503 : 502,
      cors,
    );
  }
}

function validateMessages(list) {
  if (!Array.isArray(list) || list.length === 0) return { error: "No messages." };
  if (list.length > MAX_MESSAGES) {
    return { error: `This chat has reached its length limit. Please email ${BUSINESS.contactEmail} or use the contact form.` };
  }
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    const role = i % 2 === 0 ? "user" : "assistant"; // must alternate, starting with the visitor
    if (!m || m.role !== role || typeof m.content !== "string") return { error: "Invalid conversation." };
    const content = m.content.trim();
    if (!content) return { error: "Empty message." };
    if (role === "user" && content.length > MAX_MESSAGE_CHARS) {
      return { error: `Please keep messages under ${MAX_MESSAGE_CHARS} characters.` };
    }
    if (role === "assistant" && content.length > 4000) return { error: "Invalid conversation." };
    out.push({ role, content });
  }
  if (out[out.length - 1].role !== "user") return { error: "Invalid conversation." };
  return { messages: out };
}

async function forwardToOwner(input, messages, env) {
  if (!env.FORMSPREE_ENDPOINT) return { ok: false, error: "forwarding is not configured" };
  const s = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
  const transcript = messages
    .filter((m) => typeof m.content === "string")
    .map((m) => `${m.role === "user" ? "Visitor" : "Assistant"}: ${m.content}`)
    .join("\n\n");
  const email = s(input.email, 200);
  const payload = {
    _subject: `Chat escalation from ${s(input.name, 100) || "website visitor"}`,
    name: s(input.name, 100),
    email,
    phone: s(input.phone, 50),
    question: s(input.question, 1500),
    summary: s(input.summary, 1500),
    source: "Website chat assistant",
    transcript: transcript.slice(0, 20000),
  };
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) payload._replyto = email;
  try {
    const res = await fetch(env.FORMSPREE_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      console.error("Formspree error", res.status, (await res.text()).slice(0, 300));
      return { ok: false, error: `email service returned ${res.status}` };
    }
    return { ok: true };
  } catch (e) {
    console.error("Formspree network error", e && e.message);
    return { ok: false, error: "network error" };
  }
}

// Next weekday after today, in the business's time zone (holidays not counted).
function nextBusinessDay(timeZone) {
  const today = new Date(new Date().toLocaleString("en-US", { timeZone }));
  const d = new Date(today);
  do {
    d.setDate(d.getDate() + 1);
  } while (d.getDay() === 0 || d.getDay() === 6);
  return d.toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric" });
}

function allowedOrigin(origin, env) {
  if (!origin) return false;
  const list = (env.ALLOWED_ORIGINS || "").split(",").map((o) => o.trim()).filter(Boolean);
  if (list.includes(origin)) return true;
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}
