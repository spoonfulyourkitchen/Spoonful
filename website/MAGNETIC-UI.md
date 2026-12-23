# Magnetic UI (echter Magnet)

Die Seite reagiert auf ein **echtes Magnetfeld**: Hält man einen physischen
Magneten an das Smartphone, misst der Magnetometer-Sensor das Feld und Buttons,
Karten, Links und Icons wandern genau dorthin, wo der Magnet ist. Nimmt man den
Magneten weg, federn alle Elemente elastisch zurück. Nur wenn ein Gerät keinen
Magnetometer hat (PC, Laptop), übernimmt die Maus als Fallback.

## Wie es aufgebaut ist

| Datei | Aufgabe |
| --- | --- |
| `src/lib/magnetic-sensor.ts` | liest `Magnetometer` / `MagnetometerUncalibrated` (Generic Sensor API), rechnet µT-Werte in Feldrichtung, Reichweite und Stärke um |
| `src/lib/magnetic.ts` | Physik-Engine: eine `requestAnimationFrame`-Schleife, Feder pro Element, `translate3d()` inline |
| `src/components/MagneticProvider.tsx` | startet Engine + Sensor, stellt Status/Erkennung per Context bereit |
| `src/components/MagneticTutorial.tsx` | Pop-up mit Live-Sensorstatus in allen 16 Sprachen |
| `src/app/globals.css` | pausiert CSS-Transitions, solange eine Feder läuft (`[data-magnetic-running]`) |

## Sensorlogik

`|B| = √(x² + y² + z²)` ist unabhängig von der Gerätehaltung:

- Erd magnetfeld: ca. 25–65 µT → unter 90 µT passiert nichts.
- Ab 90 µT gilt ein Magnet als nah, ab 650 µT läuft die Anziehung auf 100 %.
- Die Querachse `(x, y)` zeigt zur Seite, auf der der Magnet liegt; auf dem
  Screen ist das `(x, -y)`.
- `|(x, y)| / |B|` ist ~0, wenn der Magnet mittig vor dem Display steht, und
  nahe 1 am Rand – daraus wird die Reichweite (`reach`).

Die Messwerte bleiben lokal im Browser, es wird nichts gesendet. Ohne
Unterstützung (z. B. iOS Safari, Desktop-Chrome) zeigt das Tutorial
„kein Magnetometer" und die Maus steuert den Effekt.

### Browser-Hinweise

- Android Chrome: Generic Sensor ist teils hinter
  `chrome://flags/#enable-generic-sensor-extra-classes` verborgen; auf
  Top-Level-Seiten ist keine Permissions-Policy nötig.
- Der „Sensor aktivieren"-Button im Pop-up startet den Sensor erneut, falls der
  Browser ihn erst nach einer Nutzeraktion freigibt.

## Element magnetisch machen

```tsx
<button data-magnetic data-magnetic-max="14">…</button>

<Magnetic as="a" href="/#features" strength={0.45} max={12}>…</Magnetic>
```

Im Magnetmodus zieht die Engine **alle** markierten Elemente zum Feldpunkt;
nahe Elemente legen mehr Weg zurück (bis 34–72 px) als weit entfernte. Im
Maus-Fallback gelten weiter `strength`, `radius` und `max`.

## Barrierefreiheit

- `prefers-reduced-motion: reduce` schaltet Sensor und Engine ab.
- Der Maus-Fallback ignoriert Touch-Eingaben, Scrollen bleibt unberührt.
- Verschachtelte `[data-magnetic]`-Elemente werden übersprungen.

## Deployment

**Automatisch (empfohlen):** Push auf `main` → GitHub Actions baut `out/`
(`.github/workflows/build-out.yml`) und committet ihn mit `[skip ci]`.

**Manuell:** `npm run deploy:out` löscht `out/`, baut neu, prüft die Dateien,
committet `out/` und pusht nach GitHub (`scripts/build-and-push.mjs`).
Optionen: `-- --no-push` (nur bauen/committen) und `-- --allow-dirty`
(uncommittete Quelldateien zulassen).
