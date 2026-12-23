"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  IconBars,
  IconBell,
  IconBookmark,
  IconCalc,
  IconCart,
  IconChat,
  IconChef,
  IconChevron,
  IconClock,
  IconFlame,
  IconHeart,
  IconHouse,
  IconMenu,
  IconPeople,
  IconPlus,
  IconQr,
  IconSearch,
  IconSend,
  IconShare,
  IconSliders,
  IconSpark,
} from "@/components/Icons";
import { useLanguage } from "@/lib/language-context";
import { formatNumber } from "@/lib/interpolate";
import { LIBRARY_COUNT } from "@/lib/spoonful-data";
import type { ScreenId } from "@/lib/screens";

function StatusBar({ time = "19:46" }: { time?: string }) {
  return (
    <div className="flex items-center justify-between px-5 pt-2 text-[10px] font-medium text-ink/80">
      <span>{time}</span>
      <span className="flex items-center gap-1 tracking-wide">25%</span>
    </div>
  );
}

function AppHeader() {
  return (
    <div className="flex items-center justify-between border-b border-line px-3 py-2">
      <div className="flex items-center gap-2">
        <span className="grid h-8 w-8 place-items-center overflow-hidden rounded-lg border border-line bg-surface">
          <img src="/logo/mark.png" alt="" className="h-6 w-6 object-contain" />
        </span>
        <span className="font-serif text-[20px] leading-none text-ink">
          spoonful
        </span>
      </div>
      <IconMenu size={20} className="text-ink" />
    </div>
  );
}

function BottomNav({
  active,
  set,
}: {
  active: string;
  set: "main" | "life";
}) {
  const { t } = useLanguage();
  const main = [
    { id: "library", label: t.screens.library.title, Icon: IconBars },
    { id: "kitchen", label: t.screens.kitchen.title, Icon: IconChef },
    { id: "ai", label: t.screens.ai.title, Icon: IconChat },
    { id: "saved", label: t.screens.saved.title, Icon: IconBookmark },
    { id: "tracker", label: t.screens.tracker.title, Icon: IconFlame },
  ];
  const life = [
    { id: "saved", label: t.screens.saved.title, Icon: IconBookmark },
    { id: "tracker", label: t.screens.tracker.title, Icon: IconFlame },
    { id: "community", label: t.screens.community.title, Icon: IconPeople },
    { id: "shopping", label: t.screens.shopping.title, Icon: IconCart },
    { id: "household", label: t.screens.household.title, Icon: IconHouse },
  ];
  const tabs = set === "main" ? main : life;
  return (
    <div className="mt-auto flex items-end border-t border-line bg-cream px-1 pb-2 pt-1">
      {tabs.map((tab) => {
        const on = tab.id === active;
        return (
          <div key={tab.id} className={`nav-tab ${on ? "active" : ""}`}>
            <span className="nav-ico">
              <tab.Icon size={16} />
            </span>
            <span className="truncate max-w-[50px]">{tab.label}</span>
            {on ? (
              <span className="mt-0.5 h-1 w-1 rounded-full bg-terra" />
            ) : (
              <span className="mt-0.5 h-1 w-1" />
            )}
          </div>
        );
      })}
    </div>
  );
}

function Shell({
  children,
  active,
  set,
  time,
}: {
  children: ReactNode;
  active: string;
  set: "main" | "life";
  time?: string;
}) {
  return (
    <div className="app-scroll select-none">
      <StatusBar time={time} />
      <AppHeader />
      <div className="min-h-0 flex-1 overflow-hidden px-3 pt-2">{children}</div>
      <BottomNav active={active} set={set} />
    </div>
  );
}

function Empty({
  icon,
  title,
  body,
}: {
  icon: ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div className="flex flex-col items-center px-4 pt-8 text-center">
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-terra-soft text-terra">
        {icon}
      </div>
      <p className="font-serif text-[16px] leading-tight text-ink">{title}</p>
      <p className="mt-1 text-[11px] leading-snug text-muted">{body}</p>
    </div>
  );
}

