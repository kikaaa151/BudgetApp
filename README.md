# Rozpočet

Osobný rozpočet, ktorý podľa príjmu, fixných výdavkov a zvoleného percenta sporenia vypočíta, koľko môžeš dnes minúť a koľko ti ostáva v ktorej kategórii.

**Aplikácia:** https://kikaaa151.github.io/BudgetApp/  ·  **Nejde o finančné poradenstvo**, výpočty sú orientačné.

| Prehľad (mobil) | Pridanie výdavku | Sporenie v onboardingu |
|---|---|---|
| ![Prehľad](docs/screenshots/dashboard-light-375.png) | ![Pridať výdavok](docs/screenshots/add-expense-light-375.png) | ![Sporenie](docs/screenshots/onboarding-savings-light-375.png) |

| Prehľad (desktop, tmavý režim) | Import CSV |
|---|---|
| ![Prehľad desktop](docs/screenshots/dashboard-dark-1440.png) | ![Import](docs/screenshots/import-preview-light-1440.png) |

## Čo vie

- **Rozpočet od výplaty do výplaty.** Príjmy (aj nepravidelné a ročné), fixné výdavky (mesačné aj ročné), sporenie 0–80 % z príjmu, ciele a rezerva, priority a minimá kategórií.
- **Prehľad:** koľko môžeš dnes minúť, stav kategórií zoradený podľa vyčerpania, upozornenie pri 80 % a 100 %, rozpis sporenia po cieľoch, trend za 6 období.
- **Výdavky:** rýchle pridanie, úprava, mazanie, opakované platby, import CSV s mapovaním stĺpcov a detekciou duplicít.
- **Klasifikátor kategórií** (naive Bayes v TypeScripte) sa učí z tvojich opráv; pri nízkej istote sa opýta.
- **Asistent** odpovedá na otázky typu „Môžem si kúpiť niečo za 60 €?“ číslami z výpočtového jadra. Voliteľný lokálny jazykový model (~280 MB, po súhlase) iba preformuluje text.
- **Demo režim** s vymyslenými dátami, lokálne dáta v IndexedDB, voliteľný účet so synchronizáciou a offline režimom, PWA (funguje offline), svetlý a tmavý režim, SK/EN/DE.

## Ako sa počíta rozpočet

Všetky sumy sú celé centy, výpočet je deterministický a v čistých funkciách v [src/core](src/core).

```
príjem      = pravidelné + nepravidelné (istá suma) + ročné / 12 (nadol)
fixné       = mesačné + ročné / 12 (nahor)
sporenie    = príjem × % (zaokrúhlené na cent)
na míňanie  = príjem − fixné − sporenie
prebytok    = prijaté nepravidelné − istá suma  →  nekryté fixné, potom 70 % sporenie / 30 % míňanie
```

- **Rozdelenie medzi kategórie:** váha = priorita (nízka 1, stredná 2, vysoká 3) × podiel kategórie. Kategória dostane väčšiu z hodnôt *vážený podiel* alebo *minimum*. Súčet limitov sedí na cent (metóda najväčšieho zvyšku).
- **Keď sa % nedá dosiahnuť,** appka použije najvyššie reálne % a ponúkne zmeny: znížiť sporenie, znížiť minimá, znížiť fixné výdavky alebo o koľko by musel stúpnuť príjem. Záporné limity nevzniknú.
- **Počas obdobia:** denný limit = zostatok ÷ zvyšné dni. Prečerpanie kategórie sa dorovná z kategórií s nízkou, potom strednou prioritou; upozornenia a percentá sa počítajú z upraveného limitu (vyčerpaný darca je označený).
- **Sporenie po cieľoch:** 1) mini rezerva vo výške 1 mesiaca nevyhnutných výdavkov, 2) ciele s termínom (potrebná mesačná suma), 3) zvyšok rezervy, 4) ciele bez termínu, 5) navyše ciele s termínom. Keď sa termín nedá stihnúť, appka ukáže, koľko mesačne chýba a kedy by sa cieľ pri súčasnom tempe dosiahol.
- **Rezerva:** predvolene 3 mesiace *nevyhnutných výdavkov* (fixné + jedlo, doprava, zdravie), nie príjmu. Na výber 1, 3 alebo 6 mesiacov alebo vlastná suma; pri nepravidelnom príjme appka odporučí 6.
- **Nepravidelný príjem:** rozpočet počíta iba s istou sumou. Keď v období reálne príde viac, prebytok najprv dorovná fixné výdavky, ktoré istý príjem nepokryje, a zvyšok sa rozdelí 70 % sporenie / 30 % míňanie (pomer sa dá meniť 0–100 %).
- **Zostatok a platby do výplaty:** každý fixný výdavok má deň splatnosti (ročný aj mesiac). Nezaplatené sú platby so splatnosťou v tomto období, ktoré ešte nie sú označené ako zaplatené – bez ohľadu na to, či ich plánovaný príjem pokryje. *Dnes môžeš minúť* = menšie z (denný limit rozpočtu, (zostatok − nezaplatené platby) ÷ zvyšné dni). Príklad: na účte 100 €, nezaplatený nájom 650 € pred výplatou → 0 €, chýba 550 €.
- **Nič sa neodpočíta dvakrát:** zostatok = zadaná suma − všetko, čo začalo ovplyvňovať zostatok *po* jej zadaní. Platba za fixný výdavok má jedno ID na (výdavok, dátum splatnosti), takže opakované označenie, import CSV aj vrátenie späť pracujú s tým istým záznamom. Riadky z výpisu a opakované platby s dátumom do dňa zadania zostatku sa neodpočítajú (banka ich už v zostatku má); platby, ktoré pri prvom zadaní zostatku označíš ako už zaplatené, tiež nie.
- Obdobie začína dňom výplaty; ak výplata pripadne na 29.–31., v kratších mesiacoch sa berie posledný deň.

