# Spoonful – Agent Rules (from Salem)

These rules come from Salem's fix lists and voice notes for Spoonful 3.7.5 and later.
All work stays on `D:\Spoonful`. Do not delete files. Keep the app version at 3.7.5 unless Salem asks for a new version.

## Design and motion rules

- Animations are clean, short and smooth. No janky jumps, no layout flicker.
- Every animation works in both directions (open and close, enter and leave).
- UI text is German by default (English when the user switches the app language). No leftover English in German screens.
- **No green in the interface.** Likes, saves and favorites use red (`colors.rose`). Success states, easy badges and check marks use the theme accent (`colors.success` = accent surface in `theme.ts`). Green themes in the theme picker are fine, green UI chrome is not.
- Use theme colours (`colors.*`, `readableText`, `mutedOn`, `rgbaHelper`) so every theme stays readable.
- Respect the brown page head ("Halbkreis"): dark accent header with round bottom corners, never a bottom sheet.

## Navigation shell

- Side menu button sits at the top right. The drawer comes in **from the right**, pushes the page to the left and closes by swiping right.
- Bottom navbar: shrinks cleanly while scrolling (hysteresis, no flicker). The active page indicator and its label must stay big and easy to read.
- Web app: hide all scrollbars (page edge and inner lists).

## Recipe library

- Head filter chips: Frühstück, Mittag, Abendessen, Dessert (in that order). `lunch` and `dinner` both map to `mealType = 'main'` (tracked with `mealSlot`).
- Chips are tappable: tapping the active chip turns it off. Swipe moves to the next meal filter in swipe direction. At the first/last filter a further swipe keeps the filter, it never switches it off.
- Pulling the brown head down grows it and pushes search and cards down. Each further pull opens one more group of four important filters, staggered in.
- Research picks for the extra groups: Schnell (under 15 min), Einfach, Unter 400 kcal, Vegetarisch, then Vegan, Proteinreich, Glutenfrei, In Saison. The "Alle Filter" button opens the complete filter sheet.
- Counters in filters count down instead of popping in (keep `CountUp`).

## My Kitchen / My Recipes

- No chip bar (All saved / Mine / Saved / Collections). Collections live in the same brown half-circle head as the library, with the same grow animation.
- Collections are sorted by recipe count, fullest (top four) first. Pulling further brings the rest in groups of four.
- Overlay "Sammlungen verwalten" opens the manage sheet.

## AI Chef (Recipe Assistant)

- The four most important filters live in the pull-down head: Vegetarisch, Vegan, Schnell, Einfach. Pulling down reveals more (Proteinreich, Glutenfrei, Leichter, Kinderfreundlich). "Alle Filter" opens the full sheet.

## Recipe detail

- Opening a recipe grows the tapped card image into the hero image, then title and descriptions follow quickly one after another. Closing (back button, system back, gesture) plays the reverse animation back toward the card.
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

## Theme switch (Ink)

- Theme change is fast (~700 ms). The old theme is frozen as a snapshot, the new theme applies underneath immediately, and a growing circle from the tap point uncovers the new theme.
- Background, cards, buttons and accents switch exactly when the ink front reaches them.

## In-app notifications

- One toast system: `showNotice` / `AppNoticeHost` in `mobile/src/components/AppNotice.tsx`.
- Dark or light inverted card at the top centre, never clipped, max width ~430, clear icon, title, body and action pills.
- Short spring in from the top, soft slide out, swipe up or X closes. Auto-hide ~3 s (5.2 s with actions, errors stay until dismissed).
- Never put a "Working…" state on a button before a notice. Give feedback immediately (optimistic update + notice).

## Repo notes

- Web app is React Native Web over `mobile/App.tsx` and `mobile/src/**`; web specifics live in `webapp/src/shims` and `webapp/src/web`. Build with `cd webapp && npm run build`.
- Env and secrets stay out of commits and chat. Working tree changes from earlier sessions must not be reverted.
- Push to `main` triggers the Vercel build; live check at `https://spoonful-app.vercel.app/app` and `/app/version.json` for the build id.
