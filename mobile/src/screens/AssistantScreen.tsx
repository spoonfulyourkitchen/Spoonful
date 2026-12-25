import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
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

import { Check, ChefHat, ChevronRight, Clock3, Dumbbell, Leaf, Link2, Minus, Plus, Send, Sparkles, Sprout, Trash2, Video, WheatOff, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAction, useMutation, useQuery } from '../lib/convex-auth';
import { api } from '../lib/api';
import { colors, mutedOn, readableText, rgbaHelper, subscribeTheme } from '../theme';
import { Page } from '../navigation/Shell';
import { navigate } from '../navigation/rootRef';
import { tabScrollHandler, useScrollTopOnTabPress } from '../navigation/tab-scroll';
import { AppButton, Chip, GlassCard, TextField } from '../components/ui';
import { ExpandableHero, HeroChip, RevealItem } from '../components/ExpandableHero';
import { RecipeImage } from '../components/RecipeImage';
import { CollectionModal } from '../components/CollectionModal';
import { asRecipeFromDoc, formatCuisine } from '../lib/recipe';
import { setAiRunning, setAiDone, setAiError } from '../lib/aiTask';
import { notifyAiReady } from '../lib/notifications';
import { useConnectivity, retryConnectivity, addPendingOp, getConnNow, useCachedList } from '../lib/offline';
import { useTranslation } from '../lib/i18n';
import { tr2 } from '../lib/hardcoded-l10n';
import { OfflineTv } from '../components/OfflineTv';
import { recipeFromVideo } from '../lib/video-recipe';
import { estimateNutritionLocally } from '../lib/ai';
import { takePendingVideoUrl, usePendingVideoUrl } from '../lib/share-target';
import { useTutorialTarget } from '../lib/tutorial';
import { markReviewAction } from '../lib/review';
import { readIntroAnswers } from '../lib/intro-answers';
import { computeTargets, useNutritionProfile } from '../lib/nutrition-profile';
import { saveLocalPrefs, useLocalPrefs } from '../lib/local-prefs';
import { experienceForAi, skillLevel } from '../lib/skill';
import { quickIngredientLabel } from '../lib/quick-ingredients';

const QUICK = ['eggs', 'tomato', 'cheese', 'pasta', 'rice', 'chicken', 'onion', 'garlic', 'spinach', 'potato'];
const ONBOARDING_CUISINES: Record<string, string> = {
  cItalian: 'Italian', cAsian: 'Asian', cMexican: 'Mexican',
  cIndian: 'Indian', cMiddleEast: 'Middle Eastern', cFrench: 'French',
};
const DIETS = ['vegetarian', 'vegan', 'gluten-free', 'dairy-free', 'low-carb', 'high-protein', 'nut-free', 'keto'];
const DIET_TEXT: Record<string, [string, string]> = {
  vegetarian: ['Vegetarisch', 'Vegetarian'],
  vegan: ['Vegan', 'Vegan'],
  'gluten-free': ['Glutenfrei', 'Gluten-free'],
  'dairy-free': ['Laktosefrei', 'Dairy-free'],
  'low-carb': ['Low Carb', 'Low carb'],
  'high-protein': ['Proteinreich', 'High protein'],
  'nut-free': ['Nussfrei', 'Nut-free'],
  keto: ['Keto', 'Keto'],
  pescatarian: ['Pescetarisch', 'Pescatarian'],
  halal: ['Halal', 'Halal'],
  kosher: ['Kosher', 'Kosher'],
  glutenFree: ['Glutenfrei', 'Gluten-free'],
  lactoseFree: ['Laktosefrei', 'Lactose-free'],
};
const ALLERGEN_LABEL: Record<string, [string, string]> = {
  nuts: ['Nüsse', 'nuts'], milk: ['Milch', 'milk'], gluten: ['Gluten', 'gluten'], eggs: ['Eier', 'eggs'],
  soy: ['Soja', 'soy'], fish: ['Fisch', 'fish'], shellfish: ['Meeresfrüchte', 'shellfish'],
};
const EXP_LABEL: Record<string, [string, string]> = {
  beginner: ['Anfänger', 'beginner'], '1-2 years': ['1–2 Jahre Erfahrung', '1–2 years of practice'],
  '3-5 years': ['3–5 Jahre Erfahrung', '3–5 years of practice'], '5+ years': ['5+ Jahre Erfahrung', '5+ years of practice'],
  professional: ['Profi', 'professional'],
};
const CUISINE_TEXT: Record<string, [string, string]> = {
  italian: ['Italienisch', 'Italian'],
  asian: ['Asiatisch', 'Asian'],
  thai: ['Thailändisch', 'Thai'],
  indian: ['Indisch', 'Indian'],
  mexican: ['Mexikanisch', 'Mexican'],
  turkish: ['Türkisch', 'Turkish'],
  mediterranean: ['Mediterran', 'Mediterranean'],
};
const EQUIPMENT_TEXT: Record<string, [string, string]> = {
  anything: ['Alles', 'Anything'],
  'stove and one pan': ['Eine Pfanne', 'One pan'],
  oven: ['Ofen', 'Oven'],
  'air fryer': ['Heißluftfritteuse', 'Air fryer'],
  microwave: ['Mikrowelle', 'Microwave'],
};
const PAGE_MIN = 356;

