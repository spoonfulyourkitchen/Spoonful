## Spoonful 3.7.5

A design update: the menu pushes the screen aside, the tab bar got smoother, and the library header now responds to touch.

### Navigation

- **Push-over menu:** the side menu now slides in from the left and pushes the screen to the right. A narrow strip of the screen stays visible and slightly dimmed. Menu items fade in one after another. Swipe left on the menu to close it, or pull from the left edge to open it.
- **Hold the Tracker tab for shortcuts:** keep your finger on the Tracker tab. A gold ring fills in about 0.35 s, the screen dims, and a white card grows above the tab bar with four quick actions: log a meal, water, weight and barcode. The tab bar stays visible.
- **Smoother tab bar:** a sliding marker moves between tabs with a spring, icons bounce when tapped, and the bar gets shorter while you scroll down.

### Library header

- Swipe sideways on the filter cards (Quick, Easy, Light, Breakfast) to switch filters live while the marker slides along.
- Pull down to open search and filters. Swipe up to fold the header into a compact bar. Hold the cards for quick actions (random recipe, filters).
- The recipe count rolls up while loading.
- A search field grows softly when you tap it.

### Page transitions and details

- A tapped recipe card grows into the detail page; the photo starts rounded and small and settles into place. Back returns to the card. Menus grow from their button.
- Nested corners follow one rule: inside radius = outside radius minus the gap; zero or less stays square.
- Delete now needs a held press instead of a pop-up.
- Favourites show a liquid heart that pops and ripples when you save a recipe.
- Shopping checks draw themselves and squash softly when tapped.
- Buttons that are busy show a moving progress sheen instead of only a spinner.
- Tinted shadows on coloured surfaces, tabular numbers, full-height layout with `svh`, word wrapping for long words, and complete title, description and preview image tags for the web.

### AI Chef and personalization

- **Honest profile line:** the describe box now lists the real data the AI Chef uses: goal, diet, daily calories, allergies, cooking experience and favourite cuisines. With no saved profile it says the chef cooks neutrally.
- **Working goal suggestion:** when your weight trend no longer fits your goal, the Tracker suggests a new goal and recalculates calories, protein, carbs and fat from your latest weight and current body data. One tap updates the Tracker, daily plan and AI Chef, and syncs goal and body data to your account.
- **Profile edits:** weight, age, height, activity, goal, diet, allergies, experience, household and cuisines save once per change, update the whole app, and sync to your account.

### Offline and sync

- Shopping list, saved collections and household data stay readable without a connection. Household writes are queued and replayed; offline shopping adds are kept; profile edits are queued and merged so the newest change wins.
- Tracker meals now send all macros when the connection returns. Sync resumes on app start, when the app returns to the foreground, and when the network comes back.
- Fewer background connection checks; the web app follows the browser's online and offline events.

### Gestures and web

- **Swipe back anywhere:** on iOS, swipe from any point on the screen to go back in the main stacks. The recipe detail page keeps its own swipe back for its shared-element transition.
- **Tap the active tab** to scroll that screen back to the top.
- Tracker quick shortcuts now grow out of the Tracker tab.
- Web: form fields use 16px on touch screens, so the browser does not zoom in when you tap a field. Tracker and water animations are lighter on the web, and controls declare their touch behaviour.