Testy pokrývajú nulový príjem, fixné > príjem, 0 % a 80 %, zaokrúhľovanie, február, prelom roka a zhodu `príjem = fixné + sporenie + Σ limitov` na 500 náhodných rozpočtoch.

## Klasifikátor kategórií

Multinomický naive Bayes v TypeScripte ([src/ai/classifier](src/ai/classifier)): slová bez diakritiky + 5-znakové predpony (jednoduchý stemming slovenčiny), vyhladzovanie α = 0,3. Trénuje sa v prehliadači na 562 slovenských popisoch a na tvojich opravách (váha 3; presná zhoda s opravou má istotu 100 %). Pri istote pod 60 % sa appka opýta.

Presnosť na odloženej testovacej sade (každý 4. popis v kategórii, do tréningu sa nedostane), `npm run eval:classifier`:

| kategória | správne | presnosť |
|---|---|---|
| Jedlo a potraviny | 18 / 19 | 94,7 % |
| Doprava | 16 / 19 | 84,2 % |
| Domácnosť | 18 / 19 | 94,7 % |
| Zdravie | 16 / 18 | 88,9 % |
| Zábava | 16 / 26 | 61,5 % |
| Oblečenie | 17 / 19 | 89,5 % |
| Iné | 14 / 19 | 73,7 % |
| **spolu** | **115 / 139** | **82,7 %** |

Na testovacej sade sa appka opýta v 24,5 % prípadov, 6 zo 139 popisov zaradí s vysokou istotou nesprávne. Zábava je najslabšia: po doplnení 32 popisov sa na pôvodných 19 testovacích zlepšila z 11 na 12, z nových 7 testovacích trafí 4. Časť chýb sú hraničné prípady (bar vs. jedlo, aquapark vs. šport). Pri prvom ladení sa niekoľko krátkych popisov pridalo po pohľade na chyby, preto je číslo mierne optimistické.

## Stack

| | verzia |
|---|---|
| Angular (standalone, signals, zoneless), TypeScript (strict) | 22.3, 6.0 |
| Tailwind CSS | 4.3 |
| Angular Router (hash routing, View Transitions), i18next | 22.3, 27 |
| @angular/service-worker, idb | 22.3, 8 |
| Vitest, Playwright | 5.1, 1.66 |
| Supabase CLI, supabase-js | 3.8, 2.121 |
| WebLLM (voliteľné) | 0.2.89, model Qwen2.5-0.5B-Instruct q4f16 (276 MB) |

Font Manrope je súčasťou balíka (žiadne volanie na Google Fonts), ikony Lucide. Dizajn: tmavozelený a svetlý režim, 5 farieb akcentu, animácie iba cez transform/opacity, pri `prefers-reduced-motion` vypnuté.

## Lokálny vývoj

Požiadavky: Node.js 26 (LTS), npm 11.

```bash
npm ci
npm start            # http://localhost:4200/BudgetApp/
```

| skript | čo robí |
|---|---|
| `npm test` | unit testy (Vitest) |
| `npm run test:e2e` | E2E: onboarding → prehľad → pridanie výdavku, záloha, registrácia a synchronizácia proti mocku Supabase (mobil aj desktop) |
| `npm run typecheck` / `npm run lint` | TypeScript, oxlint |
| `npm run build` | produkčný build do `dist/browser/` |
| `npm run audit:ui` | screenshoty 375/1440 px, svetlý/tmavý, kontrola kontrastu ≥ 4,5:1, písma ≥ 12 px, dotykových plôch ≥ 44 px, labelov a pretečenia (potrebuje `npm run build` a `node scripts/serve-dist.mjs 4173`, spusti s `APP_URL=http://localhost:4173/BudgetApp/`) |
| `node scripts/audit-auth.mjs` | rovnaký audit pre prihlásenie, registráciu, zabudnuté a nové heslo (rovnako ako `audit:ui`) |
| `npm run icons` | vygeneruje PWA ikony z `public/favicon.svg` |
| `npm run eval:classifier` | presnosť klasifikátora na odloženej testovacej sade |

