import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Alert } from '../lib/alert';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CakeSlice, CalendarDays, Check, ChefHat, ChevronDown, Clock3, Dumbbell, Filter, Flag, Flame, Globe2, Leaf, Moon, Search, Shuffle, Sprout, Sun, Sunrise, WheatOff, X } from 'lucide-react-native';
import { useQuery } from '../lib/convex-auth';
import { api, runOp } from '../lib/api';
import { colors, fonts, mutedOn, readableText, rgbaHelper } from '../theme';
import { Page } from '../navigation/Shell';
import { navigate } from '../navigation/rootRef';
import { Chip, EmptyState, GlassCard, SearchField } from '../components/ui';
import { CountUp, clampNum, easeOutSoft } from '../components/motion';
import { ExpandableHero, HeroChip, RevealItem } from '../components/ExpandableHero';
import { tabScrollHandler, useScrollTopOnTabPress } from '../navigation/tab-scroll';
import { TutorialTarget } from '../components/TutorialTarget';
import { tutorialAction, useTutorialTarget } from '../lib/tutorial';
import { RecipeImage } from '../components/RecipeImage';
import { LibraryRecipe, asRecipeFromDoc, formatCuisine, formatDiet, difficultyLabel, translateSearchTerm, totalMinutes } from '../lib/recipe';
import { useTranslatedTexts } from '../lib/recipe-translation-cache';

const ONBOARDING_LIBRARY_CUISINES: Record<string, string> = {
  cItalian: 'Italian', cAsian: 'Asian', cMexican: 'Mexican',
  cIndian: 'Indian', cMiddleEast: 'Middle Eastern', cFrench: 'French',
};
import { sortFilterValuesAZ } from '../lib/countries';
import { difficultyColor } from '../theme';
import { BookLoader } from '../components/BookLoader';
import { ErrorState } from '../components/ErrorState';
import { OfflineTv } from '../components/OfflineTv';
import { useConnectivity, retryConnectivity } from '../lib/offline';
import { useCachedList } from '../lib/offline';
import { useTranslation, translate } from '../lib/i18n';
import { tr2 } from '../lib/hardcoded-l10n';
import { useAdminQuickReport } from '../lib/app-prefs';
import { useLocalPrefs } from '../lib/local-prefs';
import { difficultyForSkill, skillLevel } from '../lib/skill';
import { seasonalTerms, pantryTerms } from '../lib/seasonal';

type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'dessert';
const MEAL_SLOTS: MealSlot[] = ['breakfast', 'lunch', 'dinner', 'dessert'];
const mealTypeForSlot = (slot: MealSlot): string =>
  slot === 'breakfast' ? 'breakfast' : slot === 'dessert' ? 'dessert' : 'main';
const slotForMealType = (value: string): MealSlot | null =>
  value === 'breakfast' ? 'breakfast' : value === 'dessert' ? 'dessert' : value === 'main' ? 'dinner' : null;

type TileOrigin = { x: number; y: number; width: number; height: number; thumb?: number };

const PAGE_SIZE = 50;
const SEARCH_DEBOUNCE_MS = 300;
const META_CACHE_KEY = 'spoonful:library-meta';

const SORTS: { value: 'title' | 'quick' | 'calories' | 'newest'; label: string; labelKey?: string }[] = [
  { value: 'title', label: 'A–Z' },
  { value: 'quick', label: 'Quickest', labelKey: 'library.sortQuick' },
  { value: 'calories', label: 'Lightest', labelKey: 'library.sortLight' },
  { value: 'newest', label: 'Newest', labelKey: 'library.sortNew' },
];

function timeBucket(minutes: number): number {
  if (minutes < 15) return 0;
  if (minutes <= 30) return 1;
  if (minutes <= 60) return 2;
  return 3;
}

// Tags stored on catalog recipes use underscores (see catalog_meta.diets).
const DIET_TAGS: Record<string, string> = { vegetarian: 'vegetarian', vegan: 'vegan', pescatarian: 'pescatarian', halal: 'halal', kosher: 'kosher', glutenFree: 'gluten_free', lactoseFree: 'dairy_free' };
const ALLERGY_TAGS: Record<string, string> = { nuts: 'nut_free', milk: 'dairy_free', gluten: 'gluten_free' };
const normDiet = (d: unknown): string => String(d ?? '').trim().toLowerCase().replace(/-/g, '_');
const normDiets = (list: unknown): string[] =>
  Array.isArray(list) ? Array.from(new Set(list.map(normDiet).filter(Boolean))) : [];

const MEAL_LABEL_KEYS: Record<string, string> = {
  breakfast: 'library.breakfast', main: 'library.mainCourse', lunch: 'library.mainCourse',
  snack: 'library.snack', dessert: 'library.dessert', drink: 'library.drink',
};

