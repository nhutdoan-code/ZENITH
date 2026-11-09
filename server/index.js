// Máy chủ Zenith Books: API + (khi đã build) phục vụ luôn giao diện web từ ../dist
// Chạy: cd server && npm install && npm start   (cấu hình qua biến môi trường — xem ../.env.example)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { db, pool } from "./lib/db.js";
import { migrate } from "./lib/migrate.js";
import { clientIp, httpError, rateLimit, readBuffer, readJson, sendJson } from "./lib/http.js";
import * as auth from "./lib/auth.js";
import { applyPut, changesFor, stateFor } from "./lib/state.js";
import * as points from "./lib/points.js";
import * as actions from "./lib/actions.js";
import { seedAll } from "./lib/seed.js";
import * as checkout from "./lib/checkout.js";
import { cancelBySystem, cancelOwnOrder, transitionOrder } from "./lib/orders.js";
import * as payService from "./lib/payments/service.js";
import { bankInstructions, enabledMethods } from "./lib/payments/providers.js";
import { handleVnpay, confirmMock } from "./lib/payments/webhooks.js";
import { AppError } from "./lib/errors.js";

const PORT = Number(process.env.PORT) || 3001;
const DIST = path.join(import.meta.dirname, "..", "dist");
const PROD = process.env.NODE_ENV === "production";


const requireUser = (u) => { if (!u) throw httpError(401, "login_required"); return u; };
const requireAdmin = (u) => { requireUser(u); if (u.role !== "admin") throw httpError(403, "forbidden"); return u; };
const limit = (req, name, max, windowMs) => { if (!rateLimit(`${name}:${clientIp(req)}`, max, windowMs)) throw httpError(429, "too_many_requests"); };

function securityHeaders(res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  if (auth.cookieSecure()) res.setHeader("Strict-Transport-Security", "max-age=15552000");
}
// Chặn gửi chéo trang (CSRF): yêu cầu thay đổi dữ liệu phải đến từ chính website này
function originCheck(req) {
  const o = req.headers.origin;
  if (!o) return;
  let host;
  try { host = new URL(o).host; } catch { throw httpError(403, "forbidden"); }
  if (host !== (req.headers["x-forwarded-host"] || req.headers.host)) throw httpError(403, "forbidden");
}

const MIME_STATIC = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".json": "application/json", ".webp": "image/webp", ".woff2": "font/woff2", ".txt": "text/plain" };
function serveStatic(req, res, pathname) {
  if (!fs.existsSync(DIST)) return sendJson(res, 404, { error: "frontend_not_built" });
  let file = path.normalize(path.join(DIST, decodeURIComponent(pathname)));
  if (!file.startsWith(DIST)) return sendJson(res, 403, { error: "forbidden" });
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, "index.html"); // SPA
  const immutable = file.includes(`${path.sep}assets${path.sep}`);
  res.writeHead(200, { "Content-Type": MIME_STATIC[path.extname(file)] || "application/octet-stream", "Cache-Control": immutable ? "public, max-age=31536000, immutable" : "no-cache" });
  fs.createReadStream(file).pipe(res);
}

