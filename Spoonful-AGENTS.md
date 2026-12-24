# Spoonful – Agent Rules (from Salem)

These rules come from Salem's fix lists and voice notes for Spoonful 3.7.5 and later (3.7.6, 3.7.7, 3.7.8).
All work stays on `D:\Spoonful`. Do not delete files. The current app version is **3.7.5**; bump `mobile/src/config.ts`, `webapp/package.json`, `mobile/android/app/build.gradle` (versionCode) and this file together for every new build. `webapp` writes `{ build, version }` into `dist/version.json`.

## Design and motion rules

- Animations are clean, short and smooth. No janky jumps, no layout flicker.
- Every animation works in both directions (open and close, enter and leave).
- UI text is German by default (English when the user switches the app language). No leftover English in German screens.
- **No green in the interface.** Likes, saves and favorites use red (`colors.rose`). Success states, easy badges and check marks use the theme accent (`colors.success` = accent surface in `theme.ts`). Green themes in the theme picker are fine, green UI chrome is not.
- Use theme colours (`colors.*`, `readableText`, `mutedOn`, `rgbaHelper`) so every theme stays readable.
- Respect the brown page head ("Halbkreis"): dark accent header with round bottom corners, never a bottom sheet.

## Navigation shell

- Side menu button sits at the top right. The drawer comes in **from the right**, pushes the page to the left and closes by swiping right.
- Bottom navbar: all six tabs (Entdecken, Meine Küche, KI-Koch, Tracker, Einkauf, Haushalt) fit the screen width at once, equal columns, no horizontal scrolling, no cut-off tab. Each tab has its own pill that springs in on focus (no absolute moving indicator that can drift). Labels stay readable (>= 10.8 px, shrink-to-fit if needed). The bar is an overlay at the bottom and shrinks cleanly while scrolling (hysteresis, 68 -> 58 px, no layout jump of the page). Scroll views keep >= 96 px bottom padding.
- Tab switches do not cross-fade screens (`animation: 'none'`); otherwise two screens show through each other.
- Web app: hide all scrollbars (page edge and inner lists).
- **App start:** with a cached session (`spoonful:session` in AsyncStorage/localStorage) the app opens right away on the last main tab (`spoonful:last-screen`, written by `webapp/src/web/glue.ts`), without waiting for the splash; Supabase confirms the login in the background. The splash only blocks on the very first load, a logged-out start or after sign-out. Signed-out/sign-in routes are never cached as last screen.
- **Web pull guard:** `overscroll-behavior-y: none` on html/body only. Never put `overscroll-behavior-y: contain` on `#root *`: Chrome Android 144+ traps touch drags that start on `overflow: hidden` descendants and then the page won't scroll at all (live bug in 3.7.7, fixed in 3.7.8). `guardPullToRefresh()` in `webapp/src/web/glue.ts` keeps one non-passive `touchmove` listener on document (capture, registered at startup) and calls `preventDefault` on every touchmove of a gesture that started on `[data-pull-head="1"]`; all other gestures return at once and scroll natively. A finger on the head moves only the head (pull down opens it, drag up closes it) and never scrolls the page or list - closing the head must not scroll the list. `ExpandableHero` claims every vertical drag on the head in both directions for the same rule on native. Keep the listener on document and registered before gestures: a listener on the head element alone gave non-cancelable touchmoves in Chromium, adding it during touchstart is not cancelable on iOS Safari. Applies to every pull-down head (Library, My Kitchen, KI-Chef).
- **Household pages:** the five tabs (Übersicht, Aufgaben, Einkauf, Plan, Mehr; "Plan" only for de/en, other languages use `s.hhPlanSection`) are one clean segmented control that fits the width at once (no cut-off horizontal pill row, no horizontal scrolling) with a sliding active indicator and a short fade/rise content switch. Swiping left/right on the content moves to the next/previous page (clear horizontal drags only, never while typing).

## Recipe library

