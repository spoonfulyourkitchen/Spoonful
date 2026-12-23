import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Download } from "lucide-react";
import { formatNumber } from "@/lib/interpolate";
import { APK_URL, APP_VERSION, LIBRARY_COUNT } from "@/lib/spoonful-data";

const DESCRIPTION =
  "Every Spoonful feature in one place: " +
  `${formatNumber(LIBRARY_COUNT)} recipes, AI Chef, the full recipe creation flow, ` +
  "calorie tracker, shopping list, community, shared household and the Magnetic UI.";

export const metadata: Metadata = {
  title: "All features",
  description: DESCRIPTION,
  alternates: { canonical: "/about/" },
  openGraph: {
    title: "Spoonful — all features",
    description: DESCRIPTION,
    url: "/about/",
  },
};

const SCREEN_FEATURES = [
  {
    title: "Home",
    text: `A quiet dashboard: number of own recipes, saved dishes, calories so far and two clear next steps (browse the library or ask the AI Chef). Quick links, no clutter, a getting-started path for new cooks.`,
  },
  {
    title: "Discover (recipe library)",
    text: `Search ${formatNumber(LIBRARY_COUNT)} curated recipes by name or ingredient, filter by cuisine, cooking time and diet, browse seasonal picks. Cards show time, difficulty and calories; open one for the full recipe, save it, send its ingredients to the shopping list or start cooking mode.`,
  },
  {
    title: "My Kitchen (create your own recipes)",
    text: "Your private cookbook and the place where recipes are created: write them by hand or save an AI Chef idea, add a cropped photo, edit ingredients and steps at any time, then share with the household or the community when you want to.",
  },
  {
    title: "AI Chef",
    text: "Type what you have, tap quick suggestions, choose dietary and chef options, then generate a recipe — from leftovers or a video link. Three free generations per day, the quota is shown in the header, and every result can be saved to My Kitchen.",
  },
  {
    title: "Saved",
    text: "Library recipes, community posts and personal notes on one private shelf. All saved and Favorites, your own collections for weeknights or guests, search, and a direct jump to the shopping list.",
  },
  {
    title: "Tracker",
    text: "Log meals from a recipe, manually or with the barcode scanner. Macros, remaining calories, a seven-day chart, water and weight journals, plus BMR and TDEE in the planner.",
  },
  {
    title: "Shopping",
    text: "An offline-first list: add items, tick them off, import recipe ingredients with automatic deduplication, share with the household, see open and done counts. It still works without a connection.",
  },
  {
    title: "Community",
    text: "Home cooks sharing real dishes: search recipes, cuisines and chefs, like, rate, comment, add result photos and follow cooks. New and For you feeds, plus report and block for moderation.",
  },
  {
    title: "Household",
    text: "One kitchen for several people: invite by code or QR, see who is cooking in real time, share the shopping list, keep a week plan, pantry, tasks and notes.",
  },
];

const CREATION_STEPS = [
  "Open My Kitchen and tap “+” or “Create your first recipe”.",
  "Enter a title and an optional short description.",
  "Add the ingredients with amount, unit and name.",
  "Add the preparation steps in order, plus cooking time, servings, difficulty and calories.",
  "Add a photo and adjust the crop.",
  "Save the recipe — it is stored privately in My Kitchen.",
  "Edit it whenever you like; ingredients and steps stay structured.",
  "Share it with your household or publish it to the community feed when you are ready.",
  "Send its ingredients to the shopping list or open cooking mode with step timers.",
];

export default function AboutPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 md:py-16">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-terra transition mb-6"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Spoonful
      </Link>

      <p className="text-xs font-semibold tracking-[0.18em] text-terra">
        THE APP
      </p>
      <h1 className="mt-2 font-serif text-3xl md:text-5xl text-ink font-medium">
        Spoonful — A Calmer Kitchen
      </h1>
      <p className="mt-4 text-lg leading-relaxed text-muted">
        Spoonful is a free cooking, nutrition and household app for Android, iOS
        and the web. It combines {formatNumber(LIBRARY_COUNT)} recipes, an AI
        Chef, a full recipe editor for your own dishes, a calorie tracker, an
        offline-first shopping list, a community and one shared household — in 16
        languages and 20 themes.
      </p>

      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {[
          ["Price", "Free"],
          ["Platforms", "Android APK, iOS waitlist, web app"],
          ["Version", APP_VERSION],
          ["Age rating", "13+"],
          ["Recipes", formatNumber(LIBRARY_COUNT)],
          ["Languages", "16"],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-xs font-semibold tracking-[0.12em] text-terra uppercase">
              {label}
            </p>
            <p className="mt-1 text-sm text-ink">{value}</p>
          </div>
        ))}
      </div>

      <h2 className="mt-12 font-serif text-2xl md:text-3xl text-ink">
        Everything you can do
      </h2>
      <div className="mt-5 space-y-5">
        {SCREEN_FEATURES.map((feature) => (
          <section key={feature.title}>
            <h3 className="font-serif text-xl text-ink">{feature.title}</h3>
            <p className="mt-1 text-[15px] leading-relaxed text-ink/90">
              {feature.text}
            </p>
          </section>
        ))}
      </div>

      <h2 className="mt-12 font-serif text-2xl md:text-3xl text-ink">
        Creating a recipe (Rezept erstellen)
      </h2>
      <p className="mt-3 text-[15px] leading-relaxed text-ink/90">
        Every recipe in Spoonful starts in My Kitchen — hand-written or saved
        from the AI Chef:
      </p>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-ink/90">
        {CREATION_STEPS.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>

      <h2 className="mt-12 font-serif text-2xl md:text-3xl text-ink">
        Magnetic UI
      </h2>
      <p className="mt-3 text-[15px] leading-relaxed text-ink/90">
        In the native Android app the interface follows a real magnet: the
        magnetometer measures the field, buttons, cards, arrows, dots and the
        language switcher are pulled toward the magnet with spring physics and
        snap back elastically when it is removed. Without a magnetometer the same
        effect follows touch (or the mouse on desktop), and sensor data never
        leaves the device.
      </p>

      <h2 className="mt-12 font-serif text-2xl md:text-3xl text-ink">
        Good to know
      </h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-ink/90">
        <li>Spoonful is free; the AI Chef includes three generations per day.</li>
        <li>Recipes, shopping list and household can be shared with your household.</li>
        <li>Accounts allow data export and permanent deletion in the settings.</li>
        <li>The app is for everyone aged 13 and older.</li>
        <li>AI recipes and nutrition values are estimates, not medical advice.</li>
      </ul>

      <div className="mt-10 flex flex-wrap items-center gap-3">
        <a
          href={APK_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-full bg-terra px-5 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-terra-dark"
        >
          <Download className="h-4 w-4" /> Download the Android app
        </a>
        <Link
          href="/#phone-stage"
          className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-5 py-3 text-sm font-medium text-ink transition hover:border-terra"
        >
          Try the phone simulator
        </Link>
        <a
          href="/llms.txt"
          className="text-sm text-muted underline decoration-line underline-offset-4 hover:text-terra"
        >
          Machine-readable summary (llms.txt)
        </a>
      </div>
    </article>
  );
}
