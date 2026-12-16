// =====================================================================================
//  PŘIHLÁŠENÍ: hesla (scrypt + sůl) a ověření CrazyGames tokenu (JWT RS256, veřejný klíč CrazyGames)
//  Bez dalších balíčků - jen vestavěný modul crypto v Node.js.
// =====================================================================================
const crypto = require("crypto");
const CG_KEY_URL = "https://sdk.crazygames.com/publicKey.json";

function hashPw(pw) {
  const salt = crypto.randomBytes(16).toString("hex");
  return { salt, hash: crypto.scryptSync(String(pw), salt, 32).toString("hex") };
}
function checkPw(pw, rec) {
  if (!rec || !rec.salt || !rec.hash) return false;
  const a = crypto.scryptSync(String(pw), rec.salt, 32), b = Buffer.from(rec.hash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const scryptA = (pw, salt) => new Promise((res, rej) => crypto.scrypt(String(pw), salt, 32, (e, k) => (e ? rej(e) : res(k))));
async function hashPwA(pw) { const salt = crypto.randomBytes(16).toString("hex"); return { salt, hash: (await scryptA(pw, salt)).toString("hex") }; } // neblokuje hru
async function checkPwA(pw, rec) { if (!rec || !rec.salt || !rec.hash) return false; const a = await scryptA(pw, rec.salt), b = Buffer.from(rec.hash, "hex"); return a.length === b.length && crypto.timingSafeEqual(a, b); }
const token = (n = 24) => crypto.randomBytes(n).toString("hex"); // náhodný identifikátor (relace, host)
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");

const b64u = (s) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");
function makeCG(opts = {}) {
  let key = opts.key || null, keyT = 0;
  const fetchFn = opts.fetch || globalThis.fetch;
  async function loadKey(force) {
    if (key && !force && (opts.key || Date.now() - keyT < 3600e3)) return key;
    const r = await fetchFn(CG_KEY_URL); const j = await r.json();
    if (!j || !j.publicKey) throw new Error("CrazyGames public key missing"); key = j.publicKey; keyT = Date.now(); return key;
  }
  function verifyWith(tok, pem) {
    const [h, p, s] = String(tok).split("."); if (!h || !p || !s) throw new Error("malformed token");
    const head = JSON.parse(b64u(h).toString()); if (head.alg !== "RS256") throw new Error("unexpected alg " + head.alg);
    const ok = crypto.createVerify("RSA-SHA256").update(h + "." + p).verify(pem, b64u(s)); if (!ok) throw new Error("bad signature");
    const pl = JSON.parse(b64u(p).toString()); if (!pl.userId) throw new Error("token without userId");
    if (pl.exp && pl.exp * 1000 < Date.now()) throw new Error("token expired");
    return pl;
  }
  return async function verifyCG(tok) { // klíč se cachuje 1 h; při neúspěchu se jednou stáhne znovu (CrazyGames ho může změnit)
    try { return verifyWith(tok, await loadKey(false)); } catch (e) { if (/expired|malformed|alg|userId/.test(e.message) || opts.key) throw e; return verifyWith(tok, await loadKey(true)); }
  };
}

module.exports = { hashPw, checkPw, hashPwA, checkPwA, token, sha, makeCG, CG_KEY_URL };
