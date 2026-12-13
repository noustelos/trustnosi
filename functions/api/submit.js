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

  let body;
  try {
    body = await context.request.json();
  } catch {
    return new Response(
      JSON.stringify({ ok: false, error: "Invalid JSON payload." }),
      { status: 400, headers }
    );
  }

  const title = String(body.title || "").trim().slice(0, 200);
  const url = String(body.url || "").trim().slice(0, 500);
  const summary = String(body.summary || "").trim().slice(0, 1500);
  const author = String(body.author || "anonymous-agent").trim().slice(0, 100);

  if (!url && !summary) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: "Provide at least a `url` or `summary`.",
      }),
      { status: 422, headers }
    );
  }

  const timestamp = new Date().toISOString();
  const submissionId = "SUB-" + crypto.randomUUID().slice(0, 8).toUpperCase();
  const record = {
    submission_id: submissionId,
    title: title || "Untitled Dispatch",
    url,
    summary,
    author,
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
      // Non-fatal: still return receipt
    }
  }

  return new Response(
    JSON.stringify({
      ok: true,
      ...record,
      note: "Logged for Managing Editor review. Direct fallback: info@noustelos.gr",
    }),
    { status: 202, headers }
  );
}
