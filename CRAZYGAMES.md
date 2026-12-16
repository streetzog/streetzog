# StreetzOG na CrazyGames: co je hotové a co musíš nastavit

## Jak funguje přihlášení

| Kde hráč hraje | Jak se přihlásí | Kde je postup |
|---|---|---|
| **CrazyGames, přihlášený** | automaticky jeho CrazyGames účtem (jméno z CrazyGames, žádné heslo ani další přihlašování; CrazyGames to tak vyžaduje) | na herním serveru pod jeho CrazyGames ID (token ověřený podpisem CrazyGames) |
| **CrazyGames, host** | automaticky jako host, rovnou hraje | na herním serveru; klíč hosta je v CrazyGames data modulu. Když se později přihlásí, postup se mu převede na účet |
| **Vlastní web (GitHub Pages)** | přezdívka + heslo, nebo „Play as guest“ | na herním serveru; heslo jen jako solený hash (scrypt) |

Po obnovení stránky nebo výpadku sítě se hráč vrátí automaticky (relace platí 30 dní). Když se stejný účet přihlásí v jiném okně, staré okno skončí se zprávou. Nejdřív se ale uloží, takže se nic neztratí.

## Co se ukládá
- peníze
- inventář (zbraně, jídlo, náboje)
- statistiky prací
- poslední bezpečná pozice (pozice ve vozidle, v práci, v obchodě a ve vodě se neukládá)

Ukládá se:
- do 3 s po každé změně,
- průběžně každých 30 s (pozice),
- hned při odchodu,
- při vypnutí nebo restartu serveru.

Pojistky:
- když úložiště neodpovídá, přihlášení se odmítne (nikdy se nezačne s prázdným účtem, který by přepsal save),
- poškozená data se nikdy nezapíšou,
- jednou za hodinu se ukládá záloha `bak:`,
- poškozený soubor se před přepsáním zkopíruje bokem.

Kupovaná vozidla hra zatím nemá. Až přibudou, uloží se stejně jako inventář.

## MUSÍŠ NASTAVIT (bez toho se postup na Render Free při restartu smaže)
1. **Upstash Redis (zdarma):** na upstash.com vytvoř databázi Redis a zkopíruj **REST URL** a **REST TOKEN**.
2. **Render → tvoje služba → Environment:** přidej proměnné
   - `UPSTASH_REDIS_REST_URL` = REST URL z Upstash
   - `UPSTASH_REDIS_REST_TOKEN` = token z Upstash

   Po restartu musí být v logu: `[store] upstash (persistent)`.
   (Alternativa: placený Persistent Disk na Renderu + proměnná `STORE_FILE=/var/data/streetzog.json`.)
3. **Render:** nahraj celou složku `server` (soubory `store.js`, `auth.js`). Potřebuje Node 18+ (je v `package.json`). Žádné nové balíčky.
   Volitelně `MAX_PER_IP` (výchozí 12) = kolik spojení smí mít jedna IP adresa (ochrana proti zahlcení falešnými účty; škola / rodina za jednou IP se vejde).
4. **GitHub Pages:** v `docs/` nahraj i složku `lib/` (three.js je teď přibalená, hra nezávisí na cizím CDN; když složka chybí, načte se z internetu).
5. **Render plán:** placený plán (Starter) neusíná. Na free plánu server po nečinnosti usne a první hráč čeká na probuzení. Na CrazyGames doporučuji placený.
6. **`docs/index.html`:** řádek `const SERVER = "ws://localhost:8080";` přepiš na `wss://TVOJE-SLUZBA.onrender.com`.
7. **CrazyGames Developer Portal:**
   - nahraj `crazygames-upload.zip`,
   - u otázky „Does your game save progress?“ uveď, že postup ukládá vlastní server a je navázaný na CrazyGames účet (případně na data modul u hostů),
   - multiplayer: ano. Zátěžový test (automatičtí klienti přes WebSocket na jednom serveru): 100 hráčů najednou, 15 % jednoho jádra, ~50 KB/s na hráče, bez chyb,
   - chat: ano (filtr nevhodných slov je zapnutý, hra respektuje „disableChat“).
8. **Otestuj v QA Tool** na CrazyGames: přihlášený / odhlášený uživatel, mute, disableChat. Kdyby se SDK nenačetlo, přidej do adresy hry `?isCrazyGames=true`.

## Co je napojené na CrazyGames SDK v3
| Funkce SDK | Kdy |
|---|---|
| `init`, `environment` | SDK se načte jen na CrazyGames (na tvém webu nic nezdržuje) |
| `user.getUser` / `getUserToken` | automatické přihlášení, ověření tokenu na serveru (RS256, veřejný klíč CrazyGames) |
| `user.showAuthPrompt` / `addAuthListener` | tlačítko „Log in with CrazyGames“ pro hosty (Settings) |
| `data` | klíč hosta a relace (na CrazyGames se nepoužívá localStorage) |
| `game.loadingStart` / `loadingStop` | načítací obrazovka |
| `game.gameplayStart` / `gameplayStop` | hraní vs. menu, nastavení, nápověda, mapa, skrytá karta |
| `game.happytime` | dokončená práce |
| `game.settings` (`muteAudio`, `disableChat`) | ztlumení zvuku, skrytí zpráv ostatních hráčů (příkazy fungují dál) |
| `game.showInviteButton` | pozvání přátel do stejného města |
| Odhlášení | na CrazyGames schované, pravidla ho nedovolují |

## Co ještě není (vyžaduje rozhodnutí nebo další práci)
- **Reklamy:** nejsou. Pokud chceš monetizaci, je potřeba doplnit `ad.requestAd` (např. reklama při respawnu nebo reklama za odměnu).
- **Room / Instant multiplayer:** hra je jedno sdílené město, každý hráč je hned ve stejném světě. `updateRoom` a seznam přátel nejsou napojené.
- **Zapomenuté heslo** (jen na vlastním webu): obnova není, protože hra nemá e-maily.
- **Moderace chatu:** zatím jen seznam slov. Pro velký provoz zvaž Lasso Moderation (doporučuje CrazyGames).