function HomeScreen() {
  const { t } = useLanguage();
  return (
    <Shell active="home" set="main" time="20:06">
      <p className="text-[10px] font-semibold tracking-[0.14em] text-terra">
        {t.screens.home.eyebrow.toUpperCase()}
      </p>
      <h3 className="font-serif text-[24px] leading-none text-ink">
        {t.screens.home.title}
      </h3>
      <p className="mt-1 text-[11px] text-muted">{t.screens.home.kicker}</p>
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        {[
          { Icon: IconChef, n: "0", l: t.screens.kitchen.title },
          { Icon: IconBookmark, n: "0", l: t.screens.saved.title },
          { Icon: IconFlame, n: "0", l: "kcal" },
        ].map((c) => (
          <div key={c.l} className="solid-card px-1 py-2 text-center">
            <c.Icon size={14} className="mx-auto text-terra" />
            <p className="mt-1 font-serif text-lg leading-none">{c.n}</p>
            <p className="mt-0.5 text-[9px] text-muted truncate">{c.l}</p>
          </div>
        ))}
      </div>
      <div className="solid-card mt-2.5 p-3">
        <p className="font-serif text-[14px] leading-tight">
          {t.screens.home.kicker}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-terra-soft px-2 py-1 text-[10px] font-medium text-terra">
            <IconBars size={11} /> {t.screens.library.title}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-terra-soft px-2 py-1 text-[10px] font-medium text-terra">
            <IconSpark size={11} /> {t.screens.ai.title}
          </span>
        </div>
      </div>
      <p className="mt-3 text-[10px] font-semibold tracking-[0.12em] text-muted">
        QUICK LINKS
      </p>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
        {[
          { Icon: IconChef, l: t.screens.kitchen.title },
          { Icon: IconFlame, l: t.screens.tracker.title },
          { Icon: IconPeople, l: t.screens.community.title },
          { Icon: IconBookmark, l: t.screens.saved.title },
        ].map((x) => (
          <span
            key={x.l}
            className="solid-card flex items-center gap-1.5 px-2 py-2 text-[11px] font-medium truncate"
          >
            <x.Icon size={14} className="text-terra shrink-0" /> {x.l}
          </span>
        ))}
      </div>
      <p className="mt-3 text-[10px] font-semibold tracking-[0.12em] text-muted">
        GETTING STARTED
      </p>
      <div className="solid-card mt-1.5 space-y-2 p-3 text-[11px]">
        <p className="flex items-center gap-2">
          <span className="grid h-5 w-5 place-items-center rounded-md bg-terra-soft text-terra shrink-0">
            <IconPlus size={12} />
          </span>
          <span className="truncate">{t.screens.kitchen.kicker}</span>
        </p>
        <p className="flex items-center gap-2">
          <span className="grid h-5 w-5 place-items-center rounded-md bg-terra-soft text-terra shrink-0">
            <IconBookmark size={12} />
          </span>
          <span className="truncate">{t.screens.saved.kicker}</span>
        </p>
      </div>
    </Shell>
  );
}

function FoodThumb({ src, label }: { src: string; label: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        aria-hidden="true"
        className="grid h-full w-full place-items-center bg-gradient-to-br from-terra-soft to-cream-3"
      >
        <span className="font-serif text-[20px] leading-none text-terra">
          {label.slice(0, 1)}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt=""
      className="h-full w-full object-cover"
      onError={() => setFailed(true)}
    />
  );
}

const LIBRARY = [
  { title: "Aardappelgratin", min: 90, diff: "Easy", kcal: 390, img: "/food/gratin.jpg" },
  { title: "Ab-e Zafran", min: 17, diff: "Easy", kcal: 135, img: "/food/saffron.jpg" },
  { title: "Abitibi Tart", min: 120, diff: "Medium", kcal: 520, img: "/food/tart.jpg" },
  { title: "Abosh Bowl", min: 40, diff: "Easy", kcal: 260, img: "/food/bowl.jpg" },
  { title: "Açaí Bowl", min: 15, diff: "Easy", kcal: 180, img: "/food/acai.jpg" },
  { title: "Acarajé", min: 45, diff: "Medium", kcal: 410, img: "/food/acaraje.jpg" },
];

