/* ============================================================
   سبائك الفخامة — Worker (نسخة ٣)
   مصدر واحد مركّب من عدة مصادر مجانية، مستقلاً عن أي مزوّد:
   goldprice.dev · gold-api.com · xaus.com · Swissquote (bid/ask)
   ----------
   المسارات:
     /mgmt-quote            سعر مركّب (وسيط مرجّح) + المصادر + USD/SAR  (TTL 4s)
     /quote                 مرادف متوافق للخلف
     /history?range=1h|24h|7d|30d|1y
     /fx                    دولار/ريال (TTL ساعة)
   ============================================================ */

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const RIYADH_OFFSET = 3 * HOUR;
const RAW_RETENTION_MS = 40 * DAY;
const DAILY_RETENTION_MS = 400 * DAY;

const QUOTE_TTL_MS = 4000;        // كاش الذاكرة للسعر المركّب
const SOURCE_TTL_MS = 6000;       // لا نضرب نفس المصدر أكثر من مرة كل 6 ثوان
const STALE_MS = 6 * MINUTE;      // قراءة قديمة تُهمَل في الوسيط
const XAU_MIN = 1000;
const XAU_MAX = 20000;
const USD_SAR_DEFAULT = 3.75;

/* ---------------- المصادر ---------------- */
const SOURCES = [
  {
    id: "goldpricedev",
    label: "goldprice.dev",
    weight: 1.0,
    url: "https://api.goldprice.dev/v1/prices?symbol=XAU-USD-SPOT",
    parse(json) {
      const s = json?.symbols?.[0] || {};
      const price = Number(s.price);
      const bid = Number(s.bid);
      const ask = Number(s.ask);
      const mid = Number.isFinite(bid) && Number.isFinite(ask) && bid > 0 && ask > 0 ? (bid + ask) / 2 : price;
      return { price: Number.isFinite(mid) ? mid : price, at: Date.parse(s.computed_at) };
    },
  },
  {
    id: "goldapi",
    label: "gold-api.com",
    weight: 0.9,
    url: "https://api.gold-api.com/price/XAU/USD",
    parse(json) {
      return { price: Number(json?.price), at: Date.parse(json?.updatedAt) };
    },
  },
  {
    id: "xaus",
    label: "xaus.com",
    weight: 0.9,
    url: "https://xaus.com/api/v1/spot",
    parse(json) {
      const x = json?.xau || {};
      const at = Date.parse(json?.updatedAt || json?.updated_at || "");
      return { price: Number(x.price), at: Number.isFinite(at) ? at : Date.now() };
    },
  },
  {
    id: "swissquote",
    label: "Swissquote",
    weight: 1.1,
    url: "https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD",
    parse(json) {
      const row = Array.isArray(json) ? json[0] : null;
      const p = row?.spreadProfilePrices?.[0];
      const bid = Number(p?.bid);
      const ask = Number(p?.ask);
      const at = Number(row?.ts);
      return {
        price: Number.isFinite(bid) && Number.isFinite(ask) && bid > 0 && ask > 0 ? (bid + ask) / 2 : NaN,
        at: Number.isFinite(at) && at > 0 ? at : Date.now(),
      };
    },
  },
];

/* كاش الذاكرة (لكل نسخة Worker) */
const mem = {
  sources: new Map(),   // id -> { price, at, fetchedAt, ok, error }
  quote: null,
  quoteUntil: 0,
  fx: null,
  fxUntil: 0,
};

/* ---------------- أدوات ---------------- */
function cors(request, env) {
  const origin = request.headers.get("Origin");
  const extra = String(env.ALLOWED_ORIGIN || "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
  const allowed = new Set([
    "https://osa60x.github.io",
    "https://osa6000.github.io",
    "http://localhost:8099",
    "http://127.0.0.1:8099",
    ...extra,
  ]);
  if (!origin) return {};
  if (!allowed.has(origin) && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    Vary: "Origin",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

function json(request, env, body, init = {}) {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...cors(request, env),
      ...(init.headers || {}),
    },
  });
}

function validXau(v) {
  return Number.isFinite(v) && v > XAU_MIN && v < XAU_MAX;
}

