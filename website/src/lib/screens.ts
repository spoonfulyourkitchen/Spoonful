export const SCREEN_IDS = [
  "home",
  "library",
  "kitchen",
  "ai",
  "saved",
  "tracker",
  "shopping",
  "community",
  "household",
] as const;

export type ScreenId = (typeof SCREEN_IDS)[number];

export type ScreenMeta = {
  id: ScreenId;
  title: string;
  eyebrow: string;
  kicker: string;
  description: string;
  points: string[];
};

export const SCREENS: ScreenMeta[] = [
  {
    id: "home",
    title: "Home",
    eyebrow: "Good evening",
    kicker: "A calmer kitchen, every time you open the app.",
    description:
      "Your day starts on a quiet dashboard: recipe count, saved dishes, calories so far, and two clear next steps — browse the library or ask the AI Chef.",
    points: ["Live counts from your kitchen", "Quick links, no clutter", "Getting-started path for new cooks"],
  },
  {
    id: "library",
    title: "Discover",
    eyebrow: "Explore the collection",
    kicker: "A recipe library with 4,100 curated dishes.",
    description:
      "Search by name or ingredient, filter by cuisine, time and diet, then open a full recipe. Cards show time, difficulty and calories — nothing overflows the frame.",
    points: ["4,100 editorial recipes", "Search, filters, seasonal picks", "Tap a card for the full dish"],
  },
  {
    id: "kitchen",
    title: "My Kitchen",
    eyebrow: "Your kitchen",
    kicker: "Write recipes you actually keep.",
    description:
      "Build your own book: type a recipe, save an AI Chef idea, add photos and crop them. Your kitchen stays private until you share it.",
    points: ["Editor with ingredients and steps", "Save AI ideas as your own", "Share to household or community"],
  },
  {
    id: "ai",
    title: "AI Chef",
    eyebrow: "Spoonful · AI Chef",
    kicker: "Tell it what you have. It cooks up a recipe.",
    description:
      "Type ingredients, tap quick suggestions, set dietary and chef options, then generate. Three uses a day for everyone — moderators unlimited. No keys live in the app.",
    points: ["From leftovers or a video link", "Dietary and chef options", "Daily quota shown in the header"],
  },
  {
    id: "saved",
    title: "Saved",
    eyebrow: "Your private shelf",
    kicker: "Bookmark dishes you want to cook again.",
    description:
      "Library recipes, community posts and your own notes live on one shelf. Split All saved and Favorites, search, then send ingredients to the list.",
    points: ["All saved and favorites", "Collections for weeknights or guests", "Jump to shopping from any card"],
  },
  {
    id: "tracker",
    title: "Tracker",
    eyebrow: "Daily nutrition",
    kicker: "Calories, water, weight — without a noisy page.",
    description:
      "Log a meal from a recipe, by hand, or with the barcode scanner. Folders stay closed until you need them. Macros, remaining calories and a seven-day chart sit on solid cards.",
    points: ["Recipe, manual or barcode log", "Water and weight journals", "Plan, BMR and TDEE in one card"],
  },
  {
    id: "shopping",
    title: "Shopping",
    eyebrow: "What you need",
    kicker: "A list that feels instant, even offline.",
    description:
      "Add items, tick them off, pull ingredients from a recipe. The list lives on the device first, then syncs. Household share waits until you are back online.",
    points: ["Local-first, no waiting", "Deduped recipe ingredients", "Open and done counts, clearly written"],
  },
  {
    id: "community",
    title: "Community",
    eyebrow: "From the Spoonful community",
    kicker: "Home cooks sharing real plates — not filler.",
    description:
      "Search recipes, cuisines and chefs, filter, then open the full post. Like, comment, follow a cook, or be the first to share one of yours.",
    points: ["New and For you feeds", "Comments, photos, follows", "Report and block when you need to"],
  },
  {
    id: "household",
    title: "Household",
    eyebrow: "Together",
    kicker: "One kitchen, several people, no double dinners.",
    description:
      "Invite with a code or QR. See who is cooking, share the shopping list, keep a week plan, pantry, tasks and notes. Roles stay on the server.",
    points: ["Members, invites, QR", "Week plan and shared lists", "Live cooking status"],
  },
];

export function screenIndex(id: ScreenId): number {
  return SCREEN_IDS.indexOf(id);
}

export function nextScreen(id: ScreenId): ScreenId {
  const i = screenIndex(id);
  return SCREEN_IDS[(i + 1) % SCREEN_IDS.length];
}

export function prevScreen(id: ScreenId): ScreenId {
  const i = screenIndex(id);
  return SCREEN_IDS[(i - 1 + SCREEN_IDS.length) % SCREEN_IDS.length];
}
