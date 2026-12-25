## Spoonful 3.7.5

A design update: the menu pushes the screen aside, the tab bar got smoother, and the library header now responds to touch.

### New

- **Push-over side menu:** slides in from the left, pushes the screen to the right with a dimmed strip still visible, and staggers the menu items in. Swipe left to close, pull from the left edge to open.
- **Hold the Tracker tab for shortcuts:** a gold ring fills in about 0.35 s, the screen dims, and a white card rises above the tab bar with four quick actions (meal, water, weight, barcode).
- **Premium tab bar:** sliding spring marker, bouncing icons on tap, and a bar that shrinks while scrolling.
- **Interactive library header:** swipe between filter cards (Quick, Easy, Light, Breakfast) to sort live, pull down for search and filters, swipe up to fold the header into a compact bar, hold for quick actions such as a random recipe. The recipe count counts up on load.
- **Transitions:** a tapped recipe card becomes the page, menus grow from their button, pages enter softly.
- **Micro-interactions:** liquid heart when saving a favourite, hand-drawn check marks in the shopping list, toggle squash, hold-to-confirm delete, search field growth on focus, progress sheen on busy buttons.
- **Polish:** concentric corner radii, tinted shadows on coloured surfaces, tabular numbers, `svh` full height, better wrapping for long words, and complete web title, description and preview image tags.
- **AI Chef profile line:** the describe box now lists the real data the AI uses: goal, diet, daily calories, allergies, cooking experience and favourite cuisines. With no profile it says the chef cooks neutrally.
- **Goal suggestion:** when your weight trend no longer fits your goal, the Tracker suggests a new goal and recalculates calories, protein, carbs and fat from your latest weight. One tap updates the app and syncs goal and body data to your account.
- **Profile edits:** goal, diet, allergies, experience, household and cuisines save once and sync to your account.
- **Offline and sync:** shopping list, collections and household data stay readable offline; household writes are queued and replayed; offline shopping adds are kept; profile edits are queued and merged; meals send all macros; sync resumes on app start, on return to the foreground and when the network returns. Fewer background connection checks.
- **Swipe back anywhere:** on iOS, swipe from any point on the screen to go back in the main stacks (the recipe detail page keeps its own swipe back).
- **Active tab:** tap the active tab to scroll that screen back to the top.
- **Tracker shortcuts:** the quick menu now grows out of the Tracker tab.
- **Web:** form fields use 16px on touch screens so the browser does not zoom on focus; lighter tracker and water animations; touch behaviour set on controls.

### Checks

- Version check, TypeScript, Jest tests, ESLint and the web build pass; the release APK passes the APK check (arm64-v8a and armeabi-v7a, Hermes bundle, no secrets).
- Main flows checked in the browser in phone size: tabs, menu, swipe and hold gestures, search, filter cards, delete, favourite and reload, plus personalization: AI profile line, profile edits, goal suggestion, account sync, offline queue and reload.

### Installation

- **From 3.7.2 or newer:** install the APK over the existing app. The signature is the same and nothing is lost.
