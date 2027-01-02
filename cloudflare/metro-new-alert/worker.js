const ALLOWED_ORIGIN = "https://kirill12633.github.io";

function json(data, status = 200, origin = ALLOWED_ORIGIN) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "GET,POST,OPTIONS",
      "access-control-allow-headers": "content-type,authorization"
    }
  });
}

function clean(value, max = 500) {
  return String(value || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function decodeXml(value) {
  return String(value || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/&#x27;/g, "'");
}

function tag(block, name) {
  const re = new RegExp("<(?:[\\w.-]+:)?" + name + "\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?" + name + "\\s*>", "i");
  const match = block.match(re);
  return match ? decodeXml(match[1]) : "";
}

function parseFeed(xml, feedUrl) {
  const blocks = [...xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)].map(m => m[2]).slice(0, 40);
  return blocks.map(block => {
    const title = clean(tag(block, "title"), 240);
    const summary = clean(tag(block, "description") || tag(block, "summary") || tag(block, "content"), 1200);
    const externalId = clean(tag(block, "guid") || tag(block, "id") || tag(block, "link"), 500);
    let link = tag(block, "link");
    const href = block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*>/i);
    if (href) link = href[1];
    if (!/^https?:\/\//i.test(link)) link = feedUrl;
    const published = tag(block, "pubDate") || tag(block, "published") || tag(block, "updated");
    return { title, summary, externalId: externalId || link, link, published };
  }).filter(item => item.title && item.link);
}

async function requireAdmin(request, env) {
  const expected = env.ADMIN_TOKEN;
  const auth = request.headers.get("authorization") || "";
  if (!expected || auth !== "Bearer " + expected) return false;
  return true;
}

async function expireOld(db) {
  await db.prepare("UPDATE events SET status='EXPIRED' WHERE status='PUBLISHED' AND published_until IS NOT NULL AND published_until <= ?")
    .bind(new Date().toISOString()).run();
}

async function pollFeeds(env) {
  const { results: sources } = await env.DB.prepare(
    "SELECT id,name,country,feed_url FROM sources WHERE enabled=1 AND official_status='official'"
  ).all();

  for (const source of sources) {
    try {
      const response = await fetch(source.feed_url, {
        headers: { "user-agent": "MetroNewAlertBot/1.0 (+public RSS feed reader)", "accept": "application/rss+xml, application/atom+xml, application/xml, text/xml" },
        signal: AbortSignal.timeout(12000)
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const xml = await response.text();
      if (xml.length > 2_000_000) throw new Error("Feed exceeds 2 MB limit");
      const items = parseFeed(xml, source.feed_url);
      for (const item of items) {
        const id = crypto.randomUUID();
        await env.DB.prepare(
          "INSERT OR IGNORE INTO events(id,source_id,external_id,title,summary,country,source_url,source_published_at,status) VALUES(?,?,?,?,?,?,?,?, 'NEW')"
        ).bind(id, source.id, item.externalId, item.title, item.summary, source.country, item.link, item.published || null).run();
      }
      await env.DB.prepare("UPDATE sources SET last_checked_at=?,last_error=NULL WHERE id=?")
        .bind(new Date().toISOString(), source.id).run();
    } catch (error) {
      await env.DB.prepare("UPDATE sources SET last_checked_at=?,last_error=? WHERE id=?")
        .bind(new Date().toISOString(), clean(error?.message || "Feed error", 300), source.id).run();
    }
  }
  await expireOld(env.DB);
}

export default {
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(pollFeeds(env));
  },

  async fetch(request, env) {
    const origin = request.headers.get("origin") || "";
    const corsOrigin = origin === ALLOWED_ORIGIN ? ALLOWED_ORIGIN : ALLOWED_ORIGIN;
    if (request.method === "OPTIONS") return new Response(null, {
      headers: {
        "access-control-allow-origin": corsOrigin,
        "access-control-allow-methods": "GET,POST,OPTIONS",
        "access-control-allow-headers": "content-type,authorization",
        "access-control-max-age": "86400"
      }
    });

    const url = new URL(request.url);
    if (url.pathname === "/api/health" && request.method === "GET") {
      return json({ ok: true, service: "Metro New Alert API" }, 200, corsOrigin);
    }

    if (url.pathname === "/api/overlay" && request.method === "GET") {
      await expireOld(env.DB);
      const event = await env.DB.prepare(
        "SELECT id,title,summary,country,location,category,source_url,published_at,published_until FROM events WHERE status='PUBLISHED' AND published_until > ? ORDER BY published_at DESC LIMIT 1"
      ).bind(new Date().toISOString()).first();
      return json({ event: event || null }, 200, corsOrigin);
    }

    if (!(await requireAdmin(request, env))) return json({ error: "Unauthorized" }, 401, corsOrigin);

    if (url.pathname === "/api/admin/events" && request.method === "GET") {
      const status = clean(url.searchParams.get("status") || "NEW", 20);
      const allowed = ["NEW","REVIEW","APPROVED","REJECTED","PUBLISHED","EXPIRED","ALL"];
      if (!allowed.includes(status)) return json({ error: "Invalid status" }, 400, corsOrigin);
      const query = status === "ALL"
        ? "SELECT e.*,s.name AS source_name,s.official_status FROM events e JOIN sources s ON s.id=e.source_id ORDER BY e.created_at DESC LIMIT 200"
        : "SELECT e.*,s.name AS source_name,s.official_status FROM events e JOIN sources s ON s.id=e.source_id WHERE e.status=? ORDER BY e.created_at DESC LIMIT 200";
      const result = status === "ALL" ? await env.DB.prepare(query).all() : await env.DB.prepare(query).bind(status).all();
      return json({ events: result.results }, 200, corsOrigin);
    }

    const action = url.pathname.match(/^\/api\/admin\/events\/([a-f0-9-]+)\/(approve|reject|hide)$/i);
    if (action && request.method === "POST") {
      const [, id, operation] = action;
      const event = await env.DB.prepare("SELECT id,status FROM events WHERE id=?").bind(id).first();
      if (!event) return json({ error: "Event not found" }, 404, corsOrigin);
      const now = new Date();
      if (operation === "approve") {
        const body = await request.json().catch(() => ({}));
        const title = clean(body.title, 120);
        const summary = clean(body.summary, 500);
        const country = clean(body.country, 100);
        const duration = Math.min(300, Math.max(15, Number(body.durationSeconds) || 60));
        if (!title || !summary) return json({ error: "Title and summary are required" }, 400, corsOrigin);
        const until = new Date(now.getTime() + duration * 1000).toISOString();
        await env.DB.prepare("UPDATE events SET title=?,summary=?,country=?,status='PUBLISHED',reviewed_at=?,published_at=?,published_until=?,reviewed_by='admin' WHERE id=?")
          .bind(title, summary, country, now.toISOString(), now.toISOString(), until, id).run();
        await env.DB.prepare("INSERT INTO audit_log(event_id,action,details) VALUES(?,?,?)")
          .bind(id, "PUBLISHED", "Approved and published for " + duration + " seconds").run();
      } else if (operation === "reject") {
        const body = await request.json().catch(() => ({}));
        await env.DB.prepare("UPDATE events SET status='REJECTED',reviewed_at=?,reviewed_by='admin',rejection_reason=? WHERE id=?")
          .bind(now.toISOString(), clean(body.reason, 300), id).run();
        await env.DB.prepare("INSERT INTO audit_log(event_id,action) VALUES(?,?)").bind(id, "REJECTED").run();
      } else {
        await env.DB.prepare("UPDATE events SET status='EXPIRED',published_until=? WHERE id=? AND status='PUBLISHED'")
          .bind(now.toISOString(), id).run();
        await env.DB.prepare("INSERT INTO audit_log(event_id,action) VALUES(?,?)").bind(id, "HIDDEN_FROM_OVERLAY").run();
      }
      return json({ ok: true }, 200, corsOrigin);
    }

    return json({ error: "Not found" }, 404, corsOrigin);
  }
};
