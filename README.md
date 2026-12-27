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
- **Demo režim** s vymyslenými dátami, lokálne dáta v IndexedDB, PWA (funguje offline), svetlý a tmavý režim, SK/EN/DE.

## Ako sa počíta rozpočet

Všetky sumy sú celé centy, výpočet je deterministický a v čistých funkciách v [src/core](src/core).

```
príjem      = pravidelné + nepravidelné (istá suma) + ročné / 12 (nadol)
fixné       = mesačné + ročné / 12 (nahor)
sporenie    = príjem × % (zaokrúhlené na cent)
na míňanie  = príjem − fixné − sporenie
```

- **Rozdelenie medzi kategórie:** váha = priorita (nízka 1, stredná 2, vysoká 3) × podiel kategórie. Kategória dostane väčšiu z hodnôt *vážený podiel* alebo *minimum*. Súčet limitov sedí na cent (metóda najväčšieho zvyšku).
- **Keď sa % nedá dosiahnuť,** appka použije najvyššie reálne % a ponúkne zmeny: znížiť sporenie, znížiť minimá, znížiť fixné výdavky alebo o koľko by musel stúpnuť príjem. Záporné limity nevzniknú.
- **Počas obdobia:** denný limit = zostatok ÷ zvyšné dni. Prečerpanie kategórie sa dorovná z kategórií s nízkou, potom strednou prioritou; upozornenia a percentá sa počítajú z upraveného limitu (vyčerpaný darca je označený).
- **Sporenie po cieľoch:** najprv ciele s termínom (potrebná mesačná suma), potom rezerva, potom ostatné ciele.
- Obdobie začína dňom výplaty; ak výplata pripadne na 29.–31., v kratších mesiacoch sa berie posledný deň.

Testy pokrývajú nulový príjem, fixné > príjem, 0 % a 80 %, zaokrúhľovanie, február, prelom roka a zhodu `príjem = fixné + sporenie + Σ limitov` na 500 náhodných rozpočtoch.

## Stack

| | verzia |
|---|---|
| React, Vite, TypeScript (strict) | 19.3, 8.4, 7.1 |
| Tailwind CSS | 4.3 |
| react-router (HashRouter), i18next | 8.5, 27 |
| vite-plugin-pwa, idb | 2.0, 8 |
| Vitest, Playwright | 5.1, 1.66 |
| Supabase CLI, supabase-js | 3.8, 2.121 |
| WebLLM (voliteľné) | 0.2.89, model Qwen2.5-0.5B-Instruct q4f16 (276 MB) |

Font IBM Plex Sans je súčasťou balíka (žiadne volanie na Google Fonts), ikony Lucide.

## Lokálny vývoj

Požiadavky: Node.js 26 (LTS), npm 11.

```bash
npm ci
npm run dev          # http://localhost:5173/BudgetApp/
```

| skript | čo robí |
|---|---|
| `npm test` | unit testy (Vitest) |
| `npm run test:e2e` | E2E: onboarding → prehľad → pridanie výdavku (mobil aj desktop) |
| `npm run typecheck` / `npm run lint` | TypeScript, oxlint |
| `npm run build` | produkčný build do `dist/` |
| `npm run audit:ui` | screenshoty 375/1440 px, svetlý/tmavý, kontrola kontrastu ≥ 4,5:1, písma ≥ 12 px, dotykových plôch ≥ 44 px, labelov a pretečenia (potrebuje bežiaci `npm run dev`) |
| `npm run icons` | vygeneruje PWA ikony z `public/favicon.svg` |

## Dáta a režimy

- **Ukážka** – vymyslené dáta, po ukončení ukážky sa zmažú.
- **Lokálne** – dáta iba v IndexedDB tohto prehliadača, export JSON/CSV a úplné zmazanie v Nastaveniach.
- **Účet (Supabase)** – pripravené v [supabase/](supabase), napojenie prihlásenia je ďalšia fáza.

Prístup k dátam ide cez rozhranie `Repository` ([src/data/repository.ts](src/data/repository.ts)), takže Supabase sa pridá ako ďalšia implementácia bez zmeny obrazoviek.

## Supabase

```
supabase/
  config.toml                                  # auth: e-mail, GitHub, Google, redirect URL
  migrations/20261227000000_init.sql           # tabuľky, RLS, keep_newest trigger, pg_cron
  tests/database/rls.test.sql                  # 48 pgTAP testov: cudzie dáta sa nedajú čítať ani meniť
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

Žiadna analytika, sledovanie ani reklamné cookies. Dáta sú v prehliadači (IndexedDB); ak si neskôr vytvoríš účet, uložia sa v Supabase chránené RLS. Jazykový model sa stiahne z Hugging Face iba po súhlase a beží lokálne. Celé zásady sú v aplikácii na stránke Ochrana údajov.

## Štruktúra

```
src/
  core/        výpočty (budget, pacing, period, savings, simulate, recurring) + testy
  ai/          klasifikátor, asistent, voliteľný LLM
  import/      parsovanie CSV
  data/        typy, Repository, IndexedDB, demo dáta, store, selektory, export
  features/    obrazovky (dashboard, onboarding, budget, expenses, import, assistant, settings)
  ui/          komponenty (Button, Field, Dialog, primitives)
  i18n/        sk / en / de
supabase/      migrácie, RLS testy, Edge Function
e2e/           Playwright
scripts/       UI audit, ikony
docs/design/   mockup a návrh vizuálneho smeru
```
