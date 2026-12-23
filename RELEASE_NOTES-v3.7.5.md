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
