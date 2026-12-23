# Spoonful Website → InfinityFree (statischer Export)

Diese Website ist jetzt ein **komplett statischer Export** (Next.js `output: "export"`).
Es gibt keinen Node.js-Server, keine API-Routen, keine Datenbank und keine Formulare,
die etwas an einen Server senden. Aktive Elemente sind nur noch normale Links
(z. B. der APK-Download) und Buttons, die im Browser laufen.

> Hinweis: Der APK-Dateiname folgt der App-Version (`spoonful-v<version>.apk`,
> siehe `src/lib/spoonful-data.ts`) und `out/` steht in `.gitignore` - für ein
> Update also einfach neu bauen und den Ordner hochladen. Für Vercel muss `out/`
> nicht committet werden (siehe README); `npm run release` macht es trotzdem mit
> `git add -f out` mit.

## 1. Export bauen

```bash
npm run build
```

Ergebnis: der Ordner `out/` enthält die fertige Website:

```
out/
├─ index.html            → Startseite
├─ privacy/index.html    → /privacy
├─ cookies/index.html    → /cookies
├─ terms/index.html      → /terms
├─ imprint/index.html    → /imprint
├─ 404.html              → eigene Fehlerseite
├─ .htaccess             → Apache-Regeln (404-Seite, Caching, .apk MIME-Type)
├─ _next/…               → JS/CSS/Fonts (gehashte Dateien)
└─ download/…            → spoonful-v3.3.1.apk
```

## 2. Hochladen

1. Im InfinityFree Control Panel → **Online File Manager** (oder FTP via FileZilla).
2. In den Ordner **`htdocs`** wechseln und alles *innerhalb* von `out/` hineinlegen
   (nicht den Ordner `out` selbst, sonst liegt die Seite unter `/out/`).
3. `index.html` muss direkt in `htdocs` liegen.
4. Fertig – keine Node.js-, PHP- oder Datenbank-Einrichtung nötig.

## 3. Wichtig: die APK-Datei (78 MB)

`public/download/spoonful-v3.3.1.apk` ist ca. **78 MB** groß. Free-Hoster haben
harte Upload- und Dateigrößen-Limits, und InfinityFree drosselt zusätzlich
Download-Traffic. Wenn der Upload fehlschlägt oder der Download abbricht:

1. APK extern hosten (z. B. GitHub Releases, eigene Nextcloud, …).
2. In `src/lib/spoonful-data.ts` die Konstante ändern:

```ts
export const APK_URL = "https://github.com/<user>/<repo>/releases/download/v3.3.1/spoonful-v3.3.1.apk";
```

3. `npm run build` erneut ausführen und `out/` neu hochladen.

## 4. Wenn du später etwas Live-Funktionales brauchst

InfinityFree kann keinen Node.js-Code ausführen. Optionen:

- **Externer Dienst**: Formulare zu Formspree, Google Forms, Supabase oder Firebase
  zeigen lassen (reines `fetch` aus der Client-Komponente heraus).
- **PHP** (auf InfinityFree verfügbar): kleines PHP-Skript als Formular-Endpunkt
  und aus React per `fetch("/submit.php", …)` ansprechen.
- **Anderes Hosting** (Vercel, Railway, Render) und den echten Next.js-Server nutzen.

## 5. Was für den statischen Export entfernt wurde

Gelöscht (Backend komplett):

- `src/app/api/**` – consent, contact, feature, health, stats, waitlist
- `src/components/WaitlistForm.tsx`, `src/components/ContactForm.tsx`
- `src/db/**` (drizzle + pg Verbindung/Schema), `drizzle.config.json`, `.env.example`

Angepasst:

- `src/app/page.tsx` – keine Datenbank-Abfrage mehr, kein `force-dynamic`
- `src/components/HomeView.tsx` – Waitlist-Sektion entfernt, nur noch APK-Link + App-Anker
- `src/components/Header.tsx` / `Footer.tsx` – „App holen" ist jetzt der APK-Download
- `src/lib/phone-context.tsx` – kein `/api/feature`-Tracking mehr
- `src/components/CookieBanner.tsx` – speichert die Auswahl nur noch lokal (localStorage)
- `src/app/imprint|privacy|cookies|terms` – Texte an die statische Seite angepasst
- `next.config.ts` – `trailingSlash: true` (Apache-freundliche Ordnerstruktur)
- `public/.htaccess` – neue Apache-Konfiguration für InfinityFree

Hinweis: `package.json` enthält noch die nun ungenutzten Pakete
`drizzle-orm`, `drizzle-kit`, `pg`, `@types/pg`, `dotenv`, `@resvg/resvg-js`.
Sie werden nicht mit ausgeliefert und stören den Build nicht. Entfernen kannst du
sie später mit `npm uninstall drizzle-orm drizzle-kit pg @types/pg dotenv @resvg/resvg-js`.
