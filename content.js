// =====================================================================================
//  STREETZOG – OBSAH HRY (jediný zdroj pravdy)
//  Práce, předměty, obchody a vozidla se přidávají JEN SEM. Server si soubor načte při startu,
//  zkontroluje ho (validace) a pošle ho každému hráči. Klient z něj sám postaví:
//  značky prací na mapě, /help, nápovědu v nastavení, menu, obchody, ikony, názvy předmětů, statistiky.
//  Návod: viz CONTENT.md
// =====================================================================================
(function (root) {
  const CONTENT = {
    version: 1,

    // ---------------------------------------------------------------- PŘEDMĚTY
    // stack = max. kusů v jednom slotu · use = co předmět doplní (hp / st) · gun / melee = zbraň · nodrop = nejde zahodit
    // icon = emoji pro ikonu (pokud předmět nemá vlastní kreslenou ikonu v klientu) · note = krátký popis v UI
    items: {
      fist: { name: "Fists", melee: true, nodrop: true, stack: 1, icon: "✊" },
      pistol: { name: "Pistol", gun: true, stack: 1, icon: "🔫", note: "Handgun" },
      ammo: { name: "9mm ammo", stack: 120, icon: "🔸" },
      rbuoy: { name: "Rescue buoy", stack: 1, nodrop: true, icon: "🛟", note: "Lifeguard gear" },
      // jídlo = HP, pití = stamina; po jídle/pití chvíli nejde další (cooldown v sekundách, společný pro jídlo / pro pití)
      pretzel: { name: "Pretzel", stack: 10, use: { hp: 15 }, icon: "🥨", help: "small snack" },
      hotdog: { name: "Hot dog", stack: 10, use: { hp: 30 }, icon: "🌭", help: "proper meal" },
      water: { name: "Water", stack: 10, use: { st: 25 }, icon: "💧", help: "cheap refresh" },
      soda: { name: "Soda", stack: 10, use: { st: 40 }, icon: "🥤", help: "sugar boost" },
      coffee: { name: "Coffee", stack: 10, use: { st: 60 }, icon: "☕", help: "big boost" },
      // starší zboží (už se neprodává) – zůstává kvůli starým inventářům hráčů
      burger: { name: "Burger", stack: 10, use: { hp: 15 }, icon: "🍔", legacy: true },
    },

    // ---------------------------------------------------------------- OBCHODY
    // where: "interior" = uvnitř obchodu se zbraněmi · "stands" = u stánků (W2.STANDS)
    // stock: item = ID předmětu · price · cat = záložka · gives = co hráč dostane (výchozí 1 kus) · once = jen jednou · cap = max. celkem v inventáři
    shops: {
      gunshop: {
        name: "Gun shop", where: "interior",
        cats: [{ id: "handgun", name: "Handgun" }, { id: "smg", name: "SMG" }, { id: "rifle", name: "Assault Rifle" }],
        stock: [
          { item: "pistol", price: 500, cat: "handgun", note: "comes with 24 rounds", gives: [["pistol", 1], ["ammo", 24]], once: true },
          { item: "ammo", price: 50, cat: "handgun", label: "9mm ammo x24", gives: [["ammo", 24]], cap: 120 },
        ],
      },
      food: {
        name: "Hot dog stand", where: "stands",
        cats: [{ id: "hotdogs", name: "Food" }, { id: "drinks", name: "Drinks" }],
        stock: [
          { item: "pretzel", price: 11, cat: "hotdogs" },
          { item: "hotdog", price: 20, cat: "hotdogs" },
          { item: "water", price: 6, cat: "drinks" },
          { item: "soda", price: 12, cat: "drinks" },
          { item: "coffee", price: 20, cat: "drinks" },
        ],
      },
    },

    // ---------------------------------------------------------------- PRÁCE
    // type "route" = jízda po zastávkách (stačí vyplnit čísla, žádný nový kód) · type "lifeguard" = vlastní logika plavčíka
    // at = místo spuštění: název bodu z mapy (W2) nebo { x, z } · spawn = kde se objeví vozidlo
    // sites = odkud brát zastávky: "bins" (popelnice), "addresses" (adresy domů) nebo pole [[x, z], ...]
    // order "any" = libovolné pořadí, "seq" = jedna po druhé · inVehicle = zastávka platí jen ve vozidle
    // radius / slow / hold = jak blízko, max. rychlost (m/s) a kolik sekund se čeká · payMode "end" = vše na konci, "each" = za každou zastávku
    // texty: {done} {total} {n} {label} {secs} {amount} se doplní samy
    jobs: {
      garbage: {
        type: "route", name: "Garbage collector", cmd: "garbage", icon: "🗑", color: "#39e07a",
        desc: "Drive the garbage truck and empty the marked bins.",
        at: "JOB", spawn: { at: "SPAWN", yaw: -Math.PI / 2 }, vehicle: "garbage",
        sites: "bins", stops: 12, spread: 28, minFromStart: 15, order: "any", inVehicle: true, radius: 6.5, slow: 2.5, hold: 3,
        pay: [160, 170], payMode: "end", marker: "bin",
        text: { start: "You got a garbage truck. Stop next to each marked bin to empty it.", progress: "Empty the marked bins: {done}/{total}", step: "Bin emptied ({done}/{total})", paid: "Route complete: +${amount}", finish: "Garbage route finished in {secs} s. Truck returned." },
      },
      pizza: {
        type: "route", name: "Pizza delivery", cmd: "pizza", icon: "🍕", color: "#ff4de3",
        desc: "Deliver pizzas on a scooter to customers around the city.",
        at: { x: 36, z: -5.4 }, spawn: { x: 36, z: 0.5, yaw: Math.PI / 2 }, vehicle: "scooter",
        sites: "addresses", stops: 10, spread: 55, order: "seq", inVehicle: false, radius: 4.5, slow: 3, hold: 1.5,
        pay: [145, 155], payMode: "each", marker: "label",
        text: { start: "You got a delivery scooter. The customer's address is on the map.", progress: "Deliver the pizza to {label} ({n}/{total})", paid: "Pizza delivered +${amount}", finish: "All pizzas delivered in {secs} s. Total ${total}." },
      },
      lifeguard: {
        type: "lifeguard", name: "Lifeguard", cmd: "lifeguard", icon: "🛟", color: "#ff2a2a",
        desc: "Watch the beach and rescue swimmers in trouble (talk to the head lifeguard for the rules).",
        at: "LGJOB", gear: "rbuoy", payText: "$30-50 per rescue",
        shift: 300000, pay: [30, 50], fast: [10, 20], fastMs: 45000, bonus: [20, 30], first: 30000, gap: [100000, 140000], crit: 75000, fail: 150000,
      },
    },

    // ---------------------------------------------------------------- VOZIDLA
    // hw / hl = půl šířky / půl délky (= hitbox) · max = m/s · acc, steer, hs, wb, brk = jízdní vlastnosti
    // model = podle čeho se vozidlo nakreslí (výchozí = stejné ID) · palette = barvy · color = pevná barva
    // lot = kolikrát se objeví mezi zaparkovanými auty (0 = jen pro práce)
    vehicles: {
      hatch: { name: "Compact", cls: "Economy", hw: 0.86, hl: 1.85, max: 20, acc: 5.2, steer: 0.5, hs: 0.85, wb: 2.3, brk: 14, lot: 4, palette: [0x8a8f7a, 0xb0a48a, 0x7a8896, 0x9a7a6a, 0xcfcfc4] },
      van: { name: "Van", cls: "Economy", hw: 1.05, hl: 2.35, max: 18, acc: 4.2, steer: 0.42, hs: 0.85, wb: 3.2, brk: 13, lot: 3, palette: [0xdcdcd4, 0x8c9aa5, 0xa89878] },
      sedan: { name: "Sedan", cls: "Standard", hw: 0.97, hl: 2.2, max: 27, acc: 9, steer: 0.55, hs: 0.75, wb: 2.6, brk: 20, lot: 4, palette: [0x2e6fb7, 0x2f8f5b, 0xeeeeee, 0x222222, 0xc0392b, 0x6a6f78] },
      taxi: { name: "Taxi", cls: "Standard", hw: 0.97, hl: 2.2, max: 28, acc: 9.5, steer: 0.55, hs: 0.75, wb: 2.6, brk: 21, lot: 2, color: 0xe0c341 },
      pickup: { name: "Pickup", cls: "Standard", hw: 1.05, hl: 2.5, max: 25, acc: 8, steer: 0.5, hs: 0.78, wb: 3.0, brk: 19, lot: 2, palette: [0xc0392b, 0x2f8f5b, 0xe67e22, 0x2e6fb7, 0xeeeeee] },
      suv: { name: "SUV", cls: "Standard", hw: 1.02, hl: 2.3, max: 26, acc: 8.5, steer: 0.5, hs: 0.78, wb: 2.9, brk: 20, lot: 3, palette: [0x222222, 0x3a4a5a, 0x6a2f2f, 0xeeeeee, 0x2f5f4a] },
      muscle: { name: "Muscle car", cls: "Performance", hw: 1.05, hl: 2.35, max: 36, acc: 13.5, steer: 0.55, hs: 0.6, wb: 2.8, brk: 26, lot: 2, palette: [0xe0c341, 0xc0392b, 0xe67e22, 0x1a1a1a] },
      sport: { name: "Sports car", cls: "Performance", hw: 1.0, hl: 2.2, max: 42, acc: 16.5, steer: 0.62, hs: 0.5, wb: 2.5, brk: 30, lot: 2, palette: [0xe84a9a, 0x1fb0e0, 0xff3b30, 0xf2f2f2, 0x7a3fd0] },
      garbage: { name: "Garbage truck", cls: "Job", hw: 1.2, hl: 3.7, max: 15, acc: 5.5, steer: 0.66, hs: 0.6, wb: 3.3, brk: 16, lot: 0, color: 0x2f8f5b },
      scooter: { name: "Scooter", cls: "Job", hw: 0.42, hl: 1.12, max: 18, acc: 7, steer: 0.7, hs: 0.6, wb: 1.3, brk: 16, lot: 0, color: 0xd63a2a },
    },

    // ---------------------------------------------------------------- UDÁLOSTI VE MĚSTĚ (Build 55)
    // Náhodně se objevují poblíž hráčů. reward = [min, max] $ (náhodně) · bonus = šance na předmět navíc
    // every = [min, max] s mezi událostmi u jednoho hráče · first = první událost po připojení
    events: {
      thief: {
        type: "thief", name: "Pickpocket", icon: "👜", every: [150, 280], first: [50, 100],
        near: [18, 70], speed: 5.6, burst: 6.6, tired: 30, tiredSpeed: 4.6, escape: 60, lostFor: 9, time: 120, keep: 180,
        reward: [40, 90], bonus: { chance: 0.3, items: ["hotdog", "water", "soda", "coffee", "pretzel"] },
        help: "Someone snatches a bag on the street. Chase the thief (sprint, or knock him over with a car), punch or tackle him (E) and he drops the bag. Bring it back to the owner (green marker) for a reward.",
      },
      dog: {
        type: "dog", name: "Lost dog", icon: "🐕", every: [180, 320], first: [100, 160],
        near: [14, 40], far: [55, 110], area: 26, time: 360, idle: 150,
        reward: [40, 90], bonus: { chance: 0.3, items: ["hotdog", "water", "soda", "coffee", "pretzel"] },
        help: "A worried owner (yellow ? marker) lost their dog. Talk to them (E), search the yellow circle on the map, walk up calmly - running or driving close scares the dog away - call it (E), put it on the leash (E) and walk it back.",
      },
    },

    // ---------------------------------------------------------------- NÁPOVĚDA (/help)
    // Sekce s "auto" se plní SAMY z registrů výše (práce, vozidla, jídlo, obchody, příkazy...).
    // Sem se píše jen to, co se z dat odvodit nedá: ovládání, pravidla a systémy bez registru (extra).
    // Nová položka nápovědy = 1 řádek do "extra" (section = id sekce). Práce / předmět / vozidlo může mít i vlastní "help": "text".
    help: {
      sections: [
        { id: "jobs", title: "Jobs", icon: "💼", auto: "jobs", intro: "Stand on a yellow $ spot and type the job's command in the chat. Finish the task to get paid. If you die or your job vehicle is wrecked, the mission fails." },
        { id: "vehicles", title: "Vehicles & cars", icon: "🚗", auto: "vehicles", intro: "Any parked car can be driven: walk up to it and press E (USE / CAR on a phone). Job vehicles are given to you when a job starts." },
        { id: "food", title: "Food & drinks", icon: "🌭", auto: "food", intro: "Buy at a stand, then use it from your bag or hotbar. Food restores health, drinks restore stamina. After eating you can eat again in 5 s, after drinking you can drink again in 12 s. Nothing is used up if your health / stamina is already full." },
        { id: "shops", title: "Shops & items", icon: "🛒", auto: "shops" },
        { id: "controls", title: "Controls", icon: "🎮", auto: "controls" },
        { id: "money", title: "Money & rewards", icon: "💵", auto: "money", intro: "Your money is shown in the top right corner." },
        { id: "commands", title: "Commands", icon: "⌨", auto: "commands", intro: "Type commands in the chat (Enter / CHAT button)." },
        { id: "map", title: "Map & places", icon: "🗺", auto: "map", intro: "Open the big map with M (or tap the minimap). Tap the map to set a waypoint." },
        { id: "character", title: "Character & stats", icon: "❤", auto: "character" },
        { id: "other", title: "Other systems", icon: "✨", auto: "other" },
      ],
      controls: {
        pc: [["W A S D", "walk / drive"], ["Mouse", "look around (click to lock the cursor)"], ["Shift", "sprint (uses stamina)"], ["Space", "jump · handbrake in a car · surface when diving"], ["E", "use: enter / exit vehicle, shops, pick up, talk"], ["F / left click", "punch / shoot"], ["1-4", "hotbar slots"], ["I", "inventory (bag)"], ["G", "drop the item in your hand"], ["M", "big map"], ["Enter", "chat and commands"], ["Ctrl / C", "dive while swimming"], ["Q / R", "left / right indicator"], ["H", "horn"], ["J", "hazard lights"], ["Esc", "close windows / exit /cam"]],
        touch: [["Left stick", "walk / steer"], ["Drag the screen", "look around"], ["RUN", "sprint (uses stamina)"], ["JUMP / UP", "jump · surface when diving"], ["USE", "enter vehicle, shops, pick up, talk (the button shows what it does)"], ["PUNCH / FIRE", "punch / shoot"], ["DIVE", "dive while swimming"], ["GAS / BRAKE / HAND", "drive, brake / reverse, handbrake"], ["BAG", "inventory · tap hotbar slots 1-4 to hold items"], ["Minimap", "tap to open the big map"], ["CHAT", "chat and commands"], ["3-finger tap", "exit /cam"]],
      },
      // legenda mapy: [značka, barva, tvar (circle / square / arrow / dot / ring), popis] – kreslí se stejně jako na mapě
      map: [["$", "#ffd23f", "circle", "Job spot - type the job command there"], ["G", "#ff5a4d", "circle", "Gun shop entrance"], ["🌭", "#ff9f1a", "circle", "Food stand"], ["P", "#1a4fd1", "square", "Parking lot with cars"],
        ["", "#ffffff", "arrow", "You (points where you look)"], ["", "#ffffff", "dot", "Other players"], ["", "#aab4c2", "dot", "Cars"], ["", "#9aa6c0", "dot", "People in the city"],
        ["", "#ffd23f", "dot", "Your job target"], ["", "#ff4de3", "dot", "Your waypoint (tap the big map)"], ["", "#ff2a2a", "dot", "Thief on the run / swimmer in trouble"], ["", "#ffd23f", "ring", "Search area (lost dog)"], ["", "#5fd35f", "dot", "Money or item on the ground"]],
      extra: [
        { section: "money", title: "Knocked out", text: "If you get knocked out you lose 2-10 % of your money. It drops on the ground where you fell - anyone can pick it up. Your items are safe." },
        { section: "money", title: "Street events: pickpocket", text: "Now and then a thief snatches someone's bag near you (red marker). Catch him, grab the bag and return it to the owner - you get a random reward ($40-90, sometimes food or a drink too)." },
        { section: "money", title: "Street events: lost dog", text: "Look for a worried person with a yellow ? marker. Find their dog in the marked area, approach slowly (running or cars scare it), call it with E, leash it and walk it back for a reward." },
        { section: "money", title: "Money on the ground", text: "Defeated pedestrians sometimes drop a few dollars. Walk over money to pick it up." },
        { section: "character", title: "Health", text: "Red bar. You lose health in fights, crashes and when drowning. Food restores it." },
        { section: "character", title: "Stamina", text: "Yellow bar. Sprinting, jumping and swimming use it; walking does not. After a short breather it refills - fastest when standing still, slower when walking. Drinks restore it. With no stamina in the water you start drowning." },
        { section: "character", title: "Inventory", text: "10 slots, slots 1-4 are the hotbar. One item in your hand at a time. Dropped items can be picked up by anyone." },
        { section: "other", title: "Swimming & diving", text: "Walk into the sea to swim. Dive with Ctrl / DIVE, surface with Space / UP and watch the air bar. Don't swim past the buoys - the lifeguard will whistle." },
        { section: "other", title: "Weather, day & night", text: "Day and night and the weather (rain, fog, snow, storms) are the same for all players. Wet and snowy roads are slippery." },
        { section: "other", title: "Cinema camera", text: "Type /cam for a first-person camera without any HUD - great for screenshots and videos. Esc or a 3-finger tap exits." },
        { section: "other", title: "Stuck?", text: "Type /stuck to move to the nearest sidewalk." },
        { section: "other", title: "Pedestrians", text: "People react to you: some step aside, some run away and some fight back. Honk to make them move." },
      ],
    },
  };
  if (typeof module !== "undefined" && module.exports) module.exports = CONTENT; else root.STREETZ_CONTENT = CONTENT;
})(typeof globalThis !== "undefined" ? globalThis : this);