## Dáta a režimy

- **Ukážka** – vymyslené dáta, po ukončení ukážky sa zmažú.
- **Lokálne** – dáta iba v IndexedDB tohto prehliadača. V Nastaveniach je export JSON/CSV, obnova zo zálohy JSON (validácia cez zod vrátane `schemaVersion`, náhľad počtu záznamov, potvrdenie; zápis v jednej IndexedDB transakcii, pri chybe ostanú pôvodné dáta) a úplné zmazanie.
- **Účet (Supabase)** – prihlásenie e-mailom a heslom alebo cez GitHub/Google, dáta sa synchronizujú medzi zariadeniami a appka funguje aj offline (pozri nižšie).

Prístup k dátam ide cez rozhranie `Repository` ([src/data/repository.ts](src/data/repository.ts)): `IndexedDbRepository` pre ukážku a lokálne dáta, `SupabaseRepository` ([src/data/supabaseRepository.ts](src/data/supabaseRepository.ts)) pre účet. Obrazovky sa nemenia.

## Prihlásenie a synchronizácia

- **Offline najprv.** V účte appka pracuje s lokálnou kópiou v IndexedDB (priestor `cloud:<user id>`). Každá zmena sa hneď zapíše do kópie aj do fronty (`outbox`) v jednej transakcii, takže nič sa nestratí ani bez pripojenia.
- **Synchronizácia** beží pri štarte, po návrate online, pri návrate na kartu, ~1 s po zmene a každých 5 minút, keď je appka viditeľná. Najprv odošle frontu (viac zmien toho istého riadku sa zlúči; mazania listov, potom upserty od rodičov k deťom, potom ostatné mazania, aby sedeli cudzie kľúče), potom zavolá `materialize_my_recurring()` (opakované platby v účte generuje server, nie klient) a nakoniec stiahne všetky tabuľky po 1000 riadkoch. Riadky, ktoré ešte čakajú vo fronte, sa stiahnutím neprepíšu. Pri konflikte vyhrá novší `updated_at` (trigger `keep_newest`). Stav vidno v hornom riadku („Uložené v účte“, „Offline – 3 zmeny čakajú na odoslanie“, chyba s „Skúsiť znova“).
- **Mapovanie** camelCase ↔ snake_case je v [src/data/mapping.ts](src/data/mapping.ts) (časové pečiatky sa normalizujú na `toISOString()`, `user_id` posiela iba repozitár).
- **Lokálne dáta → účet.** Keď sa prihlási niekto, kto má v zariadení lokálny rozpočet, appka raz ponúkne nahrať ho do prázdneho účtu (`replace_my_data`). Ak účet už dáta má, predvolene ostanú dáta z účtu; lokálne ostanú v prehliadači, kým ich nevymažeš.
- **Obnova zo zálohy** v účte ide cez RPC `replace_my_data` (atomicky na serveri), preto potrebuje pripojenie.
- **Odhlásenie** najprv odošle čakajúce zmeny (ak sa nedá, appka sa opýta), potom zmaže lokálnu kópiu účtu. **Zmazanie účtu** volá Edge Function `delete-account` a dáta sa zmažú kaskádou.
- **Presmerovania (PKCE + HashRouter):** OAuth a odkazy z e-mailov sa vracajú na `https://<origin>/BudgetApp/?code=…`; supabase-js kód vymení za session, appka vyčistí URL a otvorí správnu obrazovku. Reset hesla používa `?flow=recovery` → `#/reset-password`.

Nastavenie v Supabase dashboarde:

1. **Authentication → URL Configuration:** Site URL `https://kikaaa151.github.io/BudgetApp/`, Redirect URLs `https://kikaaa151.github.io/BudgetApp/**` a pre vývoj `http://localhost:4200/BudgetApp/**`.
2. **Authentication → Sign In / Providers:** zapnúť Email (potvrdzovanie e-mailu podľa potreby), GitHub a Google s vlastným Client ID/Secret; callback URL poskytovateľa je `https://<ref>.supabase.co/auth/v1/callback`. Kým poskytovateľ nie je zapnutý, appka zobrazí „Prihlásenie cez GitHub ešte nie je zapnuté“.
3. Minimálna dĺžka hesla 8 znakov (rovnaká ako v appke).
4. Vstavaný e-mail posiela iba 2 e-maily za hodinu – na reálne použitie nastav vlastné SMTP.
5. Do klienta patrí iba **publishable** kľúč (`VITE_SUPABASE_PUBLISHABLE_KEY`), nikdy secret/service role.