- Head layout (top to bottom): eyebrow + title + recipe count; meal row (Frühstück, Mittag, Abendessen, Dessert) one row of four as a swipe slider; "Weiter ziehen" + "Alle Filter" row. The **cuisine button** ("Küche" with Globe icon and chevron, or the active cuisine name) sits permanently in the hero top-right (`right` prop of `ExpandableHero`) and opens the cuisine sheet. It is always visible, not hidden behind a pull.
- Pull layers in the head: **pull 1 = calories row** (Unter 400 / 400–700 / Über 700 / Alle, single-select, "Alle" = no calorie filter). **Then the most-used filters** in a 2-column grid: Proteinreich, Low Carb, Vegetarisch, Vegan. Pulling further reveals the next group: Schnell, Einfach, Glutenfrei, Saison. No filter may appear twice in the head; every filter stays available in the "Alle Filter" sheet.
- Diet keys stored on catalog recipes use **underscores** (`high_protein`, `low_carb`, `gluten_free`, `dairy_free`, `nut_free`, `halal`, `pescatarian`, `vegan`, `vegetarian`; see `catalog_meta.diets`). Never send hyphenated keys to `catalog_page`. Saved filters/presets are normalized (`-` -> `_`, deduplicated) on load so old states still match. Labels go through `formatDiet` (no raw keys).
- Head elements must stay still while the head is pulled: the meal slider row and the filter rows do not move with the finger; only the hero grows and the new layers unfold below. `RevealItem` reveals layers with opacity only (no translate that would slide the chips around).
- Head filter chips: Frühstück, Mittag, Abendessen, Dessert (in that order, one row of four, same design). `lunch` and `dinner` both map to `mealType = 'main'` (tracked with `mealSlot`).
- Swipe rule: **swipe only applies to a group of four where exactly one can be chosen** (the four meal chips). Every other filter is tap/choose only. At the first/last meal a further swipe keeps the filter; it never switches it off. Tapping the active meal chip turns it off.
- There is no separate filter button next to the search bar (no duplicate). Filter access is the "Alle Filter" button in the head and the filter sheet.
- Pulling the brown head down follows the finger 1:1: groups grow directly with the pull, a soft rubber band resists past the last group, and release springs to the nearest group boundary using velocity. One pull level opens one group.
- Filter changes never blank or dim the list: old cards stay fully visible until the new page arrives, then swap in with a short soft fade; scroll resets to the top without a loader flash. No `removeClippedSubviews` on web.
- Counters in filters count down instead of popping in (keep `CountUp`).
- **Card entrance:** the card photo comes first (tiny blurred preview at once, real photo fades in over 170 ms with a small scale settle from 1.055). Title, meta row and kcal badge follow right after, staggered 40–60 ms apart (opacity only, quick) so the text never pops in all at once. Like/buttons follow the same stagger order.
- **Images (speed):** Wikimedia Commons images never use `Special:FilePath` at runtime. `mobile/src/lib/image-url.ts` builds direct `upload.wikimedia.org/wikipedia/commons/thumb/<md5[0]>/<md5[0:2]>/<file>/<bucket>px-<file>` URLs in TypeScript (md5 of the underscored file name). Buckets are `[120, 250, 500]` max: Commons answers widths above the original file with HTTP 400, and 500 px stays around 20–35 kB. `thumbWidth` is multiplied by 1.5 for retina and clamped to 500. Supabase storage uses `/render/image` (tiny = width 24, quality 25). `tinyUrl` gives a ~1 kB preview (120 px Commons or 24 px render) shown blurred behind the real photo; no skeleton boxes. `webapp/index.html` preconnects to `commons.wikimedia.org` and `upload.wikimedia.org`.
- The catalog (`catalog_page`) reads recipes without image URL last; prefetch in batches keeps fast.

## My Kitchen / My Recipes

- No "All / All saved" chip and no "My Own / Saved" chip; the list always shows everything unless a collection is picked. Collections live in the same brown half-circle head as the library, with the same grow animation.
- The four collections with the most recipes sit in the head (2 x 2). Pulling the head further brings the rest in groups of four. Tapping an active collection clears the filter.
- Overlay "Sammlungen verwalten" opens the manage sheet.

## AI Chef (Recipe Assistant)

- Head: eyebrow, title, 2 x 2 top filters (Vegetarisch, Vegan, Schnell, Einfach). **Servings sit cleanly inside the head**: a "Portionen" caps label with a translucent pill (minus / "N Portion(en)" / plus), saved to household size. There is **no separate servings/filter row below the head** and no second filter button: "Alle Filter" lives only in the head, with a count badge (`openAllCount`).
- Pull-down groups: more filters (Proteinreich, Glutenfrei, Leichter, Kinderfreundlich) and a time row (15 / 30 / 45 / 60 Min., single-select). The full filter sheet keeps every filter (time, difficulty, spice, diet, etc.) in the same style as the Library.
- The three cards (Verfügbare Zutaten / Beschreibe, was du willst / Rezept aus einem Video) are a pager: cards follow the finger, neighbours dim and shrink slightly, release snaps to the projected card, page bars animate. Each card is one glass card with a header row (42 px accent-soft icon tile, bold title, small subtitle, optional count badge), a divider and a tinted inner input area; suggestion chips are outlined pills, the add button is a square accent button. All cards share the same minimum height (`PAGE_MIN`).
- History ("Letzte Ergebnisse"): one `GlassCard` list with rows (42 px icon tile — video or sparkles, title, meta line "Badge · Küche · kcal · Min.", chevron) separated by inset dividers; header shows the recipe count and a bordered "Verlauf löschen" pill. History entries store `createdAt`; max 24 entries in `spoonful:ai-history`.
- Generated recipe sheet: springs up from the bottom over a fading backdrop (not a centred pop-up). Photo hero (224 px, thumbnail), dark gradient, "KI-Rezept"/video badge top-left, round close button top-right. Body: serif title, meta pills, description (max 3 lines), up to five ingredient chips + "+N". Footer: two full-width buttons — dark primary "Ganzes Rezept ansehen", outlined save "In meine Rezepte speichern" (accent + check when saved). Labels must never truncate.
- Generation keeps the "Wird generiert..." button label while busy; errors show in rose.

