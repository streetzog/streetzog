// =====================================================================================
//  ÚLOŽIŠTĚ POSTUPU HRÁČŮ (účty, peníze, inventář, statistiky, pozice, přihlášení)
//  Vybírá se samo podle proměnných prostředí na Renderu:
//    UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN  -> Upstash Redis (zdarma, data přežijí restart i nový deploy)
//    STORE_FILE=/cesta/k/souboru.json                    -> soubor (např. placený Persistent Disk na Renderu)
//    nic                                                   -> soubor ./data/streetzog.json (na Render Free se při restartu SMAŽE)
//  Všechny metody jsou asynchronní: get(key) -> objekt | null, set(key, obj), del(key)
// =====================================================================================
const fs = require("fs"), path = require("path");

class MemoryStore {
  constructor() { this.m = new Map(); this.kind = "memory"; this.persistent = false; }
  async get(k) { const v = this.m.get(k); return v === undefined ? null : JSON.parse(v); }
  async set(k, v) { this.m.set(k, JSON.stringify(v)); }
  async del(k) { this.m.delete(k); }
}

class FileStore { // celý obsah v jednom JSON; zápis atomicky (dočasný soubor + přejmenování), aby se soubor nikdy nepoškodil
  constructor(file) {
    this.file = file; this.kind = "file"; this.persistent = true; this.m = new Map(); this.t = null;
    try { fs.mkdirSync(path.dirname(file), { recursive: true }); } catch {}
    try { const o = JSON.parse(fs.readFileSync(file, "utf8")); for (const k in o) this.m.set(k, JSON.stringify(o[k])); }
    catch (e) { if (e.code !== "ENOENT") { const bad = file + ".broken-" + Date.now(); try { fs.copyFileSync(file, bad); } catch {} console.error("[store] save file unreadable, kept a copy as " + bad + ":", e.message); } }
  }
  async get(k) { const v = this.m.get(k); return v === undefined ? null : JSON.parse(v); }
  async set(k, v) { this.m.set(k, JSON.stringify(v)); this.schedule(); }
  async del(k) { this.m.delete(k); this.schedule(); }
  schedule() { if (!this.t) this.t = setTimeout(() => this.flushNow(), 1500); }
  flushNow() {
    clearTimeout(this.t); this.t = null;
    const o = {}; for (const [k, v] of this.m) o[k] = JSON.parse(v);
    const tmp = this.file + ".tmp";
    try { fs.writeFileSync(tmp, JSON.stringify(o)); fs.renameSync(tmp, this.file); } catch (e) { console.error("[store] write failed:", e.message); }
  }
}

class UpstashStore { // Redis přes HTTPS (bez dalších balíčků); při výpadku sítě 3 pokusy
  constructor(url, token, fetchFn) { this.url = url.replace(/\/+$/, ""); this.token = token; this.kind = "upstash"; this.persistent = true; this.f = fetchFn || globalThis.fetch; }
  async cmd(args) {
    let last;
    for (let i = 0; i < 3; i++) {
      try {
        const r = await this.f(this.url, { method: "POST", headers: { Authorization: "Bearer " + this.token, "Content-Type": "application/json" }, body: JSON.stringify(args) });
        const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || "HTTP " + r.status); return j.result;
      } catch (e) { last = e; await new Promise((res) => setTimeout(res, 200 * (i + 1))); }
    }
    throw last;
  }
  async get(k) { const v = await this.cmd(["GET", "sz:" + k]); return v == null ? null : JSON.parse(v); }
  async set(k, v) { await this.cmd(["SET", "sz:" + k, JSON.stringify(v)]); }
  async del(k) { await this.cmd(["DEL", "sz:" + k]); }
}

function createStore(env = process.env) {
  if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) return new UpstashStore(env.UPSTASH_REDIS_REST_URL, env.UPSTASH_REDIS_REST_TOKEN);
  const s = new FileStore(env.STORE_FILE || path.join(__dirname, "data", "streetzog.json"));
  if (!env.STORE_FILE) { s.persistent = false; console.warn("[store] WARNING: saving to " + s.file + " - on Render Free this file is wiped on every restart/deploy. Set UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN (free) to keep player progress."); }
  return s;
}

module.exports = { MemoryStore, FileStore, UpstashStore, createStore };
