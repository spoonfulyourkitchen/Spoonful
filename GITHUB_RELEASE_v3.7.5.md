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

### Checks

- TypeScript and the web build pass.
- Main flows checked in the browser in phone size: tabs, menu, swipe and hold gestures, search, filter cards, delete, favourite and reload.

### Installation

- **From 3.7.2 or newer:** install the APK over the existing app. The signature is the same and nothing is lost.