E2E test [e2e/auth.spec.ts](e2e/auth.spec.ts) beží proti in-memory mocku Supabase (`https://mock-supabase.test`, [e2e/supabaseMock.ts](e2e/supabaseMock.ts)); Playwright pri builde nastaví mock URL a testovací publishable kľúč, takže sa nikdy nevolá skutočný projekt.

## Supabase

```
supabase/
  config.toml                                  # auth: e-mail, GitHub, Google, redirect URL
  migrations/20261227000000_init.sql           # tabuľky, RLS, keep_newest trigger, pg_cron
  migrations/20261227020000_windfall_reserve.sql # income_receipts, profiles.windfall_savings_pct, goals.reserve_months
  migrations/20261227030000_accounts_payments.sql # accounts, fixed_payments (1 platba na výdavok a splatnosť), splatnosti, väzba výdavkov na účet
  tests/database/rls.test.sql                  # 48 pgTAP testov: cudzie dáta sa nedajú čítať ani meniť
  tests/database/income_receipts.test.sql      # 15 pgTAP testov pre prijaté nepravidelné príjmy
  tests/database/accounts_payments.test.sql    # 27 pgTAP testov pre účty a zaplatené platby
  functions/delete-account/index.ts            # zmazanie účtu (secret key iba na serveri)
```

1. Skopíruj `.env.example` na `.env.local` a doplň URL a **publishable** kľúč projektu. Service/secret key do klienta nikdy nepatrí.
2. `npx supabase login` a `npx supabase link --project-ref <ref>`
3. `npx supabase db push` – aplikuje migrácie
4. `npx supabase test db --remote` – spustí RLS testy proti projektu
5. `npx supabase functions deploy delete-account`
6. V Supabase → Authentication → URL Configuration nastav Site URL `https://kikaaa151.github.io/BudgetApp/` a povoľ poskytovateľov GitHub/Google.

Každá tabuľka má `user_id`, RLS politiky `user_id = auth.uid()` pre select/insert/update/delete, cudzie kľúče sú zložené `(id, user_id)`, takže nejde odkazovať na cudziu kategóriu. Opakované platby generuje pg_cron raz denne; free projekt sa po týždni nečinnosti uspí, preto ich appka pri prihlásení dobehne aj cez RPC `materialize_my_recurring()`.

## Nasadenie

[.github/workflows/deploy.yml](.github/workflows/deploy.yml): pri pushe na `main` prebehne typecheck, lint, unit testy a E2E testy; **až keď prejdú**, zbuildí sa appka a nasadí na GitHub Pages (zdroj „GitHub Actions“). Supabase URL a publishable kľúč sa berú z repozitárových premenných `VITE_SUPABASE_URL` a `VITE_SUPABASE_PUBLISHABLE_KEY` (Settings → Secrets and variables → Actions → Variables).

## Limity free služieb (overené 27. 12. 2026)

- **Supabase Free:** 500 MB databáza, 50 000 MAU, 5 GB egress, 500 000 volaní Edge Functions, 2 aktívne projekty, projekt sa po 1 týždni nečinnosti pozastaví. Vstavaný e-mail posiela iba **2 e-maily za hodinu** (potvrdenie registrácie, reset hesla) – na reálne použitie treba vlastné SMTP.
- **GitHub Pages:** stránka do 1 GB, mäkký limit 100 GB prenosu mesačne.

## Ochrana údajov

Žiadna analytika, sledovanie ani reklamné cookies. Bez účtu sú dáta iba v prehliadači (IndexedDB); s účtom sa uložia v Supabase v dátovom centre v Európe, chránené RLS, a kópia ostáva v prehliadači. Účet so všetkými dátami sa dá zmazať v Nastaveniach. Jazykový model sa stiahne z Hugging Face iba po súhlase a beží lokálne. Celé zásady sú v aplikácii na stránke Ochrana údajov.

## Štruktúra

```
src/
  core/        výpočty (budget, pacing, period, savings, simulate, recurring) + testy
  ai/          klasifikátor, asistent, voliteľný LLM
  import/      parsovanie CSV
  data/        typy, Repository, IndexedDB, Supabase repozitár + outbox, mapovanie, demo dáta, store, selektory, export
  features/    obrazovky (dashboard, onboarding, budget, expenses, import, assistant, settings, auth)
  ui/          komponenty (Button, Field, Dialog, primitives)
  i18n/        sk / en / de
supabase/      migrácie, RLS testy, Edge Function
e2e/           Playwright
scripts/       UI audit, ikony
docs/design/   mockup a návrh vizuálneho smeru
```