function LibraryScreen() {
  const { t, lang } = useLanguage();
  return (
    <Shell active="library" set="main">
      <p className="text-[10px] font-semibold tracking-[0.14em] text-terra">
        {t.screens.library.eyebrow.toUpperCase()}
      </p>
      <h3 className="font-serif text-[24px] leading-none text-ink">
        {t.screens.library.title}
      </h3>
      <p className="mt-1 text-[11px] text-muted">
        {formatNumber(LIBRARY_COUNT, lang)} recipes
      </p>
      <div className="mt-2 flex gap-1.5">
        <div className="flex flex-1 items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1.5 text-[11px] text-muted truncate">
          <IconSearch size={13} className="shrink-0" /> Search recipes...
        </div>
        <span className="grid h-8 w-8 place-items-center rounded-xl border border-line bg-surface text-ink shrink-0">
          <IconSliders size={14} />
        </span>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5 overflow-hidden">
        {LIBRARY.slice(0, 4).map((r) => (
          <article key={r.title} className="solid-card overflow-hidden">
            <div className="h-[68px] overflow-hidden bg-cream-2">
              <FoodThumb src={r.img} label={r.title} />
            </div>
            <div className="p-1.5">
              <p className="truncate font-serif text-[11px] leading-tight">
                {r.title}
              </p>
              <p className="mt-0.5 flex items-center gap-1 text-[9px] text-muted">
                <IconClock size={10} /> {r.min} min
                <span
                  className={`rounded-full px-1.5 py-0.5 ${
                    r.diff === "Easy"
                      ? "bg-easy-bg text-easy"
                      : "bg-mid-bg text-mid"
                  }`}
                >
                  {r.diff}
                </span>
              </p>
              <p className="mt-0.5 text-[10px] font-medium text-terra">
                {r.kcal} kcal
              </p>
            </div>
          </article>
        ))}
      </div>
    </Shell>
  );
}

function KitchenScreen() {
  const { t } = useLanguage();
  return (
    <Shell active="kitchen" set="main">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.14em] text-terra">
            {t.screens.kitchen.eyebrow.toUpperCase()}
          </p>
          <h3 className="font-serif text-[24px] leading-none text-ink">
            {t.screens.kitchen.title}
          </h3>
        </div>
        <span className="rounded-full bg-terra px-3 py-1 text-[11px] font-medium text-white">
          + New
        </span>
      </div>
      <Empty
        icon={<IconChef size={22} />}
        title="Start your recipe book."
        body={t.screens.kitchen.description}
      />
      <div className="mt-4 rounded-full bg-terra py-2 text-center text-[11px] font-medium text-white">
        + Create your first recipe
      </div>
    </Shell>
  );
}

function AiScreen() {
  const { t } = useLanguage();
  const chips = [
    "eggs",
    "tomato",
    "cheese",
    "pasta",
    "rice",
    "chicken",
    "onion",
    "garlic",
  ];
  return (
    <Shell active="ai" set="main">
      <p className="text-[10px] font-semibold tracking-[0.14em] text-terra">
        {t.screens.ai.eyebrow.toUpperCase()}
      </p>
      <h3 className="font-serif text-[22px] leading-none text-ink">
        {t.screens.ai.title}
      </h3>
      <p className="mt-1 text-[11px] leading-snug text-muted">
        {t.screens.ai.kicker}
      </p>
      <div className="mt-2 flex gap-1">
        <span className="h-1 flex-1 rounded-full bg-terra" />
        <span className="h-1 flex-1 rounded-full bg-cream-3" />
        <span className="h-1 flex-1 rounded-full bg-cream-3" />
      </div>
      <p className="mt-1 text-[9px] text-muted">
        ← Swipe to describe · video link
      </p>
      <div className="solid-card mt-2 p-2.5">
        <p className="text-[9px] font-semibold tracking-[0.12em] text-muted">
          AVAILABLE INGREDIENTS
        </p>
        <div className="mt-1.5 flex gap-1.5">
          <div className="flex-1 rounded-full border border-line px-3 py-1.5 text-[10px] text-muted truncate">
            Type an ingredient...
          </div>
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-terra text-white shrink-0">
            <IconSend size={13} />
          </span>
        </div>
        <p className="mt-2 text-[9px] font-semibold tracking-[0.12em] text-muted">
          QUICK SUGGESTIONS
        </p>
        <div className="mt-1 flex flex-wrap gap-1">
          {chips.map((c) => (
            <span key={c} className="chip text-[10px] py-1 px-2">
              {c}
            </span>
          ))}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-center gap-1.5 rounded-full bg-terra py-2 text-[11px] font-medium text-white">
        <IconSpark size={13} /> Generate recipe
      </div>
    </Shell>
  );
}

