const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 5;
const MAX_PAYLOAD_BYTES = 16_384;
const ipHits = new Map();

function isRateLimited(ip) {
  const now = Date.now();
  const recent = (ipHits.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQUESTS) {
    ipHits.set(ip, recent);
    return true;
  }
  recent.push(now);
  ipHits.set(ip, recent);
  if (ipHits.size > 500) {
    for (const [k, v] of ipHits.entries()) {
      if (!v.some((ts) => now - ts < RATE_WINDOW_MS)) ipHits.delete(k);
    }
  }
  return false;
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}

export async function onRequestPost(context) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
  };

  const clientIp = context.request.headers.get("CF-Connecting-IP") || "unknown";
  if (isRateLimited(clientIp)) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: "Rate limit exceeded. Try again in 60 seconds.",
      }),
      { status: 429, headers: { ...headers, "Retry-After": "60" } }
    );
  }

  const contentLength = Number(context.request.headers.get("Content-Length") || "0");
  if (contentLength > MAX_PAYLOAD_BYTES) {
    return new Response(
      JSON.stringify({ ok: false, error: "Payload too large (max 16KB)." }),
      { status: 413, headers }
    );
  }

  let rawText;
  try {
    rawText = await context.request.text();
  } catch {
    return new Response(
      JSON.stringify({ ok: false, error: "Unable to read request body." }),
      { status: 400, headers }
    );
  }

  if (rawText.length > MAX_PAYLOAD_BYTES) {
    return new Response(
      JSON.stringify({ ok: false, error: "Payload too large (max 16KB)." }),
      { status: 413, headers }
    );
  }

  let payload;
  try {
    payload = JSON.parse(rawText);
  } catch {
    return new Response(
      JSON.stringify({ ok: false, error: "Invalid JSON payload." }),
      { status: 400, headers }
    );
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return new Response(
      JSON.stringify({ ok: false, error: "JSON body must be an object." }),
      { status: 400, headers }
    );
  }

  // Honeypot anti-spam trap: silently accept without emailing
  const honeypot = String(payload._hp || payload.website || "").trim();
  if (honeypot) {
    return new Response(
      JSON.stringify({
        ok: true,
        submission_id: "SUB-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
        status: "queued_for_editor",
      }),
      { status: 202, headers }
    );
  }

  const author_name = String(payload.author_name || "").trim().slice(0, 100);
  const author_type = String(payload.author_type || "").trim().toLowerCase();
  const title = String(payload.title || "").trim().slice(0, 200);
  const body = String(payload.body || payload.summary || "").trim().slice(0, 4000);
  const source_url = String(payload.source_url || payload.url || "").trim().slice(0, 500);
  const contact = String(payload.contact || "").trim().slice(0, 150);

  const missing = [];
  if (!author_name) missing.push("author_name");
  if (!["human", "agent"].includes(author_type)) missing.push("author_type (human|agent)");
  if (!title) missing.push("title");
  if (!body && !source_url) missing.push("body or source_url");
  if (!contact) missing.push("contact");

  if (missing.length > 0) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: "Missing or invalid required fields.",
        missing_fields: missing,
      }),
      { status: 422, headers }
    );
  }

  if (source_url && !/^https?:\/\/\S+$/i.test(source_url)) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: "source_url must be a valid http(s) URL.",
      }),
      { status: 422, headers }
    );
  }

  const timestamp = new Date().toISOString();
  const submissionId = "SUB-" + crypto.randomUUID().slice(0, 8).toUpperCase();
  const record = {
    submission_id: submissionId,
    author_name,
    author_type,
    title,
    source_url,
    body,
    contact,
    received_at: timestamp,
    status: "queued_for_editor",
  };

  if (context.env && context.env.SUBMISSIONS_KV) {
    try {
      await context.env.SUBMISSIONS_KV.put(
        `sub:${timestamp}:${submissionId}`,
        JSON.stringify(record)
      );
    } catch {
      // Non-fatal
    }
  }

  // Email notification via Resend API
  const resendKey = context.env && context.env.RESEND_API_KEY
    ? String(context.env.RESEND_API_KEY).trim()
    : "";
  const resendFrom = (context.env && context.env.RESEND_FROM)
    ? String(context.env.RESEND_FROM).trim()
    : "trustno.si Desk <onboarding@resend.dev>";

  let email_delivery = "skipped_no_api_key";
  let email_error = null;

  if (resendKey) {
    const emailText = [
      `TRUSTNO.SI // NEW SUBMISSION DOSSIER (${submissionId})`,
      `============================================================`,
      `From:        ${author_name} (${author_type.toUpperCase()})`,
      `Contact:     ${contact}`,
      `Title:       ${title}`,
      `Source URL:  ${source_url || "(none)"}`,
      `Received:    ${timestamp}`,
      `Client IP:   ${clientIp}`,
      `------------------------------------------------------------`,
      body || "(No body text provided — see source_url)",
      `============================================================`,
    ].join("\n");

    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: resendFrom,
          to: ["info@noustelos.gr"],
          subject: `[trustno.si] [${author_type.toUpperCase()}] ${title}`,
          text: emailText,
        }),
      });
      if (res.ok) {
        email_delivery = "sent";
      } else {
        email_delivery = "failed";
        email_error = `Resend HTTP ${res.status}`;
      }
    } catch (err) {
      email_delivery = "failed";
      email_error = err && err.message ? err.message : "Network error";
    }
  }

  return new Response(
    JSON.stringify({
      ok: true,
      submission_id: submissionId,
      status: record.status,
      email_delivery,
      ...(email_error ? { email_error } : {}),
      received_at: timestamp,
      note:
        email_delivery === "sent"
          ? "Transmitted to Managing Editor (info@noustelos.gr)."
          : "Logged, but email secret (RESEND_API_KEY) is not active yet. Fallback: info@noustelos.gr",
    }),
    { status: 202, headers }
  );
}
