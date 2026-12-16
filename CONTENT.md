# StreetzOG: jak přidávat obsah

Práce, předměty, obchody a vozidla se přidávají **jen do jednoho souboru: `server/content.js`**.
Server ho při startu načte, zkontroluje a pošle každému hráči. Všechno ostatní se doplní samo.

| Přidáš do `content.js` | Automaticky se objeví |
|---|---|
| **práci** (`jobs`) | příkaz `/<cmd>`, `/help`, nápověda v Settings, text v menu, žlutý sloup + popisek na mapě, $ na minimapě i velké mapě, nápis „type /… to start“, značky zastávek v barvě práce, výplata, statistiky (`/stats`), MISSION FAILED |
| **předmět** (`items`) | inventář (název, popis, ikona z emoji), hotbar, použití (HP / stamina), zahození, sebrání ze země, uložení hráče |
| **zboží v obchodě** (`shops.*.stock`) | menu obchodu (záložka, cena, popis), nákup, `/buy <id>` |
| **vozidlo** (`vehicles`) | jízdní vlastnosti a hitbox na serveru i v klientu, barvy, zaparkovaná auta (`lot`), použití v práci (`vehicle`) |
| **příkaz** (v `core.js`, funkce `regCommand`) | sekce Commands v `/help` |
| **text nápovědy** (`help.extra`, nebo `help: "…"` u práce / předmětu / vozidla) | příslušná sekce okna `/help` |

## Příklad: nová práce „Mechanic“ (bez psaní kódu)

```js
mechanic: {
  type: "route", name: "Mechanic", cmd: "mechanic", icon: "🔧", color: "#ff9a1a",
  desc: "Drive the tow van and fix broken cars.",
  at: { x: 6, z: 9 },                     // kde se práce spouští (nebo název bodu z mapy, např. "JOB")
  spawn: { x: 6, z: 3, yaw: 0 }, vehicle: "van",
  sites: "addresses",                      // "bins", "addresses" nebo vlastní body [[x, z], ...]
  stops: 6, spread: 30, order: "seq",      // "seq" = postupně, "any" = libovolně
  inVehicle: true, radius: 5, slow: 3, hold: 2,
  pay: [120, 140], payMode: "each",        // "each" = za každou zastávku, "end" = vše na konci
  marker: "label",                         // "label" = popisek, "bin" = zelená popelnice
  text: { start: "Mechanic shift started.", progress: "Fix the car at {label} ({n}/{total})",
          paid: "Car fixed +${amount}", finish: "All cars fixed in {secs} s." },
},
```

## Příklad: nový předmět a jeho prodej

```js
// items:
slice: { name: "Pizza slice", stack: 10, use: { hp: 10 }, icon: "🍕" },
// shops.food.stock:
{ item: "slice", price: 6, cat: "hotdogs" },
```

## Nápověda /help
Okno `/help` má 10 sekcí (Jobs, Vehicles, Food & drinks, Shops & items, Controls, Money, Commands, Map, Character, Other). Sekce se plní **samy z registrů**: nová práce se objeví v Jobs, Money, Map a Commands, nové jídlo ve Food & drinks, nové zboží v Shops & items, nové vozidlo ve Vehicles.
Ručně se doplňuje jen to, co z dat nejde odvodit, a to vždy v `content.js` → `help`: ovládání (`controls`), legenda mapy (`map`) a doplňující texty (`extra`, např. `{ section: "other", title: "Garage", text: "…" }`). Novou sekci přidáš do `help.sections`.

## Kontrola (validace)
Při startu serveru se v logu (Render → Logs) objeví:
```
[content] loaded v1: 3 jobs (garbage, pizza, lifeguard), 10 items, 2 shops, 10 vehicles
```
Při chybě vypíše přesně, co je špatně a kde, např.
`[content] ERROR jobs.mechanic: unknown vehicle 'vann'` nebo `shops.food.stock[2]: unknown item 'slice' (add it to items first)`.
Chybná položka se přeskočí, server běží dál. Kontroluje se: povinné hodnoty, čísla, odkazy (vozidlo, předmět, kategorie, bod na mapě), duplicitní příkazy, duplicitní zboží a nastavení nápovědy (neznámá sekce, duplicitní sekce).

## Co zatím vyžaduje kód
- **Nový typ práce** s úplně jinou logikou (ne zastávky, ne plavčík): přidat typ do `JOB_TYPES` a jeho větev v `startJob` / `jobTick` / `jobPub` v `core.js`.
- **Úplně nový vzhled vozidla:** nové vozidlo zatím vypadá jako existující model (`model: "sedan"` atd.).
- **Vlastní kreslená ikona předmětu:** jinak se použije emoji z `icon`.
- **Nová místa na mapě** (budovy, stánky): mapa je zatím v kódu (`W2`).

## Události (pro další systémy)
Server vysílá události: `job_registered`, `job_started`, `job_completed`, `job_failed`, `job_cancelled`, `item_bought`, `item_used`.
Nový systém se na ně jen „přihlásí“ (`this.bus.on("job_completed", …)`), takže není potřeba měnit práce ani obchody. Tak funguje třeba `/stats`.

## Nahrání
`server/content.js` patří na Render spolu se `server/core.js` a `server/server.js`. Klient (`docs/index.html`) se při změně obsahu měnit nemusí.

## Události ve městě (Build 55): `events`
Náhodně se objevují poblíž hráčů (server je plánuje, klient jen kreslí). Nastavení v `content.js` → `events`:

| Pole | Význam |
|---|---|
| `type` | `thief` (kapsář) nebo `dog` (ztracený pes) |
| `reward` | `[min, max]` $: náhodná odměna |
| `bonus` | `{ chance: 0.3, items: [...] }`: šance na jídlo/pití navíc |
| `every` / `first` | `[min, max]` s: interval mezi událostmi u hráče / první po připojení |
| `near` | `[min, max]` m: jak daleko od hráče začne |
| kapsář: `speed`, `burst`, `tired`, `tiredSpeed` | rychlost zloděje (m/s), sprint na začátku, po kolika s se unaví a jak zpomalí (hráč: chůze 5, sprint 8) |
| kapsář: `escape`, `lostFor`, `time`, `keep` | uteče, když je dál než `escape` m po `lostFor` s nebo po `time` s; `keep` = jak dlouho majitel čeká na kabelku |
| pes: `far`, `area`, `time`, `idle` | jak daleko se pes zaběhl, poloměr hledané oblasti, časový limit, jak dlouho majitel čeká na oslovení |

Nová událost stejného typu = nová položka (jiné odměny / rychlosti), žádný nový kód.