export function LibraryScreen() {
  const { t, tn, lang } = useTranslation();
  const { width: windowWidth } = useWindowDimensions();
  
  const tileWidth = Math.floor((windowWidth - 36 - 12) / 2);
  const [searchSeed, setSearchSeed] = useState('');
  const [search, setSearch] = useState('');
  const [cuisine, setCuisine] = useState('all');
  const [mealType, setMealType] = useState('all');
  const [mealSlot, setMealSlot] = useState<MealSlot | null>(null);
  const [timeRange, setTimeRange] = useState('all');
  const [calories, setCalories] = useState('all');
  const [difficulty, setDifficulty] = useState('all');
  const [diets, setDiets] = useState<string[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [metaWanted, setMetaWanted] = useState(false);
  const [metaCached, setMetaCached] = useState<any>(null);
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(META_CACHE_KEY)
      .then((raw) => {
        if (!alive || !raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') setMetaCached(parsed);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  const [cuisineOpen, setCuisineOpen] = useState(false);
  const [cuisineQuery, setCuisineQuery] = useState('');
  const [cuisineLoading, setCuisineLoading] = useState(false);
  useEffect(() => {
    if (filtersOpen || cuisineOpen) setMetaWanted(true);
  }, [filtersOpen, cuisineOpen]);
  

  const applyTarget = useTutorialTarget('tut-library-apply', { onPress: () => setFiltersOpen(false) });
  const [sort, setSort] = useState<'title' | 'quick' | 'calories' | 'newest' | 'match'>('title');
  const insets = useSafeAreaInsets();
  const mealShift = useRef(new Animated.Value(0)).current;
  const mealFade = useRef(new Animated.Value(1)).current;
  const mealDrag = useRef(new Animated.Value(0)).current;
  const mealSwipedAt = useRef(0);
  const swipeMealRef = useRef<(dir: number) => void>(() => {});
  // Swipe only belongs to the four exclusive meal chips. The gesture captures
  // horizontal drags on that row, follows the finger a little, and releases
  // into the next/previous meal with a short spring. Other filters are taps.
  // The head's own drag (HeroDrag) fails on a horizontal move (failOffsetX),
  // so a swipe that starts between the chips still belongs to this row.
  const mealPan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_e, g) =>
        Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.35,
      onMoveShouldSetPanResponder: (_e, g) =>
        Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.35,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => mealDrag.setValue(clampNum(g.dx * 0.34, -26, 26)),
      onPanResponderRelease: (_e, g) => {
        Animated.spring(mealDrag, { toValue: 0, damping: 19, stiffness: 280, mass: 0.7, useNativeDriver: true }).start();
        if (g.dx < -38 || g.vx < -0.45) {
          mealSwipedAt.current = Date.now();
          swipeMealRef.current(1);
        } else if (g.dx > 38 || g.vx > 0.45) {
          mealSwipedAt.current = Date.now();
          swipeMealRef.current(-1);
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(mealDrag, { toValue: 0, damping: 19, stiffness: 280, mass: 0.7, useNativeDriver: true }).start();
      },
    }),
  ).current;
  const [seasonal, setSeasonal] = useState(false);
  const [pantryOpen, setPantryOpen] = useState(false);
  const [pantryInput, setPantryInput] = useState('');
  const [pantry, setPantry] = useState<string[]>([]);
  const [groupByTime, setGroupByTime] = useState(false);
  const [presets, setPresets] = useState<any[]>([]);
  const [presetsLoaded, setPresetsLoaded] = useState(false);

  const profile = useQuery(api.users.currentUser) as any;
  const localPrefs = useLocalPrefs();
  
  const isAdmin = useQuery(api.admin.isAdmin) === true;
  const [quickReportPref] = useAdminQuickReport();
  const quickReport = isAdmin && quickReportPref;
  const [reportNote, setReportNote] = useState<string | null>(null);
  const dietInit = useRef(false);

  
  const terms = useMemo(() => (seasonal ? seasonalTerms() : pantry), [seasonal, pantry]);

  

  const mineLive = useQuery(api.recipes.list) as any[] | undefined;
  const savedLive = useQuery(api.savedRecipes.list) as any[] | undefined;
  const { data: mineCache } = useCachedList<any>('mine', mineLive);
  const { data: savedCache } = useCachedList<any>('saved', savedLive);
  const localHits = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q.length < 2) return { mine: [] as any[], saved: [] as any[] };
    const match = (r: any) =>
      `${r.title ?? ''} ${r.description ?? ''} ${(r.ingredients ?? []).join(' ')} ${(r.steps ?? []).join(' ')}`.toLowerCase().includes(q);
    return { mine: (mineCache ?? []).filter(match).slice(0, 6), saved: (savedCache ?? []).filter(match).slice(0, 6) };
  }, [search, mineCache, savedCache]);

  const localHitTitles = useTranslatedTexts(
    [...localHits.mine, ...localHits.saved].map((r: any) => String(r.title ?? '')),
    lang,
  );

  const translatedSearch = useMemo(() => translateSearchTerm(search), [search]);

  const FILTERS_KEY = 'spoonful:library-filters';
  const LIB_PAGE_CACHE = 'spoonful:library-page:';
  const PRESETS_KEY = 'spoonful:library-presets';
  const filtersLoaded = useRef(false);
  const filtersRaw = useRef<string | null>(null);
  const [filtersReady, setFiltersReady] = useState(false);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(FILTERS_KEY)
      .then((raw) => {
        if (!alive || !raw) return;
        filtersRaw.current = raw;
        const s = JSON.parse(raw);
        if (!s || typeof s !== 'object') return;
        if (typeof s.search === 'string') {
          setSearchSeed(s.search);
          setSearch(s.search.trim());
        }
        if (typeof s.cuisine === 'string') setCuisine(s.cuisine);
        if (typeof s.mealType === 'string') setMealType(s.mealType);
        if (typeof s.mealSlot === 'string' && (MEAL_SLOTS as string[]).includes(s.mealSlot)) {
          setMealSlot(s.mealSlot as MealSlot);
        } else if (typeof s.mealType === 'string' && s.mealType !== 'all') {
          setMealSlot(slotForMealType(s.mealType));
        }
        if (typeof s.timeRange === 'string') setTimeRange(s.timeRange);
        if (typeof s.calories === 'string') setCalories(s.calories);
        if (typeof s.difficulty === 'string') setDifficulty(s.difficulty);
        if (Array.isArray(s.diets)) setDiets(normDiets(s.diets));
        if (['title', 'quick', 'calories', 'newest'].includes(s.sort)) setSort(s.sort);
      })
      .catch(() => {})
      .finally(() => { if (alive) { filtersLoaded.current = true; setFiltersReady(true); } });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!filtersLoaded.current) return;
    const payload = JSON.stringify({ search, cuisine, mealType, mealSlot, timeRange, calories, difficulty, diets, sort });
    AsyncStorage.setItem(FILTERS_KEY, payload).catch(() => {});
  }, [search, cuisine, mealType, mealSlot, timeRange, calories, difficulty, diets, sort]);

  useEffect(() => {
    if (dietInit.current || !profile) return;
    if (!filtersReady) return;
    dietInit.current = true;
    const saved = (() => { try { return JSON.parse(filtersRaw.current ?? 'null'); } catch { return null; } })();
    const diet = profile.diet || localPrefs.diet || '';
    const allergies = (profile.allergies?.length ? profile.allergies : localPrefs.allergies) ?? [];
    const fromProfile = [DIET_TAGS[diet] ?? '', ...allergies.map((a: string) => ALLERGY_TAGS[a] ?? '')].filter(Boolean);
    if ((!saved || !Array.isArray(saved.diets) || !saved.diets.length) && fromProfile.length) {
      setDiets(Array.from(new Set(fromProfile)));
    }
    if (!saved || !saved.difficulty) {
      const level = skillLevel(profile.cookingExperience || localPrefs.experience, localPrefs.startedAt);
      setDifficulty(difficultyForSkill(level));
    }
    if (!saved || !saved.timeRange) {
      const minutes = Number(localPrefs.cookTime ?? 0);
      if (minutes > 0) setTimeRange(minutes <= 15 ? 'under15' : minutes <= 30 ? '15-30' : 'over30');
    }
    if (!saved || !saved.cuisine) {
      const mapped = (localPrefs.cuisines ?? []).map((key: string) => ONBOARDING_LIBRARY_CUISINES[key]).filter(Boolean);
      if (mapped.length) setCuisine(mapped[0]);
    }
  }, [profile, localPrefs, filtersReady]);

  useEffect(() => {
    AsyncStorage.getItem(PRESETS_KEY)
      .then((raw) => {
        const list = raw ? JSON.parse(raw) : [];
        if (Array.isArray(list)) setPresets(list);
      })
      .catch(() => {})
      .finally(() => setPresetsLoaded(true));
  }, []);

  const persistPresets = (list: any[]) => {
    setPresets(list);
    AsyncStorage.setItem(PRESETS_KEY, JSON.stringify(list)).catch(() => {});
  };

  const currentFilterSet = () => ({ cuisine, mealType, timeRange, calories, difficulty, diets, sort: sort === 'match' ? 'title' : sort });

  const savePreset = () => {
    const set = currentFilterSet();
    const label = [cuisine !== 'all' ? cuisine : '', mealType !== 'all' ? mealType : '', timeRange !== 'all' ? timeRange : '', calories !== 'all' ? calories : '', difficulty !== 'all' ? difficulty : '', ...diets].filter(Boolean).join(' · ');
    persistPresets([{ id: Date.now(), label: label || t('feat.savePreset'), ...set }, ...presets].slice(0, 8));
  };

  const applyPreset = (p: any) => {
    setCuisine(p.cuisine ?? 'all');
    setMealType(p.mealType ?? 'all');
    setMealSlot(slotForMealType(p.mealType ?? 'all'));
    setTimeRange(p.timeRange ?? 'all');
    setCalories(p.calories ?? 'all');
    setDifficulty(p.difficulty ?? 'all');
    setDiets(normDiets(p.diets));
    setSort(p.sort ?? 'title');
  };

  const [items, setItems] = useState<LibraryRecipe[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const offsetRef = useRef(0);
  const signatureRef = useRef('');
  const itemsLenRef = useRef(0);
  const loadingRef = useRef(false);
  const listRef = useRef<any>(null);
  useScrollTopOnTabPress(listRef, 'flat');

  // The catalog meta (filter choices) is only needed when the filter sheet
  // opens. Asking for it at every library start cost an extra slow RPC.
  const metaLive = useQuery(metaWanted ? api.recipes.libraryMeta : null);
  useEffect(() => {
    if (!metaLive || typeof metaLive !== 'object') return;
    setMetaCached(metaLive);
    AsyncStorage.setItem(META_CACHE_KEY, JSON.stringify(metaLive)).catch(() => {});
  }, [metaLive]);
  const meta = metaLive ?? metaCached;
  // The cuisine sheet can open before the filter sheet. Load the meta then
  // too and show a spinner until the list is there (max 8 s on errors).
  useEffect(() => {
    if (!cuisineOpen || meta) { setCuisineLoading(false); return; }
    setCuisineLoading(true);
    const tmr = setTimeout(() => setCuisineLoading(false), 8000);
    return () => clearTimeout(tmr);
  }, [cuisineOpen, meta]);
  

  const queryArgs = useMemo(
    () => ({
      search: translatedSearch,
      cuisine,
      diets,
      mealType,
      timeRange,
      calories,
      difficulty,
      sort: terms.length && sort === 'title' ? 'match' : sort,
      terms,
      minMatch: seasonal ? 1 : Math.max(1, Math.min(terms.length, 2)),
      limit: PAGE_SIZE,
      offset: 0,
    }),
    [translatedSearch, cuisine, diets, mealType, timeRange, calories, difficulty, sort, terms, seasonal],
  );
  const queryKey = useMemo(() => JSON.stringify(queryArgs), [queryArgs]);

  const pageData = useQuery(api.recipes.libraryPage, { ...queryArgs, token: queryKey });

  const tracksItems = useCallback((updater: (prev: LibraryRecipe[]) => LibraryRecipe[]) => {
    setItems((prev) => {
      const next = updater(prev);
      itemsLenRef.current = next.length;
      return next;
    });
  }, []);

  

  // Keep the current cards on screen while the next filter result loads, so
  // every tap swaps cleanly instead of flashing an empty loader. The head and
  // search bar never fade: only the list content is replaced.
  useEffect(() => {
    signatureRef.current = '';
    itemsLenRef.current = 0;
    offsetRef.current = 0;
    loadingRef.current = false;
    setHasMore(false);
    setLoadingMore(false);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [queryKey]);

  

  const [loadPct, setLoadPct] = useState(0);
  useEffect(() => {
    if (loadedOnce) {
      setLoadPct(1);
      return;
    }
    setLoadPct(0.04);
    const started = Date.now();
    const id = setInterval(() => {
      const elapsed = (Date.now() - started) / 1000;
      const eased = 1 - Math.exp(-elapsed / 2.2);
      setLoadPct(Math.min(0.93, Math.max(0.04, eased)));
    }, 140);
    return () => clearInterval(id);
  }, [loadedOnce, queryKey]);

  useEffect(() => {
    if (!pageData) return;
    if (pageData.token !== queryKey) return;

    if (queryKey === signatureRef.current && itemsLenRef.current > 0) {
      setTotal(Number(pageData.total) || 0);
      setHasMore(!!pageData.hasMore);
      return;
    }

    const first = (pageData.items ?? []) as LibraryRecipe[];
    signatureRef.current = queryKey;
    offsetRef.current = first.length;
    itemsLenRef.current = first.length;
    setItems(first);
    setTotal(Number(pageData.total) || 0);
    setHasMore(!!pageData.hasMore);
    setLoadedOnce(true);
    if (first.length) {
      AsyncStorage.setItem(
        LIB_PAGE_CACHE + queryKey,
        JSON.stringify({ items: first.slice(0, 40), total: pageData.total, hasMore: pageData.hasMore, at: Date.now() }),
      ).catch(() => {});
    }
  }, [pageData, queryKey]);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(LIB_PAGE_CACHE + queryKey)
      .then((raw) => {
        if (!alive || !raw || itemsLenRef.current > 0) return;
        const cached = JSON.parse(raw);
        if (!Array.isArray(cached?.items) || !cached.items.length) return;
        signatureRef.current = queryKey;
        offsetRef.current = cached.items.length;
        itemsLenRef.current = cached.items.length;
        setItems(cached.items);
        setTotal(Number(cached.total) || cached.items.length);
        setHasMore(!!cached.hasMore);
        setLoadedOnce(true);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [queryKey]);

  
  const loadMore = useCallback(async () => {
    if (loadingRef.current || !hasMore) return;
    loadingRef.current = true;
    setLoadingMore(true);
    const key = queryKey;
    try {
      const res = await runOp(api.recipes.libraryPage, 'query', null, {
        ...queryArgs,
        offset: offsetRef.current,
        token: key,
      });
      if (res?.token !== key) return;
      const more = (res?.items ?? []) as LibraryRecipe[];
      offsetRef.current += more.length;
      tracksItems((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...more.filter((m) => !seen.has(m.id))];
      });
      setTotal(Number(res?.total) || 0);
      setHasMore(!!res?.hasMore);
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      loadingRef.current = false;
      setLoadingMore(false);
    }
  }, [hasMore, queryArgs, queryKey, tracksItems]);

  
  const surpriseMe = useCallback(async () => {
    try {
      const item = (await runOp(api.recipes.random, 'query', null, {})) as LibraryRecipe | null;
      if (!item?.id) return;
      navigate('RecipeDetail', { recipeId: item.id, title: item.title, source: 'library', recipe: item });
    } catch {
      setLoadError(true);
    }
  }, []);

  const dietTags: string[] = meta?.diets ?? [];

  const clearAll = () => {
    setCuisine('all'); setMealType('all'); setMealSlot(null); setTimeRange('all');
    setCalories('all'); setDifficulty('all'); setDiets([]);
    setSort('title');
  };
  const toggleDiet = (d: string) =>
    setDiets((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));

  const orderedItems = useMemo(() => items, [items]);

  const titleTexts = useTranslatedTexts(
    orderedItems.map((recipe) => String(recipe.title ?? '')),
    lang,
  );

  // Recipe cards only show the title, which useTranslatedTexts translates on
  // demand. The full recipe text is translated when the detail page opens.


  const cuisineOptions = useMemo(
    
    () => sortFilterValuesAZ((meta?.cuisines as string[] | undefined) ?? []).map((c: string) => ({ value: c, label: formatCuisine(c) })),
    [meta],
  );
  

  const cuisineMatches = useMemo(() => {
    const q = cuisineQuery.trim().toLowerCase();
    const list = cuisineOptions;
    return q ? list.filter((c: any) => c.label.toLowerCase().includes(q)) : list;
  }, [cuisineOptions, cuisineQuery]);

  const mealTypeOptions = useMemo(() => {
    const live = ((meta?.mealTypes as string[] | undefined) ?? []).filter(Boolean);
    const values = live.length ? live : ['breakfast', 'main', 'snack', 'dessert'];
    const extra: Record<string, [string, string]> = {
      side: ['Beilage', 'Side'],
      soup: ['Suppe', 'Soup'],
      appetizer: ['Vorspeise', 'Appetizer'],
      starter: ['Vorspeise', 'Starter'],
      salad: ['Salat', 'Salad'],
      bread: ['Brot', 'Bread'],
      sauce: ['Sauce', 'Sauce'],
      sandwich: ['Sandwich', 'Sandwich'],
      brunch: ['Brunch', 'Brunch'],
      condiment: ['Beilage', 'Condiment'],
    };
    return [
      { value: 'all', label: t('library.allTypes') },
      ...values.map((v) => ({
        value: v,
        label: MEAL_LABEL_KEYS[v]
          ? t(MEAL_LABEL_KEYS[v])
          : extra[v]
            ? tr2(extra[v][0], extra[v][1], lang)
            : formatCuisine(v),
      })),
    ];
  }, [meta, t, lang]);
  const timeOptions = [
    { value: 'all', label: t('library.anyTime') },
    { value: 'under15', label: t('library.under15') },
    { value: '15-30', label: `15–30 ${t('common.min')}` },
    { value: 'over30', label: `30+ ${t('common.min')}` },
  ];
  const calorieOptions = [
    { value: 'all', label: t('common.all') },
    { value: '0-400', label: `0–400 ${t('common.kcal')}` },
    { value: '400-700', label: `400–700 ${t('common.kcal')}` },
    { value: 'over700', label: `700+ ${t('common.kcal')}` },
  ];
  const difficultyOptions = [
    { value: 'all', label: t('common.all') },
    { value: 'easy', label: t('recipe.easy') },
    { value: 'medium', label: t('recipe.medium') },
    { value: 'hard', label: t('recipe.hard') },
  ];

  const sortLabel = (value: typeof sort): string => {
    if (value === 'match') return t('feat.matchPercent');
    const found = SORTS.find((s) => s.value === value);
    if (!found) return value;
    return found.labelKey ? t(found.labelKey) : found.label;
  };

  

  const effectiveMealSlot: MealSlot | null = mealSlot ?? slotForMealType(mealType);
  const activeChips: { key: string; label: string; remove: () => void }[] = [];
  if (cuisine !== 'all') activeChips.push({ key: 'cuisine', label: formatCuisine(cuisine), remove: () => setCuisine('all') });
  if (mealType !== 'all' || mealSlot) {
    const slotLabel =
      effectiveMealSlot === 'breakfast' ? t('library.breakfast')
        : effectiveMealSlot === 'lunch' ? tr2('Mittag', 'Lunch', lang)
          : effectiveMealSlot === 'dinner' ? tr2('Abendessen', 'Dinner', lang)
            : effectiveMealSlot === 'dessert' ? t('library.dessert')
              : mealTypeOptions.find((o) => o.value === mealType)?.label ?? formatCuisine(mealType);
    activeChips.push({ key: 'meal', label: slotLabel, remove: () => { setMealType('all'); setMealSlot(null); } });
  }
  if (timeRange !== 'all') activeChips.push({ key: 'time', label: timeOptions.find((o) => o.value === timeRange)?.label ?? timeRange, remove: () => setTimeRange('all') });
  if (calories !== 'all') activeChips.push({ key: 'kcal', label: calorieOptions.find((o) => o.value === calories)?.label ?? calories, remove: () => setCalories('all') });
  if (difficulty !== 'all') activeChips.push({ key: 'diff', label: difficultyOptions.find((o) => o.value === difficulty)?.label ?? difficultyLabel(difficulty), remove: () => setDifficulty('all') });
  diets.forEach((d) => activeChips.push({ key: `diet-${d}`, label: formatDiet(d), remove: () => toggleDiet(d) }));
  if (seasonal) activeChips.push({ key: 'seasonal', label: t('feat.inSeason'), remove: () => setSeasonal(false) });
  if (pantry.length) activeChips.push({ key: 'pantry', label: `${t('feat.whatCanICook')} · ${pantry.length}`, remove: () => setPantry([]) });
  if (sort !== 'title') activeChips.push({ key: 'sort', label: `${t('common.sort')}: ${sortLabel(sort)}`, remove: () => setSort('title') });

  const conn = useConnectivity();
  

  const openRecipe = useCallback((recipe: LibraryRecipe, origin?: TileOrigin) => {
    navigate('RecipeDetail', { recipeId: recipe.id, title: recipe.title, source: 'library', recipe, origin });
  }, []);

  

  const quickReportImage = useCallback(
    async (recipe: LibraryRecipe) => {
      try {
        await runOp(api.recipes.reportImage, 'mutation', null, {
          recipeKey: recipe.id,
          recipeTitle: recipe.title,
          imageUrl: recipe.imageUrl,
          reason: 'Wrong photo',
        });
        setReportNote(t('s.qrReported', { title: recipe.title }));
      } catch {
        setReportNote(t('s.qrReportFailed'));
      }
    },
    [t],
  );

  const keyExtractor = useCallback((r: LibraryRecipe) => r.id, []);
  const renderItem = useCallback(
    ({ item, index }: { item: LibraryRecipe; index: number }) => (
      <View>
        {groupByTime && (index === 0 || timeBucket(totalMinutes(orderedItems[index - 1])) !== timeBucket(totalMinutes(item))) ? (
          <Text style={{ fontSize: 12.5, fontWeight: '800', color: colors.textSecondary, marginTop: 10, marginBottom: 4 }}>
            {
              [`< 15 ${t('common.min')}`, `15-30 ${t('common.min')}`, `30-60 ${t('common.min')}`, `> 60 ${t('common.min')}`][
                timeBucket(totalMinutes(item))
              ]
            }
          </Text>
        ) : null}
        {index === 0 ? (
          <TutorialTarget id="tut-library-card" style={{ flex: 1 }}>
            <RecipeTile
              recipe={item}
              title={titleTexts[item.title] ?? item.title}
              quickReport={quickReport}
              onReport={quickReportImage}
              onOpen={(r, origin) => {
                tutorialAction('tut-library-card');
                openRecipe(r, origin);
              }}
              width={tileWidth}
              single={groupByTime}
            />
          </TutorialTarget>
        ) : (
          <RecipeTile
            recipe={item}
            title={titleTexts[item.title] ?? item.title}
            quickReport={quickReport}
            onReport={quickReportImage}
            onOpen={openRecipe}
            width={tileWidth}
            single={groupByTime}
          />
        )}
      </View>
    ),
    [groupByTime, orderedItems, t, titleTexts, quickReport, quickReportImage, openRecipe, tileWidth],
  );

  if (conn === 'offline') {
    return (
      <OfflineTv
        title={t('s.xOfflineLibraryTitle')}
        message={t('s.xOfflineLibraryBody')}
        onRetry={() => { void retryConnectivity(); }}
      />
    );
  }

  const countText = (n: number) => `${loadedOnce || total > 0 ? n : 0} ${tn('library.recipes', n)}`;
  const heroFg = readableText(colors.darkButton);
  const applyMealSlot = (slot: MealSlot) => {
    setMealSlot(slot);
    setMealType(mealTypeForSlot(slot));
  };
  const toggleMealSlot = (slot: MealSlot) => {
    if (effectiveMealSlot === slot && mealType !== 'all') {
      setMealSlot(null);
      setMealType('all');
      return;
    }
    applyMealSlot(slot);
  };
  const runMealSwap = (dir: number) => {
    mealShift.setValue(dir * 18);
    mealFade.setValue(0.35);
    Animated.parallel([
      Animated.spring(mealShift, { toValue: 0, damping: 20, stiffness: 250, mass: 0.75, useNativeDriver: true }),
      Animated.timing(mealFade, { toValue: 1, duration: 210, easing: easeOutSoft, useNativeDriver: true }),
    ]).start();
  };
  const swipeMeal = (dir: number) => {
    const idx = effectiveMealSlot ? MEAL_SLOTS.indexOf(effectiveMealSlot) : -1;
    let nextIdx: number;
    if (idx === -1) nextIdx = dir > 0 ? 0 : MEAL_SLOTS.length - 1;
    else {
      nextIdx = idx + dir;
      // At the edge a further swipe keeps the filter; it never turns it off.
      if (nextIdx < 0 || nextIdx >= MEAL_SLOTS.length) return;
    }
    applyMealSlot(MEAL_SLOTS[nextIdx]);
    runMealSwap(dir);
  };
  swipeMealRef.current = swipeMeal;
  const mealChips = [
    { slot: 'breakfast' as MealSlot, label: t('library.breakfast'), Icon: Sunrise },
    { slot: 'lunch' as MealSlot, label: tr2('Mittag', 'Lunch', lang), Icon: Sun },
    { slot: 'dinner' as MealSlot, label: tr2('Abendessen', 'Dinner', lang), Icon: Moon },
    { slot: 'dessert' as MealSlot, label: t('library.dessert'), Icon: CakeSlice },
  ];
  // Filter layers in the head (one layer per pull, no filter appears twice):
  // pull 1 calories row, pull 2 most-used filters, pull 3 more filters.
  const calorieChips = [
    { value: '0-400', label: tr2('Unter 400', 'Under 400', lang) },
    { value: '400-700', label: '400–700' },
    { value: 'over700', label: tr2('Über 700', 'Over 700', lang) },
    { value: 'all', label: t('common.all') },
  ];
  const popularFilters = [
    { key: 'high_protein', label: tr2('Proteinreich', 'High protein', lang), Icon: Dumbbell, active: diets.includes('high_protein'), toggle: () => toggleDiet('high_protein') },
    { key: 'low_carb', label: 'Low Carb', Icon: Flame, active: diets.includes('low_carb'), toggle: () => toggleDiet('low_carb') },
    { key: 'vegetarian', label: tr2('Vegetarisch', 'Vegetarian', lang), Icon: Leaf, active: diets.includes('vegetarian'), toggle: () => toggleDiet('vegetarian') },
    { key: 'vegan', label: 'Vegan', Icon: Sprout, active: diets.includes('vegan'), toggle: () => toggleDiet('vegan') },
  ];
  const moreFilters = [
    { key: 'quick', label: tr2('Schnell', 'Quick', lang), Icon: Clock3, active: timeRange === 'under15', toggle: () => setTimeRange(timeRange === 'under15' ? 'all' : 'under15') },
    { key: 'easy', label: tr2('Einfach', 'Easy', lang), Icon: ChefHat, active: difficulty === 'easy', toggle: () => setDifficulty(difficulty === 'easy' ? 'all' : 'easy') },
    { key: 'gluten_free', label: tr2('Glutenfrei', 'Gluten-free', lang), Icon: WheatOff, active: diets.includes('gluten_free'), toggle: () => toggleDiet('gluten_free') },
    { key: 'seasonal', label: t('feat.inSeason'), Icon: CalendarDays, active: seasonal, toggle: () => { setSeasonal((v) => !v); setPantry([]); } },
  ];
  const renderChipGrid = (anim: Animated.AnimatedInterpolation<number>, list: typeof popularFilters) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {list.map((f, ci) => (
        <RevealItem key={f.key} anim={anim} index={ci} style={{ flexGrow: 1, flexBasis: '47%' }}>
          <HeroChip
            label={f.label}
            active={f.active}
            onPress={f.toggle}
            style={{ width: '100%' }}
            renderIcon={(color) => <f.Icon size={13} color={color} strokeWidth={2.4} />}
          />
        </RevealItem>
      ))}
    </View>
  );
  const filterGroups = [
    {
      key: 'calories',
      render: (anim: Animated.AnimatedInterpolation<number>) => (
        <View style={{ flexDirection: 'row', gap: 5 }}>
          {calorieChips.map((c, ci) => (
            <RevealItem key={c.value} anim={anim} index={ci} style={{ flex: 1 }}>
              <HeroChip
                label={c.label}
                active={c.value === 'all' ? calories === 'all' : calories === c.value}
                onPress={() => setCalories(c.value === 'all' || calories === c.value ? 'all' : c.value)}
                style={{ width: '100%', paddingHorizontal: 4, gap: 4 }}
                renderIcon={(color) => <Flame size={12} color={color} strokeWidth={2.4} />}
              />
            </RevealItem>
          ))}
        </View>
      ),
    },
    { key: 'popular', render: (anim: Animated.AnimatedInterpolation<number>) => renderChipGrid(anim, popularFilters) },
    { key: 'more', render: (anim: Animated.AnimatedInterpolation<number>) => renderChipGrid(anim, moreFilters) },
  ];
  const cuisineLabel = cuisine === 'all' ? tr2('Küche', 'Cuisine', lang) : formatCuisine(cuisine);
  const cuisineButton = (
    <Pressable
      onPress={() => { setCuisineQuery(''); setCuisineOpen(true); tutorialAction('tut-library-chip'); }}
      accessibilityRole="button"
      accessibilityLabel={tr2('Küche wählen', 'Choose cuisine', lang)}
      style={({ pressed }) => [{
        flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999,
        paddingHorizontal: 10, paddingVertical: 8,
        backgroundColor: cuisine !== 'all' ? heroFg : rgbaHelper(heroFg, 0.14),
        opacity: pressed ? 0.8 : 1,
      }]}
    >
      <Globe2 size={14} color={cuisine !== 'all' ? colors.darkButton : heroFg} strokeWidth={2.4} />
      <Text numberOfLines={1} style={{ maxWidth: 92, fontSize: 11.5, fontWeight: '800', color: cuisine !== 'all' ? colors.darkButton : heroFg }}>{cuisineLabel}</Text>
      <ChevronDown size={13} color={cuisine !== 'all' ? colors.darkButton : heroFg} strokeWidth={2.6} />
    </Pressable>
  );

  const listHeader = (
    <>
      <ExpandableHero
        eyebrow={t('library.explore')}
        title={t('library.title')}
        right={cuisineButton}
        style={{ marginBottom: 14 }}
        subtitleNode={
          <CountUp
            value={loadedOnce || total > 0 ? Number(total) || 0 : 0}
            format={countText}
            style={{ fontSize: 13.5, lineHeight: 20, color: mutedOn(colors.darkButton, heroFg, 0.78), fontVariant: ['tabular-nums'] }}
          />
        }
        groups={filterGroups}
        hintLabel={tr2('Weiter ziehen', 'Pull down for more', lang)}
        onOpenAll={() => setFiltersOpen(true)}
        openAllLabel={tr2('Alle Filter', 'All filters', lang)}
      >
        <Animated.View
          {...mealPan.panHandlers}
          style={{ transform: [{ translateX: Animated.add(mealDrag, mealShift) }], opacity: mealFade }}
        >
          <View style={{ flexDirection: 'row', gap: 5 }}>
            {mealChips.map((chip) => (
              <HeroChip
                key={chip.slot}
                label={chip.label}
                active={effectiveMealSlot === chip.slot && (mealSlot !== null || mealType !== 'all')}
                onPress={() => {
                  if (Date.now() - mealSwipedAt.current < 260) return;
                  toggleMealSlot(chip.slot);
                }}
                style={{ flex: 1, paddingHorizontal: 4, gap: 4 }}
                renderIcon={(color) => <chip.Icon size={13} color={color} strokeWidth={2.4} />}
              />
            ))}
          </View>
        </Animated.View>
      </ExpandableHero>

      {reportNote ? (
        <View style={{ marginTop: 10, borderRadius: 12, backgroundColor: colors.accentSoft, paddingHorizontal: 12, paddingVertical: 9 }}>
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.accentInk }}>{reportNote}</Text>
        </View>
      ) : null}
      {quickReport ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
          <Flag size={13} color={colors.rose} />
          <Text style={{ fontSize: 12, fontWeight: '700', color: colors.rose }}>{t('s.qrModeBadge')}</Text>
        </View>
      ) : null}

      <View style={{ marginTop: 6 }}>
        <TutorialTarget id="tut-library-search">
          <LibrarySearchField
            initialValue={searchSeed}
            placeholder={t('library.searchIngredients')}
            onSearch={setSearch}
          />
        </TutorialTarget>
      </View>

      {activeChips.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }} style={{ marginTop: 10 }}>
          {activeChips.map((c) => (
            <Pressable
              key={c.key}
              onPress={c.remove}
              accessibilityLabel={c.label}
              style={({ pressed }) => [
                {
                  flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999,
                  borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card,
                  paddingLeft: 12, paddingRight: 8, paddingVertical: 7, opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.textPrimary }}>{c.label}</Text>
              <X size={13} color={colors.textSecondary} />
            </Pressable>
          ))}
          <Pressable
            onPress={clearAll}
            style={({ pressed }) => [
              { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 7, backgroundColor: colors.roseBg, opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.rose }}>{t('library.clearFilters')}</Text>
          </Pressable>
        </ScrollView>
      ) : null}

      {localHits.mine.length || localHits.saved.length ? (
        <View style={{ marginTop: 10 }}>
          {[
            { label: t('feat.fromMine'), items: localHits.mine, source: 'mine' },
            { label: t('feat.fromSaved'), items: localHits.saved, source: 'saved' },
          ]
            .filter((g) => g.items.length)
            .map((g) => (
              <View key={g.label} style={{ marginBottom: 8 }}>
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: colors.textSecondary, marginBottom: 4 }}>
                  {g.label} ({g.items.length})
                </Text>
                {g.items.map((r: any) => (
                  <Pressable
                    key={String(r._id)}
                    onPress={() =>
                      navigate('RecipeDetail', {
                        recipeId: r.recipeKey ?? r._id,
                        title: r.title,
                        source: g.source,
                        recipe: asRecipeFromDoc(r),
                      })
                    }
                    style={({ pressed }) => [
                      {
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: colors.cardBorder,
                        backgroundColor: colors.card,
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        marginBottom: 6,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    <Search size={14} color={colors.accentInk} />
                    <Text numberOfLines={1} style={{ flex: 1, fontSize: 13.5, color: colors.textPrimary, fontWeight: '600' }}>
                      {localHitTitles[r.title] ?? r.title}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ))}
        </View>
      ) : null}
    </>
  );

  const listFooter = loadError ? (
    <ErrorState compact onRetry={() => { setLoadError(false); void loadMore(); }} />
  ) : hasMore ? (
    <Pressable
      onPress={() => void loadMore()}
      disabled={loadingMore}
      style={({ pressed }) => [
        { marginTop: 16, borderRadius: 999, paddingVertical: 13, alignItems: 'center', backgroundColor: pressed ? colors.darkButtonPressed : colors.darkButton, flexDirection: 'row', justifyContent: 'center', gap: 8 },
        (pressed || loadingMore) && { opacity: 0.9 },
      ]}
    >
      {loadingMore ? <ActivityIndicator size="small" color={colors.darkButtonText} /> : null}
      <Text style={{ color: colors.darkButtonText, fontWeight: '700', fontSize: 15 }}>
        {loadingMore ? t('common.loading') : `${t('library.loadMore')} (${Math.max(0, Math.min(PAGE_SIZE, total - items.length))})`}
      </Text>
    </Pressable>
  ) : (
    <View style={{ height: 4 }} />
  );

  return (
    <Page>
      <FlatList
        ref={listRef}
        style={{ flex: 1 }}
        key={groupByTime ? 'grouped' : 'grid'}
        data={orderedItems}
        numColumns={groupByTime ? 1 : 2}
        keyExtractor={keyExtractor}
        columnWrapperStyle={groupByTime ? undefined : { gap: 12, alignItems: 'flex-start' }}
        contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 0, paddingBottom: 96 + insets.bottom, gap: 12 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScroll={tabScrollHandler}
        scrollEventThrottle={16}
        initialNumToRender={8}
        maxToRenderPerBatch={10}
        windowSize={9}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={
          !loadedOnce ? (
            <BookLoader label={t('s.loadCooking')} progress={loadPct} />
          ) : (
            <EmptyState
              icon={<Filter size={24} color={colors.accentInk} strokeWidth={2} />}
              title={t('library.noMatch')}
              body={activeChips.length ? t('library.clearFilters') : undefined}
              action={
                activeChips.length ? (
                  <Pressable
                    onPress={clearAll}
                    style={({ pressed }) => [
                      { marginTop: 12, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 10, backgroundColor: colors.darkButton, opacity: pressed ? 0.85 : 1 },
                    ]}
                  >
                    <Text style={{ color: colors.darkButtonText, fontWeight: '700' }}>{t('library.clearFilters')}</Text>
                  </Pressable>
                ) : undefined
              }
            />
          )
        }
        ListFooterComponent={listFooter}
        renderItem={renderItem}
      />

      {filtersOpen ? (
      <Modal visible transparent animationType="fade" onRequestClose={() => setFiltersOpen(false)} statusBarTranslucent>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: colors.overlayStrong }}>
          <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 24 }}>
            <Pressable style={{ flex: 1 }} onPress={() => setFiltersOpen(false)} />
            <View style={{ backgroundColor: colors.bg, borderRadius: 24, maxHeight: '86%' }}>
              <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 24 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: fonts.display, fontSize: 21, fontWeight: '700', color: colors.textPrimary }}>{t('library.filters')}</Text>
                    <Text style={{ fontSize: 12.5, color: colors.textSecondary, marginTop: 2 }}>
                      {loadedOnce ? `${total} ${tn('library.recipes', total)}` : t('common.loading')}
                    </Text>
                  </View>
                  <Pressable onPress={() => setFiltersOpen(false)} hitSlop={8}>
                    <X size={20} color={colors.textSecondary} />
                  </Pressable>
                </View>

                <FilterSection title={t('library.filters')}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    {SORTS.map((s) => (
                      <Chip key={s.value} label={s.labelKey ? t(s.labelKey) : s.label} active={sort === s.value} onPress={() => setSort(s.value)} />
                    ))}
                    {terms.length ? (
                      <Chip label={t('feat.matchPercent')} active={sort === 'match'} onPress={() => setSort('match')} />
                    ) : null}
                    <Pressable
                      onPress={() => void surpriseMe()}
                      style={({ pressed }) => [
                        {
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                          borderRadius: 999,
                          borderWidth: 1,
                          borderColor: colors.cardBorder,
                          backgroundColor: pressed ? colors.surfaceMuted : colors.card,
                          paddingHorizontal: 13,
                          paddingVertical: 7,
                        },
                      ]}
                    >
                      <Shuffle size={14} color={colors.accentInk} />
                      <Text style={{ fontSize: 13, fontWeight: '600', color: colors.accentInk }}>{t('s.xSurpriseMe')}</Text>
                    </Pressable>
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                    <Chip
                      label={t('feat.inSeason')}
                      active={seasonal}
                      onPress={() => {
                        setSeasonal((v) => !v);
                        setPantry([]);
                      }}
                    />
                    <Chip
                      label={t('feat.whatCanICook')}
                      active={pantryOpen}
                      onPress={() => {
                        setPantryOpen((v) => !v);
                        setSeasonal(false);
                        if (pantryOpen) setPantry([]);
                      }}
                    />
                    <Chip label={t('feat.groupByTime')} active={groupByTime} onPress={() => setGroupByTime((v) => !v)} />
                  </View>

                  {pantryOpen ? (
                    <>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
                        <TextInput
                          value={pantryInput}
                          onChangeText={setPantryInput}
                          placeholder={t('feat.pantryPlaceholder')}
                          placeholderTextColor={colors.textSecondary}
                          style={{
                            flex: 1,
                            borderRadius: 14,
                            borderWidth: 1,
                            borderColor: colors.cardBorder,
                            backgroundColor: colors.card,
                            paddingHorizontal: 13,
                            paddingVertical: 11,
                            color: colors.textPrimary,
                          }}
                        />
                        <Pressable
                          onPress={() => setPantry(pantryTerms(pantryInput))}
                          style={({ pressed }) => [
                            { borderRadius: 14, backgroundColor: colors.darkButton, paddingHorizontal: 14, paddingVertical: 12, opacity: pressed ? 0.85 : 1 },
                          ]}
                        >
                          <Text style={{ color: colors.darkButtonText, fontWeight: '700', fontSize: 13 }}>{t('feat.findRecipes')}</Text>
                        </Pressable>
                      </View>
                      <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 6 }}>{t('feat.whatCanICookHint')}</Text>
                    </>
                  ) : null}

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                    <Chip label={t('feat.savePreset')} active={false} onPress={savePreset} />
                    {presetsLoaded && presets.map((p) => (
                      <Chip
                        key={String(p.id)}
                        label={p.label}
                        active={false}
                        onPress={() => applyPreset(p)}
                        onLongPress={() =>
                          Alert.alert(t('feat.deletePreset'), p.label, [
                            { text: t('common.cancel'), style: 'cancel' },
                            {
                              text: t('common.delete'),
                              style: 'destructive',
                              onPress: () => persistPresets(presets.filter((x) => x.id !== p.id)),
                            },
                          ])
                        }
                      />
                    ))}
                  </View>
                </FilterSection>

                <FilterSection title={t('library.cuisine')}>
                  <Pressable
                    onPress={() => { setCuisineQuery(''); setCuisineOpen(true); tutorialAction('tut-library-chip'); }}
                    style={({ pressed }) => [{
                      flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start',
                      borderRadius: 999, borderWidth: 1, borderColor: cuisine === 'all' ? colors.cardBorder : colors.accent,
                      backgroundColor: cuisine === 'all' ? colors.card : colors.accentSoft,
                      paddingHorizontal: 14, paddingVertical: 10, opacity: pressed ? 0.85 : 1,
                    }]}
                  >
                    <Text style={{ fontSize: 13.5, fontWeight: '700', color: cuisine === 'all' ? colors.textPrimary : colors.accentInk }}>
                      {cuisine === 'all' ? t('library.allCuisines') : formatCuisine(cuisine)}
                    </Text>
                    <X size={13} color={cuisine === 'all' ? colors.textSecondary : colors.accentInk} />
                  </Pressable>
                </FilterSection>

                <FilterSection title={t('library.type')}>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
                    {mealTypeOptions.map((m) => {
                      const isActive = m.value !== 'all' && mealType === m.value;
                      return (
                        <Chip
                          key={m.value}
                          label={m.label}
                          active={m.value === 'all' ? mealType === 'all' && !mealSlot : isActive}
                          onPress={() => {
                            if (m.value === 'all' || isActive) {
                              setMealType('all');
                              setMealSlot(null);
                              return;
                            }
                            setMealType(m.value);
                            setMealSlot(slotForMealType(m.value));
                          }}
                        />
                      );
                    })}
                  </ScrollView>
                </FilterSection>

                <FilterSection title={t('s.xTotalTime')}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {timeOptions.map((o) => (
                      <Chip key={o.value} label={o.label} active={timeRange === o.value} onPress={() => setTimeRange(o.value === timeRange ? 'all' : o.value)} />
                    ))}
                  </View>
                </FilterSection>

                <FilterSection title={t('library.calories')}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {calorieOptions.map((o) => (
                      <Chip key={o.value} label={o.label} active={calories === o.value} onPress={() => setCalories(o.value === calories ? 'all' : o.value)} />
                    ))}
                  </View>
                </FilterSection>

                <FilterSection title={t('library.difficulty')}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {difficultyOptions.map((o) => (
                      <Chip key={o.value} label={o.label} active={difficulty === o.value} onPress={() => setDifficulty(o.value === difficulty ? 'all' : o.value)} />
                    ))}
                  </View>
                </FilterSection>

                <FilterSection title={t('library.dietary')}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {dietTags.map((d) => (
                      <Chip key={d} label={formatDiet(d)} active={diets.includes(d)} onPress={() => toggleDiet(d)} />
                    ))}
                  </View>
                </FilterSection>

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                  <Pressable onPress={clearAll} style={{ flex: 1, borderRadius: 14, paddingVertical: 13, alignItems: 'center', borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card }}>
                    <Text style={{ fontWeight: '700', color: colors.rose }}>{t('library.clearFilters')}</Text>
                  </Pressable>
                  <Pressable
                    ref={applyTarget.ref as any}
                    collapsable={false}
                    onPress={applyTarget.onPress}
                    style={{ flex: 2, borderRadius: 14, paddingVertical: 13, alignItems: 'center', backgroundColor: colors.darkButton }}
                  >
                    <Text style={{ fontWeight: '700', color: colors.darkButtonText }}>
                      {total > 0 ? `${t('library.apply')} · ${total}` : t('library.apply')}
                    </Text>
                  </Pressable>
                </View>
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView></Modal>
      ) : null}
      {cuisineOpen ? (
      <Modal visible transparent animationType="fade" onRequestClose={() => setCuisineOpen(false)} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: colors.overlayStrong, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 24 }}>
          <Pressable style={{ flex: 1 }} onPress={() => setCuisineOpen(false)} />
          <View style={{ backgroundColor: colors.bg, borderRadius: 24, maxHeight: '78%' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 16 }}>
              <Text style={{ flex: 1, fontFamily: fonts.display, fontSize: 19, fontWeight: '800', color: colors.textPrimary }}>{t('library.cuisine')}</Text>
              <Pressable onPress={() => setCuisineOpen(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.close')}>
                <X size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 18, marginTop: 12, borderRadius: 12, backgroundColor: colors.surfaceMuted, paddingHorizontal: 12 }}>
              <Search size={15} color={colors.textSecondary} />
              <TextInput
                value={cuisineQuery}
                onChangeText={setCuisineQuery}
                placeholder={t('library.searchIngredients')}
                placeholderTextColor={colors.textSecondary}
                autoCorrect={false}
                style={[{ flex: 1, paddingVertical: 11, fontSize: 14, color: colors.textPrimary }, { backgroundColor: 'transparent' }]}/>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 8, paddingBottom: 24 }}>
              <Pressable
                onPress={() => { setCuisine('all'); setCuisineOpen(false); }}
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.cardBorder }}
              >
                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.textPrimary }}>{t('library.allCuisines')}</Text>
                {cuisine === 'all' ? <Check size={16} color={colors.accentInk} /> : null}
              </Pressable>
              {cuisineMatches.map((c: any) => (
                <Pressable
                  key={c.value}
                  onPress={() => { setCuisine(c.value); setCuisineOpen(false); }}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.cardBorder }}
                >
                  <Text style={{ fontSize: 14, color: colors.textPrimary }}>{c.label}</Text>
                  {cuisine === c.value ? <Check size={16} color={colors.accentInk} /> : null}
                </Pressable>
              ))}
              {!cuisineMatches.length ? (
                cuisineLoading ? (
                  <ActivityIndicator color={colors.accentInk} style={{ paddingVertical: 18 }} />
                ) : (
                  <Text style={{ fontSize: 13, color: colors.textSecondary, paddingVertical: 14 }}>{t('x.noResults')}</Text>
                )
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
      ) : null}

    </Page>
  );
}