## Recipe detail

- Opening a recipe is a clean shared-element transition: the page background fades in, the tapped card image flies into the hero image (same geometry, radius closes to 0), then the content and the bottom action bar rise in as one short block. Closing (back button, system back, gesture) flies the hero back to the card while the page fades, with no whole-page scale or jitter. Without a measured origin the page fades and rises.
- Nutrition labels never wrap (`InfoBox` single line, small caps). Dietary tags are localized (`formatDiet`).
- The like/favorite button is red (`colors.rose`), never green.
- All round action buttons beside the like (cart, share, tracker, save, etc.) use `PressFillButton`: short scale dip, accent fill, icon pop, soft ring.
- **Cart button stays filled** once the recipe is on the shopping list (like the tracker button): state matches either the local press (`cartLocal`) or an existing shopping-list row with the same recipe title (`cartOnServer`), so it stays in its added colour after going back, reopening or reloading. A second tap only shows the notice "already added"; a failed add resets the local state.
- No "Working…" label on buttons. Show feedback at once.
- Start Cooking is always labelled and never shows a busy state.

## Shopping list

- Only the input bar and the add button sit inside the brown head. Make the head slightly taller.
- The 0/100 % progress and everything else stay outside the head.
- Long open lists load in batches: pulling/scrolling further down brings the next items in with a small slide-up.

## Tracker

- Top tabs Meals / Water / Barcode / Weight are a clean segmented control with a sliding indicator. No white frame, no cheap pill row.
- Cards hug their content (no huge empty minimum heights). Tab switch: short fade + rise + tiny scale settle, no sideways slide.
- Water card: big litres count tweens, a bucket tank fills with a soft spring, percent pill, +250/+500/+750 ml buttons with press scale. Weight card: chart bars grow one after another from the baseline, save button shows a spinner while busy. Meals card: progress bar fills smoothly, entries have a soft icon tile. Macro labels in the head never wrap.

## Theme switch (Ink)

- Theme change runs about **1.4 s** (`INK_MS = 1400`, ease-in-out cosine) so the ink is clearly visible but snappier than the old 2 s.
- The old theme is frozen as a snapshot layer (`#root` clone, fixed, `pointerEvents: none`, scroll offsets/input values copied) and the new theme is applied underneath immediately. The snapshot is cut away (`clip-path: path(evenodd, outerRect + inkShape)`) with an **organic, irregular ink shape**: 88-point wobbly blob (3/5/8/13-lobe sine wobble plus slow fingers) that flows with time, plus 3–5 small leading droplets ahead of the front. Crisp edge: **no blur, no soft mask feather, no perfect circle**. Fallback for browsers without even-odd `path()` is a hard-stopped radial gradient mask (never blurred). Reduced motion / native switches the theme in one step.
- Background, cards, buttons and accents switch exactly when the ink front reaches them. Theme preview cards always use the current theme's text colours so names stay readable on every theme.
- Check the ink on the production build (`webapp/dist`, e.g. `vite preview`): the dev server's React re-render starves the first frames after `applyTheme`.

## In-app notifications

- One toast system: `showNotice` / `AppNoticeHost` in `mobile/src/components/AppNotice.tsx`.
- Inverted card (light on dark themes, dark on light themes) at the top centre, never clipped, max width ~440: 42 px tone icon tile (accent for success, rose for error, neutral otherwise), bold title, readable body, round X orb, action pills (primary = inverted pill, ghost = translucent with border, danger = rose). A thin timer bar runs along the bottom edge (accent; turns rose on error). Larger type than the old toast — notifications are a feature, not a footnote.
- Short spring in from the top, soft slide out, swipe up or X closes. Auto-hide ~3 s (6.5 s with actions, errors stay until dismissed).
- **Settings → language:** no phone/blocking pop-up after picking a language. The picker closes and an in-app notice in the new language says "Sprache geändert" with the language name as body (or the restart hint for RTL languages), a primary "Jetzt neu starten" pill when a restart is needed, and a ghost "Rückgängig" (Undo) pill that switches back at once. `onPicked(next)` compares against the stored language before the pick (the closure `lang` is stale) so the notice always fires.
- Never put a "Working…" state on a button before a notice. Give feedback immediately (optimistic update + notice).

## Motion review

- Review animations with complete frame strips (not single mid-frames). Animations must be long enough to read and short enough not to annoy: UI transitions 180-400 ms, ink ~1.4 s, presses 90-150 ms.
- No cross-fading tabs, no layout jumps from shrinking bars, no scale-down of whole pages on close.

## Repo notes

- Web app is React Native Web over `mobile/App.tsx` and `mobile/src/**`; web specifics live in `webapp/src/shims` and `webapp/src/web`. Build with `cd webapp && npm run build`; typecheck with `cd mobile && npx tsc --noEmit -p tsconfig.json`.
- Env and secrets stay out of commits and chat. Working tree changes from earlier sessions must not be reverted.
- Push to `main` triggers the Vercel build; live check at `https://spoonful-app.vercel.app/app` and `/app/version.json` for the build id (`version` field = app version).