async function handle(req, res) {
  const url = new URL(req.url, "http://localhost");
  const p = url.pathname;
  const m = req.method;
  securityHeaders(res);
  if (!p.startsWith("/api/")) return serveStatic(req, res, p);
  if (m !== "GET" && m !== "HEAD") originCheck(req);
  const user = await auth.userFromRequest(req);
  let g;

  if (p === "/api/health" || p === "/health") return sendJson(res, 200, { ok: true, time: Date.now() });
  if (p === "/api/ready" || p === "/ready") { await db.one("SELECT 1"); return sendJson(res, 200, { ok: true, db: "up" }); }

  // ----- khởi tạo & đồng bộ -----
  if (p === "/api/bootstrap" && m === "GET") {
    if (user) await auth.maybeStatement(user);
    return sendJson(res, 200, {
      me: user ? await auth.meView(user) : null,
      state: await stateFor(user),
      config: { payments: { methods: enabledMethods(), bank: bankInstructions() }, voices: actions.VOICES, ttsConfigured: user?.role === "admin" ? !!(process.env.AZURE_SPEECH_KEY && process.env.AZURE_SPEECH_REGION) : false },
      time: Date.now(),
    });
  }
  if (p === "/api/state" && m === "GET") {
    const keys = (url.searchParams.get("keys") || "").split(",").filter(Boolean);
    return sendJson(res, 200, { state: await stateFor(user, keys.length ? keys : null), time: Date.now() });
  }
  if (p === "/api/changes" && m === "GET") {
    return sendJson(res, 200, { state: await changesFor(user, Number(url.searchParams.get("since")) || 0), me: user ? await auth.meView(user) : null, time: Date.now() });
  }
  if ((g = p.match(/^\/api\/state\/([^/]+)$/)) && m === "PUT") {
    requireUser(user);
    limit(req, "put", Number(process.env.RATE_PUT_MAX) || 240, 60000);
    return sendJson(res, 200, await applyPut(decodeURIComponent(g[1]), await readJson(req), user));
  }

  // ----- tài khoản -----
  if (p === "/api/auth/register" && m === "POST") {
    limit(req, "register", Number(process.env.RATE_REGISTER_MAX) || 10, 3600000);
    const row = await auth.register(await readJson(req, 100000));
    await auth.startSession(res, row.id);
    return sendJson(res, 200, await auth.meView(row));
  }
  if (p === "/api/auth/login" && m === "POST") {
    const body = await readJson(req, 100000);
    limit(req, "login", 30, 600000);
    if (!rateLimit(`loginmail:${String(body.email || "").toLowerCase()}`, 8, 600000)) throw httpError(429, "too_many_requests");
    const row = await auth.login(body);
    await auth.startSession(res, row.id);
    return sendJson(res, 200, await auth.meView(row));
  }
  if (p === "/api/auth/logout" && m === "POST") { await auth.endSession(req, res); return sendJson(res, 200, { ok: true }); }
  if (p === "/api/me") {
    requireUser(user);
    if (m === "GET") return sendJson(res, 200, await auth.meView(user));
    if (m === "PATCH") return sendJson(res, 200, await auth.meView(await auth.patchMe(user, await readJson(req, 1000000))));
    if (m === "DELETE") {
      await auth.deleteAccount(user, await readJson(req, 100000));
      await auth.endSession(req, res);
      return sendJson(res, 200, { ok: true });
    }
  }
  if (p === "/api/me/password" && m === "POST") { await auth.changePassword(requireUser(user), await readJson(req, 100000), auth.sessionHashOf(req)); return sendJson(res, 200, { ok: true }); }
  if (p === "/api/me/author-request" && m === "POST") {
    const body = await readJson(req, 100000);
    return sendJson(res, 200, await auth.meView(await auth.requestAuthor(requireUser(user), body, body.lang)));
  }
  if ((g = p.match(/^\/api\/admin\/users\/([^/]+)\/author-status$/)) && m === "POST") {
    requireAdmin(user);
    await auth.decideAuthor(decodeURIComponent(g[1]), (await readJson(req, 10000)).status);
    return sendJson(res, 200, { ok: true });
  }

  // ----- mua sắm & Znit -----
  if (p === "/api/orders" && m === "POST") {
    limit(req, "order", Number(process.env.RATE_ORDER_MAX) || 30, 3600000);
    const body = await readJson(req, 200000);
    body.idempotencyKey = body.idempotencyKey ?? req.headers["idempotency-key"];
    return sendJson(res, 200, await checkout.createOrder(requireUser(user), body, { ip: clientIp(req) }));
  }
  if (p === "/api/vouchers/validate" && m === "POST") {
    requireUser(user);
    const b = await readJson(req, 20000);
    try { return sendJson(res, 200, await checkout.previewVoucher(user, b)); }
    catch (e) { if (e instanceof AppError && e.status < 500) return sendJson(res, 200, { ok: false, error: e.code, ...e.extra }); throw e; }
  }
  if (p === "/api/points/me" && m === "GET") return sendJson(res, 200, await points.meSummary(requireUser(user).id));
  if (p === "/api/points/checkin" && m === "POST") {
    const r = await points.claimCheckin(requireUser(user).id);
    if (!r) throw httpError(409, "already_checked_in");
    return sendJson(res, 200, { ok: true, ...r });
  }
  if (p === "/api/points/frames/buy" && m === "POST") {
    const r = await points.buyFrame(requireUser(user).id, (await readJson(req, 10000)).id);
    return sendJson(res, r.ok ? 200 : 400, r);
  }
  if (p === "/api/points/frames/equip" && m === "POST") return sendJson(res, 200, { ok: await points.equipFrame(requireUser(user).id, (await readJson(req, 10000)).id) });
  if (p === "/api/points/vouchers/redeem" && m === "POST") {
    const r = await points.redeemVoucher(requireUser(user).id, (await readJson(req, 10000)).id);
    return sendJson(res, r.ok ? 200 : 400, r);
  }

  // ----- vòng đời đơn hàng & thanh toán -----
  if ((g = p.match(/^\/api\/orders\/([^/]+)\/cancel$/)) && m === "POST") return sendJson(res, 200, { order: await cancelOwnOrder(requireUser(user), decodeURIComponent(g[1])) });
  if ((g = p.match(/^\/api\/payments\/([^/]+)\/retry$/)) && m === "POST") return sendJson(res, 200, await payService.retry(requireUser(user), decodeURIComponent(g[1]), { ip: clientIp(req) }));
  if (p === "/api/payments/vnpay/ipn" && m === "GET") return sendJson(res, 200, (await handleVnpay(Object.fromEntries(url.searchParams))).rsp);
  if (p === "/api/payments/vnpay/return" && m === "GET") {
    const r = await handleVnpay(Object.fromEntries(url.searchParams));
    return sendJson(res, 200, { ok: r.rsp.RspCode === "00" || r.rsp.RspCode === "02", status: r.status || null, orderId: r.orderId || null, code: r.rsp.RspCode });
  }
  if (p === "/api/payments/mock/confirm" && m === "POST") return sendJson(res, 200, await confirmMock(requireUser(user), await readJson(req, 10000)));
  if ((g = p.match(/^\/api\/admin\/orders\/([^/]+)\/status$/)) && m === "POST") {
    requireAdmin(user);
    return sendJson(res, 200, { order: await transitionOrder(decodeURIComponent(g[1]), String((await readJson(req, 10000)).status)) });
  }
  if ((g = p.match(/^\/api\/admin\/payments\/([^/]+)\/(mark-paid|refund)$/)) && m === "POST") {
    requireAdmin(user);
    const id = decodeURIComponent(g[1]);
    if (g[2] === "mark-paid") return sendJson(res, 200, await payService.markPaidManual(user, id));
    const b = await readJson(req, 10000);
    return sendJson(res, 200, await payService.refund(user, id, b.amount, b.reason));
  }

  // ----- truyện cộng đồng & sách nói -----
  if ((g = p.match(/^\/api\/stories\/([^/]+)\/hot$/)) && m === "POST") {
    limit(req, "hot", 120, 60000);
    return sendJson(res, 200, await actions.trackHot(user, decodeURIComponent(g[1])));
  }
  if ((g = p.match(/^\/api\/chapters\/([^/]+)\/(read|unlock|ad-pass)$/)) && m === "POST") {
    const id = decodeURIComponent(g[1]);
    if (g[2] === "read") return sendJson(res, 200, await actions.readReward(requireUser(user), id));
    if (g[2] === "unlock") return sendJson(res, 200, await actions.unlockChapter(requireUser(user), id));
    limit(req, "adpass", 30, 60000);
    return sendJson(res, 200, await actions.adPass(id));
  }
  if ((g = p.match(/^\/api\/audio\/([^/]+)\/play$/)) && m === "POST") {
    limit(req, "play", 120, 60000);
    return sendJson(res, 200, await actions.addAudioPlay(decodeURIComponent(g[1])));
  }
  if (p === "/api/admin/tts" && m === "POST") {
    requireAdmin(user);
    const b = await readJson(req, 200000);
    return sendJson(res, 200, await actions.synthesize({ text: b.text, voice: b.voice, rate: b.rate }));
  }
  if (p === "/api/admin/media" && m === "POST") {
    requireAdmin(user);
    return sendJson(res, 200, actions.saveMedia(url.searchParams.get("name") || "", await readBuffer(req, actions.MAX_MEDIA)));
  }
  if ((g = p.match(/^\/api\/media\/([^/]+)$/)) && m === "GET") return actions.streamMedia(req, res, g[1]);

  throw httpError(404, "not_found");
}

const server = http.createServer(async (req, res) => {
  try { await handle(req, res); } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    if (!res.headersSent) sendJson(res, status, status === 500 ? { error: "server_error" } : { error: e.message, ...(e.extra || {}) });
    else res.end();
  }
});
await migrate(); // áp dụng migration chưa chạy
await seedAll();
// Thanh toán online quá hạn → huỷ, hoàn kho (chạy khi khởi động và mỗi 2 phút)
const expireJob = () => payService.expireStale(cancelBySystem).catch((e) => console.error("Dọn thanh toán quá hạn lỗi:", e.message));
await expireJob();
setInterval(expireJob, 120000).unref();
setInterval(() => auth.purgeSessions().catch((e) => console.error("Dọn phiên lỗi:", e.message)), 3600000).unref();
server.listen(PORT, () => {
  console.log(`Zenith Books chạy tại http://localhost:${PORT} (${PROD ? "production" : "development"})`);
  if (!fs.existsSync(DIST)) console.log("Giao diện chưa build (dist/). Dev: chạy `npm run dev` ở thư mục gốc; Production: `npm run build`.");
});
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, async () => { server.close(); await pool.end(); process.exit(0); });