function SavedScreen() {
  const { t } = useLanguage();
  return (
    <Shell active="saved" set="main">
      <p className="text-[10px] font-semibold tracking-[0.14em] text-terra">
        {t.screens.saved.eyebrow.toUpperCase()}
      </p>
      <h3 className="font-serif text-[24px] leading-none text-ink">
        {t.screens.saved.title}
      </h3>
      <div className="mt-2 flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1.5 text-[11px] text-muted">
        <IconSearch size={13} /> Search saved...
      </div>
      <div className="mt-2 flex gap-1.5">
        <span className="rounded-full bg-terra px-3 py-1 text-[10px] font-medium text-white">
          All saved · 0
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-line px-3 py-1 text-[10px] text-muted">
          <IconHeart size={11} /> Favorites · 0
        </span>
      </div>
      <Empty
        icon={<IconBookmark size={22} />}
        title="Nothing saved here yet"
        body={t.screens.saved.description}
      />
    </Shell>
  );
}

function TrackerScreen() {
  const { t } = useLanguage();
  return (
    <Shell active="tracker" set="main">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.14em] text-terra">
            {t.screens.tracker.eyebrow.toUpperCase()}
          </p>
          <h3 className="font-serif text-[24px] leading-none text-ink">
            {t.screens.tracker.title}
          </h3>
        </div>
        <span className="rounded-full bg-terra px-3 py-1 text-[11px] font-medium text-white">
          Log meal
        </span>
      </div>
      <div className="mt-1 space-y-0.5">
        {["Add food", "Water", "Weight"].map((row) => (
          <div
            key={row}
            className="flex items-center justify-between border-b border-line py-1 text-[11px] font-medium"
          >
            {row}
            <IconChevron size={13} className="text-muted" />
          </div>
        ))}
      </div>
      <div className="solid-card mt-2 p-2.5">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-1 text-[11px] font-medium">
            <IconCalc size={13} className="text-terra" /> Your nutrition plan
          </p>
          <span className="rounded-full bg-terra-soft px-2 py-0.5 text-[9px] text-terra">
            Adjust
          </span>
        </div>
        <p className="mt-1 font-serif text-[24px] leading-none">
          2950 <span className="text-[11px] text-muted">kcal per day</span>
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[9px]">
          <span className="rounded-full bg-easy-bg px-1.5 py-0.5 text-easy">
            P 106g
          </span>
          <span className="rounded-full bg-sky-100 px-1.5 py-0.5 text-sky-700">
            C 447g
          </span>
          <span className="rounded-full bg-mid-bg px-1.5 py-0.5 text-mid">
            F 82g
          </span>
        </div>
        <p className="mt-2 text-[10px] text-muted">Remaining today</p>
        <p className="font-serif text-[16px] leading-none text-easy">
          2950 kcal
        </p>
        {[
          ["kcal", "0 / 2950", "0%", "bg-terra"],
          ["protein", "0g / 106g", "0%", "bg-easy"],
          ["carbs", "0g / 447g", "0%", "bg-sky-500"],
          ["fat", "0g / 82g", "0%", "bg-mid"],
        ].map(([l, v, p, bar]) => (
          <div key={l} className="mt-1">
            <div className="flex justify-between text-[8px] text-muted">
              <span>
                {l} · {v}
              </span>
              <span>{p}</span>
            </div>
            <div className="progress-line mt-0.5 h-1">
              <span className={bar} style={{ width: "3%" }} />
            </div>
          </div>
        ))}
      </div>
    </Shell>
  );
}

function ShoppingScreen() {
  const { t } = useLanguage();
  return (
    <Shell active="shopping" set="life">
      <p className="text-[10px] font-semibold tracking-[0.14em] text-terra">
        {t.screens.shopping.eyebrow.toUpperCase()}
      </p>
      <h3 className="font-serif text-[24px] leading-none text-ink">
        {t.screens.shopping.title}
      </h3>
      <p className="mt-1 text-[11px] text-muted">0 open items · 0 done</p>
      <div className="mt-2 flex gap-1.5">
        <div className="flex flex-1 items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] text-muted truncate">
          <IconPlus size={12} /> Add an item
        </div>
        <span className="rounded-xl bg-terra px-3 py-1 text-[11px] font-medium text-white">
          Add
        </span>
      </div>
      <Empty
        icon={<IconCart size={22} />}
        title="Your list is empty"
        body={t.screens.shopping.description}
      />
    </Shell>
  );
}