/**
 * Search box with a local draft value. Typing only redraws this small field;
 * the library screen (head, chips, list) re-renders once when the debounced
 * search term is ready.
 */
const LibrarySearchField = React.memo(function LibrarySearchField({
  initialValue,
  placeholder,
  onSearch,
}: {
  initialValue: string;
  placeholder: string;
  onSearch: (value: string) => void;
}) {
  const [value, setValue] = useState(initialValue);
  const seedRef = useRef(initialValue);
  // A saved search that arrives from storage refills the field once.
  useEffect(() => {
    if (seedRef.current === initialValue) return;
    seedRef.current = initialValue;
    setValue(initialValue);
  }, [initialValue]);
  useEffect(() => {
    const id = setTimeout(() => onSearch(value.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [value, onSearch]);
  return (
    <SearchField
      value={value}
      onChangeText={(v) => {
        setValue(v);
        tutorialAction('tut-library-search');
      }}
      placeholder={placeholder}
    />
  );
});

function FilterSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 16 }}>
      <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 }}>
        {title}
      </Text>
      {children}
    </View>
  );
}

const RecipeTile = React.memo(function RecipeTile({
  recipe,
  title,
  onOpen,
  width,
  single,
  quickReport,
  onReport,
}: {
  recipe: LibraryRecipe;
  title?: string;
  onOpen: (recipe: LibraryRecipe, origin?: TileOrigin) => void;
  
  width?: number;
  
  single?: boolean;
  
  quickReport?: boolean;
  onReport?: (recipe: LibraryRecipe) => void;
}) {
  const diff = difficultyColor(recipe.difficulty);
  const cardWidth = single ? undefined : width;
  const imgRef = useRef<any>(null);
  // Image grows in first, then title, meta and calories follow in quick steps
  // while the photo is still settling (never everything at once).
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    enter.setValue(0);
    Animated.timing(enter, { toValue: 1, duration: 380, easing: easeOutSoft, useNativeDriver: true }).start();
  }, [enter, recipe.id]);
  const imageOpacity = enter.interpolate({ inputRange: [0, 0.42, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' });
  const imageScale = enter.interpolate({ inputRange: [0, 0.58, 1], outputRange: [1.055, 1, 1], extrapolate: 'clamp' });
  const titleOpacity = enter.interpolate({ inputRange: [0.16, 0.5, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' });
  const titleY = enter.interpolate({ inputRange: [0.16, 0.5, 1], outputRange: [5, 0, 0], extrapolate: 'clamp' });
  const metaOpacity = enter.interpolate({ inputRange: [0.3, 0.66, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' });
  const metaY = enter.interpolate({ inputRange: [0.3, 0.66, 1], outputRange: [5, 0, 0], extrapolate: 'clamp' });
  const kcalOpacity = enter.interpolate({ inputRange: [0.44, 0.82, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' });
  const kcalY = enter.interpolate({ inputRange: [0.44, 0.82, 1], outputRange: [4, 0, 0], extrapolate: 'clamp' });
  const open = () => {
    if (quickReport) { onReport?.(recipe); return; }
    const node = imgRef.current;
    if (node?.measureInWindow) {
      node.measureInWindow((x: number, y: number, w: number, h: number) => {
        onOpen(recipe, w > 0 && h > 0 ? { x, y, width: w, height: h, thumb: single ? 420 : 190 } : undefined);
      });
    } else {
      onOpen(recipe);
    }
  };
  return (
    <Pressable
      onPress={open}
      accessibilityLabel={quickReport ? translate('s.qrA11y') : undefined}
      style={({ pressed }) => [{ width: cardWidth ?? '100%' }, pressed && { opacity: 0.85 }]}
    >
      <GlassCard pad={0} radius={20} style={{ overflow: 'hidden', height: single ? undefined : 196 }}>
        <Animated.View
          ref={imgRef as any}
          collapsable={false}
          style={{ height: single ? 150 : 106, width: '100%', opacity: imageOpacity, transform: [{ scale: imageScale }] }}
        >
          <RecipeImage uri={recipe.imageUrl} thumbWidth={single ? 420 : 190} style={{ height: '100%', width: '100%' }} />
        </Animated.View>
        <View style={{ flex: 1, padding: 11, justifyContent: 'space-between' }}>
          <Animated.Text numberOfLines={2} style={{ fontSize: 14.5, fontWeight: '700', color: colors.textPrimary, lineHeight: 19, opacity: titleOpacity, transform: [{ translateY: titleY }] }}>
            {title ?? recipe.title}
          </Animated.Text>
          <View>
            <Animated.View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, opacity: metaOpacity, transform: [{ translateY: metaY }] }}>
              <Clock3 size={12} color={colors.textSecondary} strokeWidth={2} />
              <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                {(Number(recipe.prepTime) || 0) + (Number(recipe.cookTime) || 0)} min
              </Text>
              <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: diff.bg }}>
                <Text style={{ fontSize: 10, fontWeight: '700', color: diff.fg }}>{difficultyLabel(recipe.difficulty)}</Text>
              </View>
            </Animated.View>
            <Animated.Text numberOfLines={1} style={{ fontSize: 11, color: colors.accentInk, fontWeight: '600', marginTop: 5, opacity: kcalOpacity, transform: [{ translateY: kcalY }] }}>
              {recipe.calories != null ? `${recipe.calories} kcal` : ' '}
            </Animated.Text>
          </View>
        </View>
      </GlassCard>
    </Pressable>
  );
});