function newRecipeId(): string {
  return `ai-recipe-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function AssistantScreen() {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<any>(null);
  useScrollTopOnTabPress(scrollRef);
  const generate = useAction(api.ai.generateRecipe);
  const profile = useQuery(api.users.currentUser) as any;
  const localPrefs = useLocalPrefs();
  const collectionsLive = useQuery(api.collections.list) as any[] | undefined;
  const { data: collections } = useCachedList<any>('collections', collectionsLive);
  const myRecipes = useQuery(api.recipes.list) as any[] | undefined;
  const savedRecipes = useQuery(api.savedRecipes.list) as any[] | undefined;
  const saveRecipe = useMutation(api.savedRecipes.save);
  const [ingredients, setIngredients] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [prefs, setPrefs] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);
  const [preview, setPreview] = useState(false);
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const [draftKey, setDraftKey] = useState('');
  const saved = !!draftKey && savedKey === draftKey;
  const [collectionPickerOpen, setCollectionPickerOpen] = useState(false);
  const [history, setHistory] = useState<any[]>([]);
  const [mode, setMode] = useState<'ingredients' | 'describe' | 'video'>('ingredients');
  const [freeText, setFreeText] = useState('');
  const [servings, setServings] = useState(4);
  const [cuisinePick, setCuisinePick] = useState('');
  const [maxMinutes, setMaxMinutes] = useState<number | null>(null);
  const [difficultyPick, setDifficultyPick] = useState('');
  const [spice, setSpice] = useState('');
  const [lighter, setLighter] = useState(false);
  const [kidFriendly, setKidFriendly] = useState(false);
  const [equipment, setEquipment] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [heroDrag, setHeroDrag] = useState(false);
  const [favoriteCuisines, setFavoriteCuisines] = useState<string[]>([]);
  
  const [videoUrl, setVideoUrl] = useState('');
  const [videoFocus, setVideoFocus] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  

  const aiTarget = useTutorialTarget('tut-ai-generate');
  const nutrition = useNutritionProfile();
  const targets = useMemo(() => computeTargets(nutrition), [nutrition]);

  const avoidRecipes = useMemo(() => {
    const seen = new Set<string>();
    const list: { title: string; ingredients?: string[]; cuisine?: string }[] = [];
    const push = (recipe: any) => {
      const title = String(recipe?.title ?? '').trim();
      if (!title || seen.has(title.toLowerCase())) return;
      seen.add(title.toLowerCase());
      list.push({
        title,
        cuisine: recipe?.cuisine ? String(recipe.cuisine) : undefined,
        ingredients: Array.isArray(recipe?.ingredients) ? recipe.ingredients.map(String).slice(0, 6) : undefined,
      });
    };
    history.forEach(push);
    (myRecipes ?? []).forEach(push);
    (savedRecipes ?? []).forEach(push);
    return list.slice(0, 12);
  }, [history, myRecipes, savedRecipes]);

  useEffect(() => {
    void readIntroAnswers().then((stored) => {
      const fallback = Number(profile?.householdSize ?? localPrefs.householdSize ?? 0);
      if (stored?.householdSize) setServings(Math.max(1, Math.min(12, stored.householdSize)));
      else if (fallback > 0) setServings(Math.max(1, Math.min(12, fallback)));
      const minutes = Number(stored?.cookTime);
      if (Number.isFinite(minutes) && minutes > 0) setMaxMinutes(Math.min(120, Math.round(minutes)));
      const cuisines = (stored?.cuisines ?? []).map((key) => ONBOARDING_CUISINES[key]).filter(Boolean);
      if (cuisines.length) setFavoriteCuisines(cuisines);
    }).catch(() => {});
  }, [localPrefs.householdSize, profile?.householdSize]);

  useEffect(() => {
    if (!aiTarget.active || ingredients.length) return;
    setIngredients(['eggs', 'tomato', 'cheese']);
  }, [aiTarget.active, ingredients.length]);

  const runVideo = async (override?: string) => {
    const link = String(override ?? videoUrl).trim();
    if (!link) {
      setError(t('s.videoNeedLink'));
      return;
    }
    setError(null);
    setVideoFailed(false);
    setBusy(true);
    setAiRunning();
    try {
      const found = await recipeFromVideo(link, { languages: [lang, 'en'] });
      if (!found) {
        setVideoFailed(true);
        setAiError();
        return;
      }
      const macros = estimateNutritionLocally(found.ingredients, servings);
      const id = newRecipeId();
      const fromVideo = {
        id,
        title: found.title,
        description: found.source,
        ingredients: found.ingredients,
        steps: found.steps,
        guides: [],
        cuisine: '',
        prepTime: 0,
        cookTime: 0,
        difficulty: 'medium',
        dietaryRestrictions: [],
        tips: [],
        calories: macros?.calories,
        protein: macros?.protein,
        carbs: macros?.carbs,
        fat: macros?.fat,
        fromVideo: true,
      };
      setResult(fromVideo);
      setDraftKey(id);
      setSavedKey(null);
      setPreview(true);
      pushHistory(fromVideo);
      markReviewAction('ai');
      setAiDone(found.title || tr2('Rezept fertig', 'Recipe ready', lang));
      void notifyAiReady(found.title || tr2('Rezept', 'Recipe', lang));
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t('s.errBody'));
      setAiError();
    } finally {
      setBusy(false);
    }
  };

  
  const sharedVideoUrl = usePendingVideoUrl();

  const CUISINES = ['italian', 'asian', 'thai', 'indian', 'mexican', 'turkish', 'mediterranean'];
  const TIMES = [15, 30, 45, 60];
  const EQUIPMENT = [
    { value: '', label: 'anything' },
    { value: 'stove and one pan', label: 'one pan' },
    { value: 'oven', label: 'oven' },
    { value: 'air fryer', label: 'air fryer' },
    { value: 'microwave', label: 'microwave' },
  ];
  const { width: AW } = useWindowDimensions();
  // Three-card pager: the cards follow the finger 1:1 (soft resistance at the
  // ends), neighbours shrink and dim slightly, and release snaps to the card
  // nearest to the projected position (drag distance + fling).
  const pageX = useRef(new Animated.Value(0)).current;
  const pageRef = useRef(0);
  const pagePos = useRef(0);
  const dragStart = useRef(0);
  const dotAnim = useRef([new Animated.Value(1), new Animated.Value(0), new Animated.Value(0)]).current;

  useEffect(() => {
    const id = pageX.addListener(({ value }) => {
      pagePos.current = value;
    });
    return () => pageX.removeListener(id);
  }, [pageX]);

  const settle = (index: number) => {
    const clamped = index < 0 ? 0 : index > 2 ? 2 : index;
    pageRef.current = clamped;
    setMode(clamped === 2 ? 'video' : clamped === 1 ? 'describe' : 'ingredients');
    dotAnim.forEach((v, i) => {
      Animated.spring(v, { toValue: i === clamped ? 1 : 0, damping: 18, stiffness: 260, mass: 0.6, useNativeDriver: false }).start();
    });
    Animated.spring(pageX, {
      toValue: -clamped * AW,
      damping: 23,
      stiffness: 205,
      mass: 0.85,
      overshootClamping: true,
      useNativeDriver: false,
    }).start();
  };
  const settleRef = useRef(settle);
  settleRef.current = settle;

  

  const videoActions = useRef({ settle, runVideo });
  videoActions.current = { settle, runVideo };
  useEffect(() => {
    const url = sharedVideoUrl ?? takePendingVideoUrl();
    if (!url) return;
    setVideoUrl(url);
    videoActions.current.settle(2);
    void videoActions.current.runVideo(url);
  }, [sharedVideoUrl]);

  useEffect(() => {
    pageX.setValue(-pageRef.current * AW);
  }, [AW, pageX]);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        pageX.stopAnimation((v: number) => {
          pagePos.current = v;
          dragStart.current = v;
        });
      },
      onPanResponderMove: (_e, g) => {
        const raw = dragStart.current + g.dx;
        let next = raw;
        if (raw > 0) next = raw * 0.28;
        else if (raw < -2 * AW) next = -2 * AW + (raw + 2 * AW) * 0.28;
        pageX.setValue(next);
      },
      onPanResponderRelease: (_e, g) => {
        const raw = dragStart.current + g.dx;
        const clampedRaw = Math.max(-2 * AW, Math.min(0, raw));
        const pos = -clampedRaw / Math.max(1, AW);
        const flung = Math.abs(g.vx) > 0.35;
        const target = flung
          ? (g.vx < 0 ? Math.ceil(pos - 0.02) : Math.floor(pos + 0.02))
          : Math.round(pos);
        settleRef.current(Math.max(0, Math.min(2, target)));
      },
      onPanResponderTerminate: () => settleRef.current(pageRef.current),
    }),
  ).current;

  const AI_HISTORY_KEY = 'spoonful:ai-history';

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(AI_HISTORY_KEY).then((raw) => {
      if (!alive || !raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return;
        let changed = false;
        const migrated = parsed.map((item: any) => {
          if (item && typeof item === 'object' && typeof item.id === 'string' && item.id) return item;
          changed = true;
          return { ...(item ?? {}), id: newRecipeId() };
        });
        if (changed) void AsyncStorage.setItem(AI_HISTORY_KEY, JSON.stringify(migrated)).catch(() => {});
        setHistory(migrated);
      } catch {  }
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const pushHistory = (item: any) => {
    const id = typeof item?.id === 'string' && item.id ? item.id : newRecipeId();
    const entry = { ...item, id, createdAt: Number(item?.createdAt) || Date.now() };
    setHistory((cur) => {
      const next = [entry, ...cur].slice(0, 24);
      void AsyncStorage.setItem(AI_HISTORY_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  const clearHistory = () => {
    setHistory([]);
    void AsyncStorage.removeItem(AI_HISTORY_KEY).catch(() => {});
  };

  const conn = useConnectivity();
  const { t, lang } = useTranslation();

  // The exact data run() hands to the AI Chef, as a plain summary. The line
  // under the describe box must say what personalisation really means.
  const aiDiet = profile?.diet || localPrefs.diet || '';
  const aiGoal = String(profile?.goal || localPrefs.goal || '');
  const aiAllergies = (((profile?.allergies?.length ? profile.allergies : localPrefs.allergies) ?? []) as string[]).filter(Boolean);
  const aiExperience = String(profile?.cookingExperience || localPrefs.experience || '');
  const hasProfileInfo = !!(aiGoal || aiDiet || aiAllergies.length || aiExperience || favoriteCuisines.length || nutrition.targetWeight || profile?.onboardedAt);
  const aiProfileParts: string[] = [];
  if (aiGoal === 'lose') aiProfileParts.push(tr2('Abnehmen', 'losing weight', lang));
  else if (aiGoal === 'gain') aiProfileParts.push(tr2('Zunehmen', 'gaining weight', lang));
  else if (aiGoal === 'keep' || aiGoal === 'maintain') aiProfileParts.push(tr2('Gewicht halten', 'maintaining weight', lang));
  if (aiDiet) {
    const d = DIET_TEXT[aiDiet];
    aiProfileParts.push(d ? tr2(d[0], d[1].toLowerCase(), lang) : aiDiet);
  }
  if (hasProfileInfo) aiProfileParts.push(`${targets.budget} kcal/${tr2('Tag', 'day', lang)}`);
  if (nutrition.targetWeight) aiProfileParts.push(`${tr2('Ziel', 'goal', lang)} ${nutrition.targetWeight} kg`);
  if (aiAllergies.length) {
    aiProfileParts.push(tr2('ohne', 'no', lang) + ' ' + aiAllergies.map((a) => { const l = ALLERGEN_LABEL[a]; return l ? tr2(l[0], l[1], lang) : a; }).join(', '));
  }
  if (aiExperience && EXP_LABEL[aiExperience]) aiProfileParts.push(tr2(EXP_LABEL[aiExperience][0], EXP_LABEL[aiExperience][1], lang));
  if (favoriteCuisines.length) {
    aiProfileParts.push(favoriteCuisines.slice(0, 2).map((c) => { const row = CUISINE_TEXT[c.toLowerCase()]; return row ? tr2(row[0], row[1].toLowerCase(), lang) : c; }).join(', '));
  }
  if (conn === 'offline') {
    return (
      <OfflineTv
        title={t('nav.ai')}
        message={t('s.xOfflineAiBody')}
        onRetry={() => { void retryConnectivity(); }}
      />
    );
  }

  const addIngredient = (ing: string) => {
    const v = ing.trim().toLowerCase();
    if (!v) return;
    setDraft('');
    setIngredients((cur) => (cur.includes(v) ? cur : [...cur, v]));
  };
  const togglePref = (p: string) => setPrefs((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));
  const removeIng = (ing: string) => setIngredients((cur) => cur.filter((x) => x !== ing));

  const run = async () => {
    if (mode === 'video') {
      await runVideo();
      return;
    }
    const describing = mode === 'describe';
    if (describing && !freeText.trim()) { setError(tr2('Beschreibe, worauf du Lust hast zu kochen.', 'Describe what you feel like cooking.', lang)); return; }
    if (!describing && !ingredients.length) { setError(tr2('Füge zuerst ein paar Zutaten hinzu, die du da hast.', 'Add a few ingredients you have on hand first.', lang)); return; }
    setError(null);
    setBusy(true);
    setResult(null);
    setDraftKey('');
    setSavedKey(null);
    setAiRunning();
    try {
      const r = await generate(
        {
          ...(describing
            ? { prompt: freeText.trim() }
            : { availableIngredients: ingredients.join(', ') }),
          dietaryPreferences: prefs.join(', '),
          experience: experienceForAi(skillLevel(profile?.cookingExperience || localPrefs.experience, localPrefs.startedAt)),
          goal: profile?.goal || localPrefs.goal || '',
          diet: profile?.diet || localPrefs.diet || '',
          allergies: (profile?.allergies?.length ? profile.allergies : localPrefs.allergies) ?? [],
          servings,
          targets,
          weight: nutrition.weight,
          targetWeight: nutrition.targetWeight,
          favoriteCuisines,
          cuisine: cuisinePick,
          maxMinutes: maxMinutes ?? undefined,
          difficulty: difficultyPick,
          spice,
          lighter,
          kidFriendly,
          equipment,
          avoidTitles: avoidRecipes.map((recipe) => recipe.title),
          avoidRecipes,
          explain: true,
        },
      );
      const id = newRecipeId();
      const created = { ...r, id };
      setResult(created);
      setDraftKey(id);
      setPreview(true);
      pushHistory(created);
      markReviewAction('ai');
      setAiDone(r?.title ?? tr2('Rezept fertig', 'Recipe ready', lang));
      void notifyAiReady(r?.title ?? tr2('Rezept', 'Recipe', lang));
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t('s.errBody'));
      setAiError();
    } finally {
      setBusy(false);
    }
  };

  const filterCount =
    prefs.length +
    (cuisinePick ? 1 : 0) +
    (maxMinutes ? 1 : 0) +
    (difficultyPick ? 1 : 0) +
    (spice ? 1 : 0) +
    (equipment ? 1 : 0) +
    (lighter ? 1 : 0) +
    (kidFriendly ? 1 : 0);

  const resetFilters = () => {
    setPrefs([]);
    setCuisinePick('');
    setMaxMinutes(null);
    setDifficultyPick('');
    setSpice('');
    setEquipment('');
    setLighter(false);
    setKidFriendly(false);
  };

  const saveToMine = () => {
    if (!result || saved || !draftKey) return;
    setCollectionPickerOpen(true);
  };

  const saveGeneratedRecipe = async (collectionId: string | null) => {
    if (!result || saved || !draftKey) return;
    setCollectionPickerOpen(false);
    const payload = {
      recipeKey: draftKey,
      title: result.title ?? tr2('KI-Rezept', 'AI recipe', lang),
      description: result.description ?? '',
      ingredients: result.ingredients ?? [],
      steps: result.steps ?? [],
      guides: result.guides ?? [],
      prepTime: result.prepTime ?? 0,
      cookTime: result.cookTime ?? 0,
      cuisine: result.cuisine ?? 'Other',
      dietaryRestrictions: result.dietaryRestrictions ?? [],
      imageUrl: result.imageUrl,
      difficulty: result.difficulty ?? 'medium',
      calories: result.calories,
      protein: result.protein,
      carbs: result.carbs,
      fat: result.fat,
      tips: result.tips ?? [],
      note: result.note,
      collectionIds: collectionId ? [collectionId] : [],
    };
    try {
      if (getConnNow() === 'offline') await addPendingOp('saved.save', payload);
      else await saveRecipe(payload);
      setSavedKey(draftKey);
    } catch (e) {
      setError(e instanceof Error ? e.message : tr2('Rezept konnte nicht gespeichert werden.', 'Could not save the recipe.', lang));
    }
  };

  const openResult = () => {
    if (!result) return;
    const id = draftKey || result.id || newRecipeId();
    const target = {
      recipeId: id, title: result.title ?? tr2('KI-Rezept', 'AI recipe', lang), source: 'assistant',
      recipe: asRecipeFromDoc(result, id),
      guides: result.guides ?? [],
    };
    navigate('RecipeDetail', target);
    setTimeout(() => setPreview(false), 0);
  };
  const heroFg = readableText(colors.darkButton);
  const heroMuted = mutedOn(colors.darkButton, heroFg, 0.72);

  return (
    <Page>
      <ScrollView ref={scrollRef} scrollEnabled={!heroDrag} contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 0, paddingBottom: 96 + insets.bottom }} keyboardShouldPersistTaps="handled" directionalLockEnabled nestedScrollEnabled onScroll={tabScrollHandler} scrollEventThrottle={16}>
        <ExpandableHero
          onDragChange={setHeroDrag}
          eyebrow={tr2('Spoonful · KI-Chef', 'Spoonful · AI Chef', lang)}
          title={t('assistant.title')}
          hintLabel={tr2('Weiter ziehen', 'Pull down for more', lang)}
          onOpenAll={() => setFiltersOpen(true)}
          openAllLabel={tr2('Alle Filter', 'All filters', lang)}
          openAllCount={filterCount}
          groups={[
            {
              key: 'ai-more',
              render: (anim: Animated.AnimatedInterpolation<number>) => (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {[
                    { key: 'high-protein', label: tr2('Proteinreich', 'High protein', lang), Icon: Dumbbell, active: prefs.includes('high-protein'), toggle: () => togglePref('high-protein') },
                    { key: 'gluten-free', label: tr2('Glutenfrei', 'Gluten-free', lang), Icon: WheatOff, active: prefs.includes('gluten-free'), toggle: () => togglePref('gluten-free') },
                    { key: 'lighter', label: t('s.chefLighter'), Icon: Leaf, active: lighter, toggle: () => setLighter((v) => !v) },
                    { key: 'kid', label: t('s.chefKid'), Icon: ChefHat, active: kidFriendly, toggle: () => setKidFriendly((v) => !v) },
                  ].map((f, ci) => (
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
              ),
            },
            {
              key: 'ai-time',
              render: (anim: Animated.AnimatedInterpolation<number>) => (
                <View style={{ flexDirection: 'row', gap: 5 }}>
                  {TIMES.map((m, ci) => (
                    <RevealItem key={m} anim={anim} index={ci} style={{ flex: 1 }}>
                      <HeroChip
                        label={`${m} ${t('common.min')}`}
                        active={maxMinutes === m}
                        onPress={() => setMaxMinutes(maxMinutes === m ? null : m)}
                        style={{ width: '100%', paddingHorizontal: 4, gap: 4 }}
                        renderIcon={(color) => <Clock3 size={12} color={color} strokeWidth={2.4} />}
                      />
                    </RevealItem>
                  ))}
                </View>
              ),
            },
          ]}
        >
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {[
              { key: 'vegetarian', label: tr2('Vegetarisch', 'Vegetarian', lang), Icon: Leaf, active: prefs.includes('vegetarian'), toggle: () => togglePref('vegetarian') },
              { key: 'vegan', label: 'Vegan', Icon: Sprout, active: prefs.includes('vegan'), toggle: () => togglePref('vegan') },
              { key: 'quick', label: tr2('Schnell', 'Quick', lang), Icon: Clock3, active: maxMinutes === 30, toggle: () => setMaxMinutes(maxMinutes === 30 ? null : 30) },
              { key: 'easy', label: tr2('Einfach', 'Easy', lang), Icon: ChefHat, active: difficultyPick === 'easy', toggle: () => setDifficultyPick(difficultyPick === 'easy' ? '' : 'easy') },
            ].map((f) => (
              <View key={f.key} style={{ flexGrow: 1, flexBasis: '47%' }}>
                <HeroChip
                  label={f.label}
                  active={f.active}
                  onPress={f.toggle}
                  style={{ width: '100%' }}
                  renderIcon={(color) => <f.Icon size={13} color={color} strokeWidth={2.4} />}
                />
              </View>
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
            <Text style={{ flex: 1, fontSize: 11, fontWeight: '900', letterSpacing: 0.9, textTransform: 'uppercase', color: heroMuted }}>
              {tr2('Portionen', 'Servings', lang)}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, borderRadius: 999, backgroundColor: rgbaHelper(heroFg, 0.14), paddingHorizontal: 4, paddingVertical: 3 }}>
              <Pressable
                onPress={() => { const next = Math.max(1, servings - 1); setServings(next); void saveLocalPrefs({ householdSize: next }); }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="minus"
                style={({ pressed }) => [{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 }]}
              >
                <Minus size={14} color={heroFg} strokeWidth={2.6} />
              </Pressable>
              <Text style={{ fontSize: 13, fontWeight: '800', color: heroFg, minWidth: 86, textAlign: 'center' }}>
                {servings} {tr2(servings === 1 ? 'Portion' : 'Portionen', servings === 1 ? 'portion' : 'portions', lang)}
              </Text>
              <Pressable
                onPress={() => { const next = Math.min(12, servings + 1); setServings(next); void saveLocalPrefs({ householdSize: next }); }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="plus"
                style={({ pressed }) => [{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 }]}
              >
                <Plus size={14} color={heroFg} strokeWidth={2.6} />
              </Pressable>
            </View>
          </View>
        </ExpandableHero>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2, marginBottom: 10 }}>
          {[0, 1, 2].map((i) => {
            const active = (mode === 'video' ? 2 : mode === 'describe' ? 1 : 0) === i;
            return (
              <Pressable
                key={i}
                onPress={() => settleRef.current(i)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={`${tr2('Karte', 'Card', lang)} ${i + 1}`}
                style={{ flex: 1, paddingVertical: 6 }}
              >
                <Animated.View
                  style={{
                    height: dotAnim[i].interpolate({ inputRange: [0, 1], outputRange: [4, 6] }),
                    borderRadius: 3,
                    backgroundColor: active ? colors.accent : colors.surfaceMuted,
                    opacity: active ? 1 : 0.9,
                  }}
                />
              </Pressable>
            );
          })}
        </View>

        <View style={{ overflow: 'hidden', marginHorizontal: -18 }} {...pan.panHandlers}>
          <Animated.View style={{ width: AW * 3, flexDirection: 'row', transform: [{ translateX: pageX }] }}>
            <Animated.View
              style={{
                width: AW, paddingHorizontal: 18, minHeight: PAGE_MIN,
                opacity: pageX.interpolate({ inputRange: [-AW, 0, AW], outputRange: [0.35, 1, 0.35], extrapolate: 'clamp' }),
                transform: [{ scale: pageX.interpolate({ inputRange: [-AW, 0, AW], outputRange: [0.95, 1, 0.95], extrapolate: 'clamp' }) }],
              }}
            >
              <GlassCard pad={0} radius={24} style={{ minHeight: PAGE_MIN - 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12 }}>
                  <View style={{ width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft }}>
                    <ChefHat size={20} color={colors.accentInk} strokeWidth={2.3} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 16.5, fontWeight: '800', color: colors.textPrimary, letterSpacing: -0.2 }}>{t('s.chefIngredientsAvail')}</Text>
                    <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>{tr2('Zutaten antippen oder eintippen', 'Tap or type ingredients', lang)}</Text>
                  </View>
                  {ingredients.length ? (
                    <View style={{ minWidth: 26, height: 26, borderRadius: 13, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
                      <Text style={{ fontSize: 12, fontWeight: '800', color: colors.accentText }}>{ingredients.length}</Text>
                    </View>
                  ) : null}
                </View>
                <View style={{ height: 1, backgroundColor: colors.cardBorder, marginHorizontal: 16 }} />
                <View style={{ padding: 16, paddingTop: 14 }}>
                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <View style={{ flex: 1 }}>
                      <TextField value={draft} onChangeText={setDraft} placeholder={t('s.chefIngredientPh')} onSubmitEditing={() => addIngredient(draft)} style={{ marginBottom: 0 }} />
                    </View>
                    <Pressable
                      onPress={() => addIngredient(draft)}
                      accessibilityRole="button"
                      style={({ pressed }) => [{ width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, opacity: pressed ? 0.8 : 1, transform: pressed ? [{ scale: 0.95 }] : undefined }]}
                    >
                      <Send size={18} color={colors.accentText} strokeWidth={2.2} />
                    </Pressable>
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                    {ingredients.map((ing) => (
                      <Chip key={ing} label={quickIngredientLabel(lang, ing)} active onPress={() => removeIng(ing)} icon={<Text style={{ color: colors.accentText, fontWeight: '800' }}>×</Text>} />
                    ))}
                    {!ingredients.length ? (
                      <Text style={{ fontSize: 12.5, color: colors.textSecondary }}>{tr2('Noch keine Zutat gewählt.', 'No ingredient chosen yet.', lang)}</Text>
                    ) : null}
                  </View>
                  <Text style={[fieldLabel, { marginTop: 14 }]}>{t('s.chefSuggestions')}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {QUICK.map((q) => (
                      <Chip key={q} label={quickIngredientLabel(lang, q)} active={ingredients.includes(q)} onPress={() => addIngredient(q)} />
                    ))}
                  </View>
                </View>
              </GlassCard>
            </Animated.View>

            <Animated.View
              style={{
                width: AW, paddingHorizontal: 18, minHeight: PAGE_MIN,
                opacity: pageX.interpolate({ inputRange: [-2 * AW, -AW, 0], outputRange: [0.35, 1, 0.35], extrapolate: 'clamp' }),
                transform: [{ scale: pageX.interpolate({ inputRange: [-2 * AW, -AW, 0], outputRange: [0.95, 1, 0.95], extrapolate: 'clamp' }) }],
              }}
            >
              <GlassCard pad={0} radius={24} style={{ minHeight: PAGE_MIN - 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12 }}>
                  <View style={{ width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft }}>
                    <Sparkles size={20} color={colors.accentInk} strokeWidth={2.2} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 16.5, fontWeight: '800', color: colors.textPrimary, letterSpacing: -0.2 }}>{t('s.chefDescribe')}</Text>
                    <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>{tr2('Sag uns, worauf du Lust hast', 'Tell us what you feel like', lang)}</Text>
                  </View>
                </View>
                <View style={{ height: 1, backgroundColor: colors.cardBorder, marginHorizontal: 16 }} />
                <View style={{ padding: 16, paddingTop: 14 }}>
                  <View style={{ borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.surfaceMuted, overflow: 'hidden' }}>
                    <TextInput
                      value={freeText}
                      onChangeText={setFreeText}
                      placeholder={t('s.xPhDescribe')}
                      placeholderTextColor={colors.textSecondary}
                      multiline
                      style={{ minHeight: 170, maxHeight: 220, textAlignVertical: 'top', color: colors.textPrimary, padding: 14, fontSize: 15, lineHeight: 22, backgroundColor: 'transparent' }}
                    />
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 5, flex: 1, paddingRight: 8 }}>
                      <Sparkles size={12} color={colors.accentInk} strokeWidth={2.4} style={{ marginTop: 2 }} />
                      <Text numberOfLines={2} style={{ fontSize: 11.5, lineHeight: 16, color: colors.textSecondary, flex: 1 }}>
                        {hasProfileInfo && aiProfileParts.length ? (
                          <>
                            <Text style={{ fontWeight: '800', color: colors.textPrimary }}>{tr2('KI nutzt dein Profil', 'AI uses your profile', lang)}: </Text>
                            {aiProfileParts.join(' · ')}
                          </>
                        ) : tr2('Noch kein Profil gespeichert – die KI kocht neutral. Ergänze dein Profil für persönliche Rezepte.', 'No profile saved yet – the AI cooks neutrally. Complete your profile for personal recipes.', lang)}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.textSecondary, fontVariant: ['tabular-nums'] }}>{freeText.length}</Text>
                  </View>
                </View>
              </GlassCard>
            </Animated.View>

            <Animated.View
              style={{
                width: AW, paddingHorizontal: 18, minHeight: PAGE_MIN,
                opacity: pageX.interpolate({ inputRange: [-3 * AW, -2 * AW, -AW], outputRange: [0.35, 1, 0.35], extrapolate: 'clamp' }),
                transform: [{ scale: pageX.interpolate({ inputRange: [-3 * AW, -2 * AW, -AW], outputRange: [0.95, 1, 0.95], extrapolate: 'clamp' }) }],
              }}
            >
              <GlassCard pad={0} radius={24} style={{ minHeight: PAGE_MIN - 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12 }}>
                  <View style={{ width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft }}>
                    <Video size={20} color={colors.accentInk} strokeWidth={2.2} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 16.5, fontWeight: '800', color: colors.textPrimary, letterSpacing: -0.2 }}>{t('s.videoTitle')}</Text>
                    <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>{tr2('Link einfügen, wir holen das Rezept', 'Paste a link, we fetch the recipe', lang)}</Text>
                  </View>
                </View>
                <View style={{ height: 1, backgroundColor: colors.cardBorder, marginHorizontal: 16 }} />
                <View style={{ padding: 16, paddingTop: 14 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      height: 54,
                      borderRadius: 16,
                      borderWidth: 1.5,
                      borderColor: videoFocus ? colors.accent : colors.cardBorder,
                      backgroundColor: colors.surfaceMuted,
                      paddingHorizontal: 14,
                    }}
                  >
                    <Link2 size={18} color={videoFocus ? colors.accentInk : colors.textSecondary} strokeWidth={2.2} />
                    <TextInput
                      value={videoUrl}
                      onChangeText={(v) => {
                        setVideoUrl(v);
                        if (videoFailed) setVideoFailed(false);
                      }}
                      onFocus={() => setVideoFocus(true)}
                      onBlur={() => setVideoFocus(false)}
                      placeholder={t('s.videoUrlPh')}
                      placeholderTextColor={colors.textMuted}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="url"
                      returnKeyType="go"
                      onSubmitEditing={() => {
                        if (videoUrl.trim() && !busy) void runVideo();
                      }}
                      style={{
                        flex: 1,
                        height: '100%',
                        paddingVertical: 0,
                        fontSize: 15,
                        color: colors.textPrimary,
                        backgroundColor: 'transparent',
                        outlineStyle: 'none',
                      } as any}
                    />
                    {videoUrl ? (
                      <Pressable
                        onPress={() => {
                          setVideoUrl('');
                          setVideoFailed(false);
                          setError(null);
                        }}
                        hitSlop={10}
                        accessibilityRole="button"
                        accessibilityLabel={tr2('Link löschen', 'Clear link', lang)}
                        style={({ pressed }) => [{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, opacity: pressed ? 0.65 : 1 }]}
                      >
                        <X size={14} color={colors.textSecondary} strokeWidth={2.4} />
                      </Pressable>
                    ) : null}
                  </View>
                  {videoFailed ? (
                    <View style={{ marginTop: 10, borderRadius: 12, backgroundColor: colors.roseBg, paddingHorizontal: 12, paddingVertical: 9 }}>
                      <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.rose }}>{t('s.videoNoRecipe')}</Text>
                    </View>
                  ) : null}
                </View>
              </GlassCard>
            </Animated.View>
          </Animated.View>
        </View>

        <Modal visible={filtersOpen} transparent animationType="slide" onRequestClose={() => setFiltersOpen(false)}>
          <View style={{ flex: 1, backgroundColor: colors.overlayStrong, justifyContent: 'flex-end' }}>
            <Pressable style={{ flex: 1 }} onPress={() => setFiltersOpen(false)} />
            <View style={{ maxHeight: '88%', backgroundColor: colors.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 16 }}>
                <Text style={{ flex: 1, fontSize: 19, fontWeight: '800', color: colors.textPrimary }}>
                  {t('common.filter')}
                </Text>
                <Pressable onPress={() => setFiltersOpen(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.close')}>
                  <X size={20} color={colors.textSecondary} />
                </Pressable>
              </View>

              <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: 16 }}>
                <Text style={[fieldLabel, { marginTop: 10 }]}>{t('s.chefDietary')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {DIETS.map((p) => (
                    <Chip key={p} label={tr2(DIET_TEXT[p]?.[0] ?? p, DIET_TEXT[p]?.[1] ?? p, lang)} active={prefs.includes(p)} onPress={() => togglePref(p)} />
                  ))}
                </View>

                <Text style={[fieldLabel, { marginTop: 14 }]}>{t('s.chefCuisine')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  <Chip label={t('s.chefAny')} active={cuisinePick === ''} tone="neutral" onPress={() => setCuisinePick('')} />
                  {CUISINES.map((c) => (
                    <Chip key={c} label={tr2(CUISINE_TEXT[c]?.[0] ?? c, CUISINE_TEXT[c]?.[1] ?? c, lang)} active={cuisinePick === c} onPress={() => setCuisinePick(cuisinePick === c ? '' : c)} />
                  ))}
                </View>

                <Text style={[fieldLabel, { marginTop: 14 }]}>{t('s.chefReadyIn')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  <Chip label={t('s.chefAny')} active={maxMinutes === null} tone="neutral" onPress={() => setMaxMinutes(null)} />
                  {TIMES.map((m) => (
                    <Chip key={m} label={`${m} ${t('common.min')}`} active={maxMinutes === m} onPress={() => setMaxMinutes(maxMinutes === m ? null : m)} />
                  ))}
                </View>

                <Text style={[fieldLabel, { marginTop: 14 }]}>{t('s.chefDiffHeat')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  <Chip label={t('s.chefAny')} active={difficultyPick === '' && spice === ''} tone="neutral" onPress={() => { setDifficultyPick(''); setSpice(''); }} />
                  {['easy', 'medium', 'hard'].map((d) => (
                    <Chip key={d} label={d === 'easy' ? t('recipe.easy') : d === 'hard' ? t('recipe.hard') : t('recipe.medium')} active={difficultyPick === d} onPress={() => setDifficultyPick(difficultyPick === d ? '' : d)} />
                  ))}
                  <Chip label={t('s.chefMild')} active={spice === 'mild'} onPress={() => setSpice(spice === 'mild' ? '' : 'mild')} />
                  <Chip label={t('s.chefMedium')} active={spice === 'medium'} onPress={() => setSpice(spice === 'medium' ? '' : 'medium')} />
                  <Chip label={tr2('Scharf', 'Hot', lang)} active={spice === 'hot'} onPress={() => setSpice(spice === 'hot' ? '' : 'hot')} />
                </View>

                <Text style={[fieldLabel, { marginTop: 14 }]}>{t('s.chefTools')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {EQUIPMENT.map((e) => {
                    const txt = EQUIPMENT_TEXT[e.value];
                    return (
                      <Chip key={e.label} label={txt ? tr2(txt[0], txt[1], lang) : e.label} active={equipment === e.value} onPress={() => setEquipment(e.value)} />
                    );
                  })}
                </View>

                <Text style={[fieldLabel, { marginTop: 14 }]}>{t('s.chefExtras')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  <Chip label={t('s.chefLighter')} active={lighter} onPress={() => setLighter((v) => !v)} />
                  <Chip label={t('s.chefKid')} active={kidFriendly} onPress={() => setKidFriendly((v) => !v)} />
                </View>
              </ScrollView>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingBottom: 22, paddingTop: 6 }}>
                <Pressable onPress={resetFilters} accessibilityRole="button" style={({ pressed }) => [{ paddingVertical: 13, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: colors.cardBorder, opacity: pressed ? 0.8 : 1 }]}>
                  <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.textSecondary }}>{t('library.clearFilters')}</Text>
                </Pressable>
                <Pressable onPress={() => setFiltersOpen(false)} accessibilityRole="button" style={({ pressed }) => [{ flex: 1, paddingVertical: 13, borderRadius: 999, alignItems: 'center', backgroundColor: colors.darkButton, opacity: pressed ? 0.85 : 1 }]}>
                  <Text style={{ fontSize: 14.5, fontWeight: '800', color: colors.darkButtonText }}>{t('common.done')}</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>

        {error ? <Text style={{ color: colors.rose, fontSize: 13, marginTop: 10 }}>{error}</Text> : null}
        <AppButton label={busy ? t('assistant.generating') : t('assistant.generate')} variant="dark" style={{ marginTop: 14 }} busy={busy} icon={!busy ? <Sparkles size={18} color={colors.darkButtonText} /> : undefined} onPress={() => { aiTarget.onPress(); void run(); }} />

        {history.length ? (
          <View style={{ marginTop: 24 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <View>
                <Text style={[fieldLabel, { marginBottom: 0 }]}>{t('s.chefRecents')}</Text>
                <Text style={{ fontSize: 11.5, color: colors.textSecondary, marginTop: 2 }}>{history.length} {tr2(history.length === 1 ? 'Rezept' : 'Rezepte', history.length === 1 ? 'recipe' : 'recipes', lang)}</Text>
              </View>
              <Pressable onPress={clearHistory} hitSlop={8} accessibilityRole="button" style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card, paddingHorizontal: 11, paddingVertical: 7, opacity: pressed ? 0.7 : 1 }]}>
                <Trash2 size={13} color={colors.textSecondary} />
                <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textSecondary }}>{t('s.chefClearHistory')}</Text>
              </Pressable>
            </View>
            <GlassCard pad={4} radius={22}>
              {history.map((h: any, i: number) => {
                const metaParts = [
                  h.cuisine ? formatCuisine(String(h.cuisine)) : '',
                  h.calories != null ? `${h.calories} kcal` : '',
                  h.prepTime ? `${h.prepTime} ${t('common.min')}` : '',
                ].filter(Boolean);
                return (
                  <View key={h.id ?? i}>
                    {i > 0 ? <View style={{ height: 1, backgroundColor: colors.cardBorder, marginLeft: 64 }} /> : null}
                    <Pressable
                      onPress={() => {
                        const id = typeof h?.id === 'string' && h.id ? h.id : newRecipeId();
                        const item = { ...h, id };
                        setResult(item);
                        setDraftKey(id);
                        setSavedKey((cur) => (cur === id ? cur : null));
                        setPreview(true);
                      }}
                      accessibilityRole="button"
                      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, paddingVertical: 11, opacity: pressed ? 0.72 : 1 }]}
                    >
                      <View style={{ width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft }}>
                        {h.fromVideo ? <Video size={18} color={colors.accentInk} strokeWidth={2.3} /> : <Sparkles size={18} color={colors.accentInk} strokeWidth={2.2} />}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text numberOfLines={1} style={{ fontSize: 14.5, color: colors.textPrimary, fontWeight: '700' }}>{h.title}</Text>
                        <Text numberOfLines={1} style={{ fontSize: 11.5, color: colors.textSecondary, marginTop: 3 }}>
                          {[h.fromVideo ? t('s.videoBadge') : '', ...metaParts].filter(Boolean).join(' · ') || tr2('KI-Rezept', 'AI recipe', lang)}
                        </Text>
                      </View>
                      <ChevronRight size={17} color={colors.textSecondary} />
                    </Pressable>
                  </View>
                );
              })}
            </GlassCard>
          </View>
        ) : null}
      </ScrollView>

      {collectionPickerOpen ? (
        <CollectionModal
          visible
          collections={collections ?? []}
          mode="pick"
          onChoose={(collectionId) => { void saveGeneratedRecipe(collectionId); }}
          onClose={() => setCollectionPickerOpen(false)}
        />
      ) : null}

      <RecipeResultSheet
        visible={!!result && preview}
        result={result}
        saved={saved}
        insets={insets}
        lang={lang}
        onClose={() => setPreview(false)}
        onView={openResult}
        onSave={() => void saveToMine()}
      />
    </Page>
  );
}

/** Redesigned generated-recipe sheet: photo with badge, meta pills, ingredient
 * preview chips and two clear actions, springing up from the bottom. */
function RecipeResultSheet({
  visible,
  result,
  saved,
  insets,
  lang,
  onClose,
  onView,
  onSave,
}: {
  visible: boolean;
  result: any;
  saved: boolean;
  insets: { top: number; bottom: number };
  lang: any;
  onClose: () => void;
  onView: () => void;
  onSave: () => void;
}) {
  const { t } = useTranslation();
  const enter = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      enter.setValue(0);
      Animated.spring(enter, { toValue: 1, damping: 18, stiffness: 210, mass: 0.9, useNativeDriver: true }).start();
    } else if (mounted) {
      Animated.timing(enter, { toValue: 0, duration: 180, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!mounted || !result) return null;
  const meta = [
    result.cuisine ? formatCuisine(String(result.cuisine)) : '',
    result.calories != null ? `${result.calories} ${t('common.kcal')}` : '',
    result.prepTime ? `${result.prepTime} ${t('common.min')}` : '',
  ].filter(Boolean);
  const ings: string[] = Array.isArray(result.ingredients) ? result.ingredients.map(String) : [];

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: 10, paddingBottom: Math.max(insets.bottom, 10) + 2 }}>
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: colors.overlayStrong, opacity: enter }} />
        <Pressable style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.close')} />
        <Animated.View
          style={{
            width: '100%',
            maxWidth: 430,
            alignSelf: 'center',
            borderRadius: 30,
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.cardBorder,
            overflow: 'hidden',
            opacity: enter,
            transform: [
              { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [72, 0] }) },
              { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
            ],
            shadowColor: '#000000',
            shadowOpacity: 0.28,
            shadowRadius: 30,
            shadowOffset: { width: 0, height: 16 },
            elevation: 20,
          }}
        >
          <View>
            <RecipeImage uri={result.imageUrl} thumbWidth={500} style={{ width: '100%', height: 224 }} />
            <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 96, backgroundColor: 'rgba(15,23,42,0.26)' }} />
            <View style={{ position: 'absolute', top: 14, left: 14, flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: 'rgba(15,23,42,0.62)' }}>
              {result.fromVideo ? <Video size={12} color="#ffffff" strokeWidth={2.4} /> : <Sparkles size={12} color="#ffffff" strokeWidth={2.4} />}
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#ffffff', letterSpacing: 0.3 }}>
                {result.fromVideo ? t('s.videoBadge') : tr2('KI-Rezept', 'AI recipe', lang)}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              style={({ pressed }) => [{ position: 'absolute', top: 14, right: 14, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(15,23,42,0.62)', opacity: pressed ? 0.7 : 1 }]}
            >
              <X size={18} color="#ffffff" strokeWidth={2.4} />
            </Pressable>
          </View>

          <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 14 }} showsVerticalScrollIndicator={false}>
            <Text style={{ fontFamily: 'serif', fontSize: 23, lineHeight: 28, fontWeight: '800', color: colors.textPrimary, letterSpacing: -0.3 }}>
              {result.title}
            </Text>
            {meta.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                {meta.map((m: string) => (
                  <View key={m} style={{ borderRadius: 999, backgroundColor: colors.surfaceMuted, paddingHorizontal: 11, paddingVertical: 5 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textSecondary }}>{m}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            {result.description ? (
              <Text numberOfLines={3} style={{ fontSize: 13.5, lineHeight: 19.5, color: colors.textSecondary, marginTop: 10 }}>
                {result.description}
              </Text>
            ) : null}
            {ings.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 13 }}>
                {ings.slice(0, 5).map((ing, i) => (
                  <View key={`${ing}-${i}`} style={{ borderRadius: 999, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.bg, paddingHorizontal: 10, paddingVertical: 5 }}>
                    <Text numberOfLines={1} style={{ maxWidth: 130, fontSize: 11.5, fontWeight: '600', color: colors.textPrimary }}>{ing}</Text>
                  </View>
                ))}
                {ings.length > 5 ? (
                  <View style={{ borderRadius: 999, backgroundColor: colors.accentSoft, paddingHorizontal: 10, paddingVertical: 5 }}>
                    <Text style={{ fontSize: 11.5, fontWeight: '800', color: colors.accentInk }}>+{ings.length - 5}</Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </ScrollView>

          <View style={{ gap: 8, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14, borderTopWidth: 1, borderTopColor: colors.cardBorder, backgroundColor: colors.card }}>
            <Pressable
              onPress={onView}
              accessibilityRole="button"
              style={({ pressed }) => [{ height: 52, borderRadius: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: colors.darkButton, opacity: pressed ? 0.88 : 1 }]}
            >
              <Sparkles size={17} color={colors.darkButtonText} strokeWidth={2.2} />
              <Text numberOfLines={1} style={{ fontSize: 14.5, fontWeight: '800', color: colors.darkButtonText }}>{t('s.chefViewRecipe')}</Text>
            </Pressable>
            <Pressable
              onPress={onSave}
              disabled={saved}
              accessibilityRole="button"
              style={({ pressed }) => [{ height: 50, borderRadius: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: saved ? colors.accent : colors.cardBorder, backgroundColor: saved ? colors.accent : colors.card, opacity: pressed ? 0.82 : 1 }]}
            >
              {saved ? <Check size={16} color={colors.accentText} strokeWidth={3} /> : <Plus size={16} color={colors.textPrimary} strokeWidth={2.6} />}
              <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '800', color: saved ? colors.accentText : colors.textPrimary }}>
                {saved ? t('assistant.saved') : t('assistant.saveToRecipes')}
              </Text>
            </Pressable>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function buildFieldLabel() {
  return {
    fontSize: 12, fontWeight: '700' as const, color: colors.textSecondary,
    textTransform: 'uppercase' as const, letterSpacing: 0.6, marginBottom: 6,
  };
}
let fieldLabel = buildFieldLabel();
subscribeTheme(() => { fieldLabel = buildFieldLabel(); });

