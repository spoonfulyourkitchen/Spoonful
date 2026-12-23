# Spoonful Website

Statische Marketing-Seite für die Spoonful-App (Next.js 16, App Router,
`output: "export"`). Der Build landet in `out/` und läuft überall dort, wo
HTML/CSS/JS ausgeliefert werden: Vercel und (siehe
[DEPLOY-INFINITYFREE.md](./DEPLOY-INFINITYFREE.md)) auch reines Webhosting.

## Schnellstart

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # erzeugt out/
npm run check      # prüft, ob jede Datei aus out/ auch in git liegt
```

## Eine neue Version veröffentlichen

Version und Rezeptzahl stehen **nur** in `src/lib/spoonful-data.ts`. Alles
andere – Hero, Telefon-Simulator, Footer, Impressum, Download-Link und alle
zehn Sprachen – zieht automatisch nach (Platzhalter `{{version}}` und
`{{recipes}}`, siehe `src/lib/interpolate.ts`).

```bash
# 3.3.3 mit 5200 Rezepten bauen, committen und pushen
npm run release -- 3.3.3 --count 5200

# nur die Version (Rezeptzahl bleibt)
npm run release -- 3.3.3
npm run release -- --patch        # 3.3.2 -> 3.3.3
npm run release -- 3.3.3 --no-push
```

`npm run release` macht in dieser Reihenfolge:

1. `src/lib/spoonful-data.ts` umschreiben (Version, Rezeptzahl, Build-Nummer),
2. `npm run build` (alle zehn Sprachen folgen der einen Datei),
3. `git add -A` **und `git add -f out`** – der `-f` ist wichtig, siehe unten,
4. `scripts/check-out.mjs --require-tracked`: bricht ab, wenn eine im HTML
   referenzierte Datei fehlt oder nicht in git liegt,
5. Commit `Release vX.Y.Z` und Push. Vercel baut den Branch selbst.

Erinnerung: Das APK muss als `public/download/spoonful-v<version>.apk` liegen
(oder über `NEXT_PUBLIC_APK_URL` von außen kommen), sonst zeigt der
Download-Button auf eine fehlende Datei – das Release-Script warnt.

## Automatisch die neueste GitHub-Version anzeigen

Die Seite folgt `https://github.com/spoonfulyourkitchen/Spoonful-Website/releases/latest`:

* **Beim Build** – `scripts/sync-release.mjs` läuft als `prebuild`, liest das
  neueste Release und schreibt dessen Tag in `spoonful-data.ts`. Auf Vercel
  braucht ein **privates** Repository dafür `GITHUB_TOKEN` als Umgebungsvariable
  (niemals mit `NEXT_PUBLIC_`-Präfix, sonst landet das Token im Browser-Bundle).
  Abschalten mit `SPOONFUL_SKIP_RELEASE_SYNC=1`.
* **Im Browser** – `src/lib/release.ts` fragt die Release-API zur Laufzeit ab.
  Das klappt nur bei einem **öffentlichen** Repository; antwortet GitHub mit
  404, bleibt die Build-Version stehen. Es gibt keine Fehlermeldung, nichts
  bricht.

Optional kann ein neues Release automatisch einen Deploy auslösen: Workflow
`.github/workflows/deploy-on-release.yml` + Repository-Secret
`VERCEL_DEPLOY_HOOK` (Vercel → Project → Settings → Git → Deploy Hooks).

## Vercel

Das Vercel-Projekt ist **ohne eigenen Build** eingerichtet: Es liefert genau den
Ordner `out/` aus dem Repository aus. Deshalb liegt `out/` in git und deshalb
muss nach jeder Änderung `npm run release` laufen (das Script hält `out/`
vollständig und committet es korrekt).

Wer lieber soll, dass Vercel selbst baut, stellt das Projekt im Dashboard
einmalig um: *Settings → Build & Development Settings* → Framework Preset
`Next.js`, Build Command `npm run build`, Output Directory `out`. Danach genügt
ein Push. Eine `vercel.json`, die das erzwingt, hat Vercel bei diesem Projekt
abgelehnt (Deployment schlug nach einer Sekunde fehl) – die Datei wurde bewusst
nicht eingecheckt.