function CommunityScreen() {
  const { t } = useLanguage();
  return (
    <Shell active="community" set="life">
      <p className="text-[10px] font-semibold tracking-[0.14em] text-terra">
        {t.screens.community.eyebrow.toUpperCase()}
      </p>
      <h3 className="font-serif text-[22px] leading-none text-ink">
        {t.screens.community.title}
      </h3>
      <p className="mt-1 text-[10px] leading-snug text-muted truncate">
        {t.screens.community.kicker}
      </p>
      <div className="mt-2 flex gap-1.5">
        <div className="flex flex-1 items-center gap-1 rounded-full border border-line bg-surface px-2 py-1 text-[10px] text-muted truncate">
          <IconSearch size={12} className="shrink-0" /> Search recipes...
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-terra px-2.5 py-1 text-[10px] font-medium text-white shrink-0">
          <IconSliders size={11} /> Filters
        </span>
      </div>
      <span className="mt-2 inline-block rounded-full bg-terra px-2.5 py-0.5 text-[9px] font-medium text-white">
        New
      </span>
      <Empty
        icon={<IconPeople size={22} />}
        title="The community is just getting started"
        body={t.screens.community.description}
      />
    </Shell>
  );
}

function HouseholdScreen() {
  const { t } = useLanguage();
  return (
    <div className="app-scroll select-none">
      <StatusBar />
      <div className="flex items-center justify-between px-3 py-2 border-b border-line">
        <p className="text-[10px] font-semibold tracking-[0.16em] text-terra">
          {t.screens.household.eyebrow.toUpperCase()}
        </p>
        <span className="inline-flex items-center gap-1 rounded-full bg-terra-soft px-2 py-0.5 text-[9px] font-medium text-terra">
          <IconQr size={11} /> QR code
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden px-3 pt-2">
        <p className="text-[9px] font-semibold tracking-[0.12em] text-muted">
          MEMBERS
        </p>
        <div className="solid-card mt-1 flex flex-wrap gap-1 p-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-terra-soft px-2 py-0.5 text-[9px]">
            <IconShare size={10} /> Share
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-terra-soft px-2 py-0.5 text-[9px]">
            <IconBell size={10} /> Remind
          </span>
        </div>
        <p className="mt-2 text-[9px] font-semibold tracking-[0.12em] text-muted">
          COOKING NOW
        </p>
        <div className="solid-card mt-1 px-2.5 py-1.5 text-[10px] text-muted">
          Nobody is cooking right now
        </div>
        <p className="mt-2 text-[9px] font-semibold tracking-[0.12em] text-muted">
          SHOPPING
        </p>
        <div className="solid-card mt-1 flex items-center justify-between px-2.5 py-1.5 text-[10px]">
          <span className="flex items-center gap-1 font-medium">
            <IconCart size={12} className="text-terra" /> 0 items
          </span>
          <span className="rounded-full bg-terra-soft px-2 py-0.5 text-[9px]">
            Share
          </span>
        </div>
        <p className="mt-2 text-[9px] font-semibold tracking-[0.12em] text-muted">
          WEEK PLAN
        </p>
        <div className="solid-card mt-1 p-2">
          {["Mon", "Tue", "Wed"].map((d) => (
            <div
              key={d}
              className="mt-1 flex items-center justify-between text-[11px]"
            >
              <span>
                <span className="font-semibold text-terra">{d}</span>
                <span className="text-muted"> —</span>
              </span>
              <span className="grid h-4 w-4 place-items-center rounded-full bg-terra-soft text-terra">
                <IconPlus size={10} />
              </span>
            </div>
          ))}
        </div>
      </div>
      <BottomNav active="household" set="life" />
    </div>
  );
}

const SCREEN_MAP: Record<ScreenId, () => ReactNode> = {
  home: HomeScreen,
  library: LibraryScreen,
  kitchen: KitchenScreen,
  ai: AiScreen,
  saved: SavedScreen,
  tracker: TrackerScreen,
  shopping: ShoppingScreen,
  community: CommunityScreen,
  household: HouseholdScreen,
};

const SCREENSHOT_EXTS = ["jpg", "png"] as const;

export function AppScreen({ id }: { id: ScreenId }) {
  const [screenshot, setScreenshot] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const probe = async () => {
      for (const ext of SCREENSHOT_EXTS) {
        const url = `/screenshots/${id}/${id}.${ext}`;
        try {
          const res = await fetch(url, { method: "HEAD" });
          if (res.ok) {
            if (!cancelled) setScreenshot(url);
            return;
          }
        } catch {
        }
      }
    };

    void probe();
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (screenshot) {
    return (
      <div className="h-full w-full bg-cream">
        <img src={screenshot} alt={id} className="h-full w-full object-cover" />
      </div>
    );
  }

  const View = SCREEN_MAP[id] ?? HomeScreen;
  return (
    <div className="relative h-full w-full overflow-hidden">
      <View />
    </div>
  );
}
