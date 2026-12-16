const { WebSocketServer } = require("ws");
const { Game } = require("./core.js");
const { createStore } = require("./store.js");
const auth = require("./auth.js");

const store = createStore(); // Upstash / soubor (viz store.js a CRAZYGAMES.md)
const game = new Game({ store, auth: { ...auth, verifyCG: auth.makeCG() }, requirePassword: true });
console.log("[store] " + store.kind + (store.persistent ? " (persistent)" : " (NOT persistent)"));
const wss = new WebSocketServer({ port: process.env.PORT || 8080, maxPayload: 4096 });

const perIp = new Map(), MAX_PER_IP = +process.env.MAX_PER_IP || 12; // víc spojení z jedné adresy = zahlcení (falešné účty); škola / rodina za jednou IP se vejde
wss.on("connection", (ws, req) => {
  const ip = String((req && req.headers["x-forwarded-for"]) || (req && req.socket.remoteAddress) || "?").split(",")[0].trim();
  if ((perIp.get(ip) || 0) >= MAX_PER_IP) { try { ws.close(1008, "too many connections"); } catch {} return; }
  perIp.set(ip, (perIp.get(ip) || 0) + 1); ws.on("close", () => { const n = (perIp.get(ip) || 1) - 1; if (n > 0) perIp.set(ip, n); else perIp.delete(ip); });
  ws.alive = true; ws.on("pong", () => (ws.alive = true));
  const send = (o) => ws.readyState === 1 && ws.send(JSON.stringify(o));
  const raw = (s) => { if (ws.readyState === 1 && ws.bufferedAmount < 512 * 1024) ws.send(s); }; // pomalé připojení: stav světa se přeskočí, nehromadí se
  const h = game.connect(send, raw, () => { try { ws.terminate(); } catch {} });
  let n = 0, t0 = Date.now();
  ws.on("message", (data) => {
    const now = Date.now(); if (now - t0 > 1000) { t0 = now; n = 0; } if (++n > 90) return; // ochrana proti zahlcení zprávami
    let m;
    try { m = JSON.parse(data); } catch { return; }
    try { game.msg(h, m); } catch (e) { console.error("msg error", m && m.t, e); } // chyba v jedné zprávě nesmí shodit server
  });
  ws.on("close", () => { try { game.disconnect(h); } catch (e) { console.error("disconnect error", e); } });
  ws.on("error", () => {});
});

setInterval(() => { try { game.tick(); } catch (e) { console.error("tick error", e); } }, 66);
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; try { ws.ping(); } catch {} } }, 15000); // mrtvá spojení (telefon zhasl, výpadek sítě) se odpojí
process.on("uncaughtException", (e) => console.error("uncaught", e));
process.on("unhandledRejection", (e) => console.error("unhandled", e));
let stopping = false;
async function shutdown(sig) { // Render posílá SIGTERM při každém deployi / restartu: nejdřív uložit všechny hráče
  if (stopping) return; stopping = true; console.log("[server] " + sig + " - saving players...");
  try { await Promise.race([game.saveAll(), new Promise((r) => setTimeout(r, 8000))]); if (store.flushNow) store.flushNow(); } catch (e) { console.error("save on shutdown failed", e); }
  process.exit(0);
}
process.on("SIGTERM", () => shutdown("SIGTERM")); process.on("SIGINT", () => shutdown("SIGINT"));
console.log("Server running on port " + (process.env.PORT || 8080));