Umgebungsvariablen (Project → Settings → Environment Variables), alle optional:
`NEXT_PUBLIC_GITHUB_REPO`, `GITHUB_TOKEN`, `NEXT_PUBLIC_APK_URL`,
`NEXT_PUBLIC_WAITLIST_API`, `NEXT_PUBLIC_WAITLIST_NAMESPACE`,
`NEXT_PUBLIC_WAITLIST_KEY`. Siehe [.env.example](./.env.example).

Hinweis: Die Deployment-URLs (`<projekt>-<team>.vercel.app`) antworten ohne
Vercel-Login nur mit der Vercel-Anmeldeseite (Deployment Protection). Damit die
Seite für alle Besucher erreichbar ist, in Vercel unter *Settings → Deployment
Protection* die Vercel-Authentication für Production abschalten oder eine eigene
Domain verbinden.

## Warteliste („I'm waiting")

Der Zähler liegt **nicht** in dieser statischen Seite, sondern in einem kleinen
HTTP-Counter-Dienst (Standard: `https://abacus.jasoncameron.dev`):

```
GET {base}/get/{namespace}/{key}   -> { "value": 12 }   (404 bevor der erste Klick da ist)
GET {base}/hit/{namespace}/{key}   -> { "value": 13 }
```

`src/lib/waitlist.ts` kapselt das, `src/components/WaitlistSection.tsx` zeigt
Zahl + „chefs waiting" + Button in allen zehn Sprachen. Ein Browser zählt nur
einmal (localStorage); ist der Dienst nicht erreichbar, bleibt der Button
benutzbar und der Zähler zeigt `—` statt einer falschen Zahl. Für einen eigenen
Dienst (Supabase, eigener Endpoint, …) genügt `NEXT_PUBLIC_WAITLIST_API` plus die
Antwortformen `{value}` / `{count}` / blanke Zahl.

## 3D-Logo & Deployment-Falle

`out/` ist bewusst in `.gitignore` (sonst rauscht `git status` bei jedem Build
zu). Genau das war die Ursache für das verschwundene 3D-Logo: Ein einfaches
`git add out` hat nur die schon bekannten Dateien aktualisiert, die **neuen**
JS-Chunks von Next.js wurden stumm übersprungen. Die ausgelieferte
`index.html` verwies danach auf Chunk-Dateien, die es im Repository nicht gab –
ohne JavaScript bleibt der WebGL-Würfel leer (und Sprachwahl, Telefon-Slider
usw. ebenfalls).

Deshalb:

* `npm run release` benutzt immer `git add -f out`,
* `npm run check` (`scripts/check-out.mjs --require-tracked`) vergleicht alle
  im HTML referenzierten Dateien mit dem git-Index und schlägt bei Lücken fehl,
* `Logo3D` fällt bei fehlendem WebGL oder fehlendem Bild selbstständig auf das
  statische Logo zurück, statt die Seite abzubrechen.

## Struktur

| Pfad | Zweck |
| --- | --- |
| `src/lib/spoonful-data.ts` | Version, Rezeptzahl, APK-URL, Repo – die einzige Stelle zum Ändern |
| `src/lib/i18n.ts` | Zehn Sprachen, Platzhalter `{{version}}` / `{{recipes}}` |
| `src/lib/interpolate.ts` | Füllt die Platzhalter, formatiert Zahlen je Sprache |
| `src/lib/release.ts` | neuestes GitHub-Release zur Laufzeit |
| `src/lib/waitlist.ts` | Zähler für die Warteliste |
| `src/components/WaitlistSection.tsx` | Zahl + „I'm waiting"-Button |
| `src/components/Logo3D.tsx` | drehbares 3D-Logo mit statischem Fallback |
| `scripts/sync-release.mjs` | Version aus GitHub-Releases (prebuild) |
| `scripts/check-out.mjs` | Integritätsprüfung des statischen Exports |
| `scripts/release.mjs` | Version ändern → bauen → prüfen → committen → pushen |
