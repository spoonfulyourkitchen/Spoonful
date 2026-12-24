# Spoonful – Agent Rules (from Salem)

These rules come from Salem's fix lists and voice notes for Spoonful 3.7.5 and later (3.7.6).
All work stays on `D:\Spoonful`. Do not delete files. Keep the app version at 3.7.6 unless Salem asks for a new version.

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

## Recipe library

- Head filter chips: Frühstück, Mittag, Abendessen, Dessert (in that order, one row of four, same design). `lunch` and `dinner` both map to `mealType = 'main'` (tracked with `mealSlot`).
- Swipe rule: **swipe only applies to a group of four where exactly one can be chosen** (the four meal chips). Every other filter (old presets, pull groups, diet chips) is tap/choose only. At the first/last meal a further swipe keeps the filter; it never switches it off. Tapping the active meal chip turns it off.
- There is no separate filter button next to the search bar (no duplicate). Filter access is the "Alle Filter" button in the head and the filter sheet.
- Pulling the brown head down follows the finger 1:1: groups grow directly with the pull, a soft rubber band resists past the last group, and release springs to the nearest group boundary using velocity. One pull level opens one group.
- Group 1 (visible on the first pull) brings back the original four quick filters in one row of four, same design as the meal chips: Schnell (under 15 min), Einfach, Leicht (under 400 kcal), Frühstück. The newer groups stay: Schnell, Einfach, Unter 400 kcal, Vegetarisch, then Vegan, Proteinreich, Glutenfrei, In Saison. The "Alle Filter" button opens the complete filter sheet.
- Filter changes never blank or dim the list: old cards stay fully visible until the new page arrives, then swap in with a short soft fade; scroll resets to the top without a loader flash. No `removeClippedSubviews` on web.
- Counters in filters count down instead of popping in (keep `CountUp`).

## My Kitchen / My Recipes

- No "All / All saved" chip and no "My Own / Saved" chip; the list always shows everything unless a collection is picked. Collections live in the same brown half-circle head as the library, with the same grow animation.
- The four collections with the most recipes sit in the head (2 x 2). Pulling the head further brings the rest in groups of four. Tapping an active collection clears the filter.
- Overlay "Sammlungen verwalten" opens the manage sheet.

## AI Chef (Recipe Assistant)

- The four most important filters live in the pull-down head: Vegetarisch, Vegan, Schnell, Einfach. Pulling down reveals more (Proteinreich, Glutenfrei, Leichter, Kinderfreundlich). "Alle Filter" opens the full sheet.

## Recipe detail

- Opening a recipe is a clean shared-element transition: the page background fades in, the tapped card image flies into the hero image (same geometry, radius closes to 0), then the content and the bottom action bar rise in as one short block. Closing (back button, system back, gesture) flies the hero back to the card while the page fades, with no whole-page scale or jitter. Without a measured origin the page fades and rises.
- Nutrition labels never wrap (`InfoBox` single line, small caps). Dietary tags are localized (`formatDiet`).
- The like/favorite button is red (`colors.rose`), never green.
- All round action buttons beside the like (cart, share, tracker, save, etc.) use `PressFillButton`: short scale dip, accent fill, icon pop, soft ring.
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

## AI Chef

- The three cards (Zutaten / Beschreiben / Video) sit in a clean pager: cards follow the finger, neighbours dim and shrink slightly, release snaps to the projected card (distance + fling), page bars animate their height. Equal card heights, one dots row above the pager, no dots inside the cards. Eyebrow is localized ("Spoonful · KI-Chef"). Servings use singular/plural.

## Theme switch (Ink)

- Theme change runs about 2 seconds (1950 ms, ease-in-out) so the colour flow is clearly visible as ink running over the background. The old theme stays frozen as a snapshot, the new theme applies underneath immediately, and a wide soft-edged ink front grows from the tap point and uncovers the new theme.
- Background, cards, buttons and accents switch exactly when the ink front reaches them. Theme preview cards always use the current theme's text colours so names stay readable on every theme.

## In-app notifications

- One toast system: `showNotice` / `AppNoticeHost` in `mobile/src/components/AppNotice.tsx`.
- Dark or light inverted card at the top centre, never clipped, max width ~430, clear icon, title, body and action pills.
- Short spring in from the top, soft slide out, swipe up or X closes. Auto-hide ~3 s (5.2 s with actions, errors stay until dismissed).
- Never put a "Working…" state on a button before a notice. Give feedback immediately (optimistic update + notice).

## Motion review

- Review animations with complete frame strips (not single mid-frames). Animations must be long enough to read and short enough not to annoy: UI transitions 180-400 ms, ink ~2 s, presses 90-150 ms.
- No cross-fading tabs, no layout jumps from shrinking bars, no scale-down of whole pages on close.

## Repo notes

- Web app is React Native Web over `mobile/App.tsx` and `mobile/src/**`; web specifics live in `webapp/src/shims` and `webapp/src/web`. Build with `cd webapp && npm run build`.
- Env and secrets stay out of commits and chat. Working tree changes from earlier sessions must not be reverted.
- Push to `main` triggers the Vercel build; live check at `https://spoonful-app.vercel.app/app` and `/app/version.json` for the build id.