async function fetchJSON(url, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json", "User-Agent": "sabaaek-gold/3" },
      cf: { cacheTtl: 0 },
    });
    if (!res.ok) throw new Error(`http_${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/* ---------------- جلب المصادر بالتوازي ---------------- */
async function readSource(src) {
  const cached = mem.sources.get(src.id);
  const now = Date.now();
  if (cached && now - cached.fetchedAt < SOURCE_TTL_MS) return cached;
  try {
    const raw = await fetchJSON(src.url, 4500);
    const out = src.parse(raw) || {};
    const price = Number(out.price);
    if (!validXau(price)) throw new Error("invalid_price");
    const entry = {
      id: src.id,
      label: src.label,
      weight: src.weight,
      price,
      at: Number.isFinite(out.at) ? out.at : now,
      fetchedAt: now,
      ok: true,
      error: null,
    };
    mem.sources.set(src.id, entry);
    return entry;
  } catch (error) {
    const entry = {
      id: src.id,
      label: src.label,
      weight: src.weight,
      price: null,
      at: cached?.at ?? null,
      fetchedAt: now,
      ok: false,
      error: String(error?.message || error),
      lastPrice: cached?.price ?? null,
      lastAt: cached?.at ?? null,
    };
    mem.sources.set(src.id, entry);
    return entry;
  }
}

/* ---------------- الدمج: وسيط مرجّح + فحص شذوذ ---------------- */
function aggregate(entries) {
  const now = Date.now();
  const usable = entries.filter((e) => {
    const p = e.ok ? e.price : e.lastPrice;
    const at = e.at ?? e.lastAt;
    return validXau(p) && at && now - at < STALE_MS;
  });
  if (!usable.length) return null;

  const withPrice = usable.map((e) => ({
    ...e,
    p: e.ok ? e.price : e.lastPrice,
  }));
  const sorted = withPrice.slice().sort((a, b) => a.p - b.p);
  const mid =
    sorted.length % 2 === 1
      ? sorted[(sorted.length - 1) / 2].p
      : (sorted[sorted.length / 2 - 1].p + sorted[sorted.length / 2].p) / 2;

  const good = withPrice.filter((e) => Math.abs(e.p - mid) / mid < 0.006);
  const chosen = good.length ? good : withPrice;

  let wsum = 0;
  let psum = 0;
  for (const e of chosen) {
    const w = Number(e.weight) || 1;
    wsum += w;
    psum += e.p * w;
  }
  const price = psum / wsum;
  const prices = chosen.map((e) => e.p);
  const spread = Math.max(...prices) - Math.min(...prices);

  return {
    price,
    mid,
    spread,
    spreadPct: mid ? (spread / mid) * 100 : 0,
    sourcesUsed: chosen.map((e) => e.label),
    confidence: Math.round(Math.max(55, Math.min(100, 100 - (spread / (mid || 1)) * 100 * 12))),
    maxAgeMs: Math.max(...chosen.map((e) => now - (e.at ?? now))),
  };
}

async function buildQuote(env, ctx) {
  const now = Date.now();
  if (mem.quote && mem.quoteUntil > now) return { ...mem.quote, cached: true };

  const entries = await Promise.all(SOURCES.map(readSource));
  const agg = aggregate(entries);
  if (!agg) {
    const last = await readLatest(env);
    if (last) return { ...last, status: "cached", cached: true };
    return null;
  }

  const quote = {
    price: Math.round(agg.price * 100) / 100,
    symbol: "XAU",
    currency: "USD",
    source: "merge:" + agg.sourcesUsed.map((s) => s.split(" ")[0]).join("+"),
    sourceUpdatedAt: now - agg.maxAgeMs,
    fetchedAt: now,
    status: agg.sourcesUsed.length > 1 ? "live" : "single",
    consensus: {
      sources: agg.sourcesUsed,
      spreadPct: Math.round(agg.spreadPct * 1000) / 1000,
      confidence: agg.confidence,
      sourcesTotal: SOURCES.length,
      sourcesUp: entries.filter((e) => e.ok).length,
    },
    breakdown: entries.map((e) => ({
      id: e.id,
      label: e.label,
      price: e.ok ? e.price : e.lastPrice ?? null,
      ok: e.ok,
      ageMs: e.at ? now - e.at : null,
      error: e.error || null,
    })),
  };
  const usdSar = await readUsdSar(env, ctx);
  quote.usdSar = usdSar.rate;
  quote.usdSarSource = usdSar.source;

  mem.quote = quote;
  mem.quoteUntil = now + QUOTE_TTL_MS;
  return quote;
}

/* ---------------- الدفع إلى D1 ---------------- */
async function persist(env, quote) {
  if (!env.DB || !quote) return;
  const dayTs = Math.floor((quote.fetchedAt + RIYADH_OFFSET) / DAY) * DAY - RIYADH_OFFSET;
  const monthDate = new Date(quote.fetchedAt + RIYADH_OFFSET);
  const monthTs = Date.UTC(monthDate.getUTCFullYear(), monthDate.getUTCMonth(), 1) - RIYADH_OFFSET;
  try {
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO gold_points(ts, price, source, source_updated_at, fetched_at) VALUES (?, ?, ?, ?, ?)"
      ).bind(quote.fetchedAt, quote.price, quote.source, quote.sourceUpdatedAt, quote.fetchedAt),
      env.DB.prepare(
        "INSERT INTO last_good_quote(id, price, source, source_updated_at, fetched_at) VALUES (1, ?, ?, ?, ?) " +
          "ON CONFLICT(id) DO UPDATE SET price = excluded.price, source = excluded.source, " +
          "source_updated_at = excluded.source_updated_at, fetched_at = excluded.fetched_at"
      ).bind(quote.price, quote.source, quote.sourceUpdatedAt, quote.fetchedAt),
      env.DB.prepare(
        "INSERT INTO gold_daily(day_ts, open_price, high_price, low_price, close_price, point_count, source) " +
          "VALUES (?, ?, ?, ?, ?, 1, ?) ON CONFLICT(day_ts) DO UPDATE SET " +
          "high_price = MAX(gold_daily.high_price, excluded.high_price), " +
          "low_price = MIN(gold_daily.low_price, excluded.low_price), " +
          "close_price = excluded.close_price, point_count = gold_daily.point_count + 1, source = excluded.source"
      ).bind(dayTs, quote.price, quote.price, quote.price, quote.price, quote.source),
      env.DB.prepare(
        "INSERT INTO gold_monthly(month_ts, open_price, high_price, low_price, close_price, point_count, source) " +
          "VALUES (?, ?, ?, ?, ?, 1, ?) ON CONFLICT(month_ts) DO UPDATE SET " +
          "high_price = MAX(gold_monthly.high_price, excluded.high_price), " +
          "low_price = MIN(gold_monthly.low_price, excluded.low_price), " +
          "close_price = excluded.close_price, point_count = gold_monthly.point_count + 1, source = excluded.source"
      ).bind(monthTs, quote.price, quote.price, quote.price, quote.price, quote.source),
      env.DB.prepare("DELETE FROM gold_points WHERE ts < ?").bind(quote.fetchedAt - RAW_RETENTION_MS),
      env.DB.prepare("DELETE FROM gold_daily WHERE day_ts < ?").bind(quote.fetchedAt - DAILY_RETENTION_MS),
    ]);
  } catch (_) {
    /* الصمود أهم من السجل */
  }
}

async function readLatest(env) {
  if (!env.DB) return null;
  try {
    const row = await env.DB.prepare(
      "SELECT price, source, source_updated_at, fetched_at FROM last_good_quote WHERE id = 1"
    ).first();
    if (!row) return null;
    return {
      price: Number(row.price),
      symbol: "XAU",
      currency: "USD",
      source: row.source,
      sourceUpdatedAt: Number(row.source_updated_at),
      fetchedAt: Number(row.fetched_at),
      status: "cached",
    };
  } catch (_) {
    return null;
  }
}

/* ---------------- سعر الدولار/الريال ---------------- */
async function readUsdSar(env, ctx) {
  const now = Date.now();
  if (mem.fx && mem.fxUntil > now) return mem.fx;
  const providers = [
    {
      url: "https://api.exchangerate.host/latest?base=USD&symbols=SAR",
      pick: (j) => Number(j?.rates?.SAR),
      source: "exchangerate.host",
    },
    {
      url: "https://open.er-api.com/v6/latest/USD",
      pick: (j) => Number(j?.rates?.SAR),
      source: "open.er-api",
    },
    {
      url: "https://api.frankfurter.dev/v1/latest?base=USD&symbols=SAR",
      pick: (j) => Number(j?.rates?.SAR),
      source: "frankfurter",
    },
  ];
  for (const p of providers) {
    try {
      const j = await fetchJSON(p.url, 3500);
      const rate = p.pick(j);
      if (Number.isFinite(rate) && rate > 3.2 && rate < 4.4) {
        const v = { rate: Math.round(rate * 10000) / 10000, source: p.source, at: Date.now() };
        mem.fx = v;
        mem.fxUntil = now + HOUR;
        if (ctx?.waitUntil) ctx.waitUntil(Promise.resolve());
        return v;
      }
    } catch (_) {
      /* جرّب المزوّد التالي */
    }
  }
  const fallback = { rate: USD_SAR_DEFAULT, source: "peg", at: Date.now() };
  mem.fx = fallback;
  mem.fxUntil = now + 10 * MINUTE;
  return fallback;
}

/* ---------------- السجل ---------------- */
const RANGES = {
  "1h": { minutes: 60, mode: "raw" },
  "24h": { minutes: 24 * 60, mode: "raw" },
  "7d": { minutes: 7 * 24 * 60, mode: "hour" },
  "30d": { minutes: 30 * 24 * 60, mode: "day" },
  "1y": { minutes: 365 * 24 * 60, mode: "month" },
};

async function history(env, requested) {
  const range = Object.hasOwn(RANGES, requested) ? requested : "24h";
  const cfg = RANGES[range];
  if (!env.DB) return { range, points: [], count: 0 };
  const from = Date.now() - cfg.minutes * MINUTE;
  let sql;
  let values = [from];
  if (cfg.mode === "raw") {
    sql = "SELECT ts, price FROM gold_points WHERE ts >= ? ORDER BY ts ASC LIMIT 20000";
  } else if (cfg.mode === "hour") {
    sql =
      "SELECT (ts / 3600000) * 3600000 AS bucket, AVG(price) AS price FROM gold_points " +
      "WHERE ts >= ? GROUP BY bucket ORDER BY bucket ASC LIMIT 2000";
  } else if (cfg.mode === "day") {
    sql =
      "SELECT day_ts AS bucket, close_price AS price FROM gold_daily WHERE day_ts >= ? " +
      "ORDER BY day_ts ASC LIMIT 400";
  } else {
    sql =
      "SELECT month_ts AS bucket, close_price AS price FROM gold_monthly WHERE month_ts >= ? " +
      "ORDER BY month_ts ASC LIMIT 60";
  }
  try {
    const res = await env.DB.prepare(sql).bind(...values).all();
    const points = (res.results || []).map((r) => ({
      ts: Number(r.ts ?? r.bucket),
      price: Number(r.price),
    })).filter((p) => validXau(p.price) && Number.isFinite(p.ts));
    return { range, points, count: points.length, first: points[0]?.price ?? null, last: points.at(-1)?.price ?? null };
  } catch (_) {
    return { range, points: [], count: 0 };
  }
}

/* ---------------- نقاط النهاية ---------------- */
export default {
  async fetch(request, env, ctx) {
    if (request.method === "OPTIONS") return new Response(null, { headers: cors(request, env) });
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (path === "/mgmt-quote" || path === "/quote") {
        const quote = await buildQuote(env, ctx);
        if (!quote) return json(request, env, { error: "no_quote" }, { status: 503 });
        const wantPersist = Date.now() - (mem.lastPersist || 0) > MINUTE;
        if (wantPersist && !quote.cached) {
          mem.lastPersist = Date.now();
          ctx.waitUntil(persist(env, quote));
        }
        return json(request, env, quote, {
          headers: { "Cache-Control": "public, max-age=3, stale-while-revalidate=10" },
        });
      }

      if (path === "/history") {
        const data = await history(env, url.searchParams.get("range") || "24h");
        return json(request, env, data, {
          headers: { "Cache-Control": "public, max-age=20, stale-while-revalidate=60" },
        });
      }

      if (path === "/fx") {
        const fx = await readUsdSar(env, ctx);
        return json(request, env, { usdSar: fx.rate, rate: fx.rate, source: fx.source, at: fx.at }, {
          headers: { "Cache-Control": "public, max-age=600" },
        });
      }

      if (path === "/health") {
        return json(request, env, {
          ok: true,
          sources: [...mem.sources.values()].map((s) => ({ id: s.id, ok: s.ok, at: s.at })),
          quoteAt: mem.quote?.fetchedAt || null,
        });
      }

      return json(request, env, { error: "not_found" }, { status: 404 });
    } catch (_) {
      const cached = await readLatest(env);
      if (cached) return json(request, env, { ...cached, degraded: true });
      return json(request, env, { error: "unavailable" }, { status: 503 });
    }
  },

  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      (async () => {
        mem.quoteUntil = 0; // فرض قراءة جديدة
        const quote = await buildQuote(env, ctx);
        if (quote) await persist(env, quote);
      })().catch(() => undefined)
    );
  },
};
