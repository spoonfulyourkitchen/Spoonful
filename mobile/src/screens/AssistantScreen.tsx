import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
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

import { ChefHat, Clock3, Dumbbell, Leaf, Minus, Plus, Send, SlidersHorizontal, Sparkles, Sprout, Trash2, Video, WheatOff, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAction, useMutation, useQuery } from '../lib/convex-auth';
import { api } from '../lib/api';
import { colors, readableText, subscribeTheme } from '../theme';
import { Page } from '../navigation/Shell';
import { navigate } from '../navigation/rootRef';
import { tabScrollHandler } from '../navigation/tab-scroll';
import { AppButton, Chip, GlassCard, TextField } from '../components/ui';
import { ExpandableHero, HeroChip, RevealItem } from '../components/ExpandableHero';
import { RecipeImage } from '../components/RecipeImage';
import { CollectionModal } from '../components/CollectionModal';
import { asRecipeFromDoc } from '../lib/recipe';
import { setAiRunning, setAiDone, setAiError } from '../lib/aiTask';
import { notifyAiReady } from '../lib/notifications';
import { useConnectivity, retryConnectivity, addPendingOp, getConnNow } from '../lib/offline';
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
const PAGE_MIN = 336;

function newRecipeId(): string {
  return `ai-recipe-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function AssistantScreen() {
  const insets = useSafeAreaInsets();
  const generate = useAction(api.ai.generateRecipe);
  const profile = useQuery(api.users.currentUser) as any;
  const localPrefs = useLocalPrefs();
  const collections = useQuery(api.collections.list) as any[] | undefined;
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
  const [favoriteCuisines, setFavoriteCuisines] = useState<string[]>([]);
  
  const [videoUrl, setVideoUrl] = useState('');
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

  const pageHint = { fontSize: 12, color: colors.textSecondary, marginBottom: 10 } as const;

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
    const entry = { ...item, id };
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

  return (
    <Page>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 0, paddingBottom: 96 + insets.bottom }} keyboardShouldPersistTaps="handled" directionalLockEnabled nestedScrollEnabled onScroll={tabScrollHandler} scrollEventThrottle={16}>
        <ExpandableHero
          eyebrow={tr2('Spoonful · KI-Chef', 'Spoonful · AI Chef', lang)}
          title={t('assistant.title')}
          hintLabel={tr2('Weiter ziehen', 'Pull down for more', lang)}
          onOpenAll={() => setFiltersOpen(true)}
          openAllLabel={tr2('Alle Filter', 'All filters', lang)}
          groups={[
            {
              key: 'ai-more',
              render: (anim: Animated.AnimatedInterpolation<number>) => {
                const extra = [
                  { key: 'high-protein', label: tr2('Proteinreich', 'High protein', lang), Icon: Dumbbell, active: prefs.includes('high-protein'), toggle: () => togglePref('high-protein') },
                  { key: 'gluten-free', label: tr2('Glutenfrei', 'Gluten-free', lang), Icon: WheatOff, active: prefs.includes('gluten-free'), toggle: () => togglePref('gluten-free') },
                  { key: 'lighter', label: t('s.chefLighter'), Icon: Leaf, active: lighter, toggle: () => setLighter((v) => !v) },
                  { key: 'kid', label: t('s.chefKid'), Icon: ChefHat, active: kidFriendly, toggle: () => setKidFriendly((v) => !v) },
                ];
                return (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {extra.map((f, ci) => (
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
              },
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
              <GlassCard pad={16} radius={22} style={{ minHeight: PAGE_MIN - 26 }}>
                <Text style={fieldLabel}>{t('s.chefIngredientsAvail')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                  {ingredients.map((ing) => (
                    <Chip key={ing} label={quickIngredientLabel(lang, ing)} active onPress={() => removeIng(ing)} icon={<Text style={{ color: colors.accentText, fontWeight: '800' }}>×</Text>} />
                  ))}
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <TextField value={draft} onChangeText={setDraft} placeholder={t('s.chefIngredientPh')} onSubmitEditing={() => addIngredient(draft)} style={{ marginBottom: 0 }} />
                  </View>
                  <Pressable onPress={() => addIngredient(draft)} style={({ pressed }) => [{ marginBottom: 14, borderRadius: 14, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, opacity: pressed ? 0.8 : 1 }]}>
                    <Send size={18} color={colors.accentText} strokeWidth={2.2} />
                  </Pressable>
                </View>
                <Text style={[fieldLabel, { marginTop: 6 }]}>{t('s.chefSuggestions')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {QUICK.map((q) => (
                    <Chip key={q} label={quickIngredientLabel(lang, q)} active={ingredients.includes(q)} onPress={() => addIngredient(q)} />
                  ))}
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
              <GlassCard pad={16} radius={22} style={{ minHeight: PAGE_MIN - 26 }}>
                <Text style={fieldLabel}>{t('s.chefDescribe')}</Text>
                <TextInput
                  value={freeText}
                  onChangeText={setFreeText}
                  placeholder={t('s.xPhDescribe')}
                  placeholderTextColor={colors.textSecondary}
                  multiline
                  style={{ minHeight: 110, textAlignVertical: 'top', borderRadius: 14, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card, color: colors.textPrimary, padding: 12, fontSize: 15 }}
                />
              </GlassCard>
            </Animated.View>

            <Animated.View
              style={{
                width: AW, paddingHorizontal: 18, minHeight: PAGE_MIN,
                opacity: pageX.interpolate({ inputRange: [-3 * AW, -2 * AW, -AW], outputRange: [0.35, 1, 0.35], extrapolate: 'clamp' }),
                transform: [{ scale: pageX.interpolate({ inputRange: [-3 * AW, -2 * AW, -AW], outputRange: [0.95, 1, 0.95], extrapolate: 'clamp' }) }],
              }}
            >
              <GlassCard pad={16} radius={22} style={{ minHeight: PAGE_MIN - 26 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                  <Video size={16} color={colors.accentInk} />
                  <Text style={{ fontSize: 13, fontWeight: '800', color: colors.textPrimary }}>{t('s.videoTitle')}</Text>
                </View>
                <TextField value={videoUrl} onChangeText={setVideoUrl} placeholder={t('s.videoUrlPh')} autoCapitalize="none" keyboardType="url" />
                {videoFailed ? <Text style={[pageHint, { marginTop: 10 }]}>{t('s.videoNoRecipe')}</Text> : null}
              </GlassCard>
            </Animated.View>
          </Animated.View>
        </View>

        {mode === 'video' ? null : (
        <>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card, paddingHorizontal: 10, paddingVertical: 6 }}>
            <Pressable onPress={() => { const next = Math.max(1, servings - 1); setServings(next); void saveLocalPrefs({ householdSize: next }); }} hitSlop={8} accessibilityRole="button" accessibilityLabel="minus">
              <Minus size={14} color={colors.textPrimary} />
            </Pressable>
            <Text style={{ fontSize: 13, fontWeight: '800', color: colors.textPrimary, minWidth: 62, textAlign: 'center' }}>
              {servings} {tr2(servings === 1 ? 'Portion' : 'Portionen', servings === 1 ? 'portion' : 'portions', lang)}
            </Text>
            <Pressable onPress={() => { const next = Math.min(12, servings + 1); setServings(next); void saveLocalPrefs({ householdSize: next }); }} hitSlop={8} accessibilityRole="button" accessibilityLabel="plus">
              <Plus size={14} color={colors.textPrimary} />
            </Pressable>
          </View>

          <Pressable
            onPress={() => setFiltersOpen(true)}
            accessibilityRole="button"
            style={({ pressed }) => [{
              flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999,
              borderWidth: 1, borderColor: filterCount ? colors.accent : colors.cardBorder,
              backgroundColor: filterCount ? colors.accentSoft : colors.card,
              paddingHorizontal: 12, paddingVertical: 8, opacity: pressed ? 0.85 : 1,
            }]}
          >
            <SlidersHorizontal size={15} color={filterCount ? colors.accentInk : colors.textPrimary} />
            <Text style={{ fontSize: 13, fontWeight: '700', color: filterCount ? colors.accentInk : colors.textPrimary }}>
              {t('common.filter')}
            </Text>
            {filterCount ? (
              <View style={{ minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, paddingHorizontal: 5 }}>
                <Text style={{ fontSize: 11, fontWeight: '800', color: colors.accentText }}>{filterCount}</Text>
              </View>
            ) : null}
          </Pressable>

        </View>
        </>
        )}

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
          <View style={{ marginTop: 20 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={fieldLabel}>{t('s.chefRecents')}</Text>
              <Pressable onPress={clearHistory} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Trash2 size={13} color={colors.textSecondary} />
                <Text style={{ fontSize: 12, color: colors.textSecondary }}>{t('s.chefClearHistory')}</Text>
              </Pressable>
            </View>
            {history.slice(0, 8).map((h: any, i: number) => (
              <Pressable key={h.id ?? i} onPress={() => {
                const id = typeof h?.id === 'string' && h.id ? h.id : newRecipeId();
                const item = { ...h, id };
                setResult(item);
                setDraftKey(id);
                setSavedKey((cur) => (cur === id ? cur : null));
                setPreview(true);
              }} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.cardBorder }}>
                <Text style={{ fontSize: 14.5, color: colors.textPrimary, fontWeight: '600' }}>{h.title}</Text>
                {h.fromVideo ? <Text style={{ fontSize: 11.5, fontWeight: '800', color: colors.accentInk, marginTop: 2 }}>{t('s.videoBadge')}</Text> : null}
                <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>{h.cuisine} · {h.calories ?? '?'} kcal</Text>
              </Pressable>
            ))}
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

      {result && preview ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setPreview(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
            <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'center', padding: 18 }}>
              <View style={{ borderRadius: 26, backgroundColor: colors.card, overflow: 'hidden' }}>
                <RecipeImage uri={result.imageUrl} style={{ width: '100%', height: 210 }} />
                <Pressable onPress={() => setPreview(false)} hitSlop={8} style={{ position: 'absolute', top: 14, right: 14, width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(15,23,42,0.5)', alignItems: 'center', justifyContent: 'center' }}>
                  <X size={18} color="#fff" />
                </Pressable>
                <ScrollView style={{ maxHeight: 430 }} contentContainerStyle={{ padding: 18 }}>
                  <Text style={{ fontSize: 22, fontWeight: '800', color: colors.textPrimary, fontFamily: 'serif' }}>{result.title}</Text>
                  {result.fromVideo ? (
                    <Text style={{ fontSize: 12.5, fontWeight: '800', color: colors.accentInk, marginTop: 6, letterSpacing: 0.2 }}>{t('s.videoBadge')}</Text>
                  ) : null}
                  <Text style={{ fontSize: 13, color: colors.textSecondary, marginTop: 4 }}>
                    {result.cuisine || t('common.none')} · {result.calories ?? '?'} {t('common.kcal')} · {result.prepTime ?? 0} {t('common.min')}
                  </Text>
                  <View style={{ marginTop: 16, gap: 10 }}>
                    <AppButton label={t('s.chefViewRecipe')} variant="dark" icon={<Sparkles size={17} color={colors.darkButtonText} />} onPress={openResult} />
                    <Pressable onPress={() => void saveToMine()} disabled={saved} style={({ pressed }) => [{ borderRadius: 14, paddingVertical: 12, alignItems: 'center', backgroundColor: saved ? colors.accent : colors.darkButton, opacity: pressed ? 0.85 : 1 }]}>
                      <Text style={{ color: saved ? colors.accentText : colors.darkButtonText, fontWeight: '700', fontSize: 14 }}>{saved ? `${t('assistant.saved')} ✓` : t('assistant.saveToRecipes')}</Text>
                    </Pressable>
                  </View>
                </ScrollView>
              </View>
            </View>
        
        </KeyboardAvoidingView></Modal>
      ) : null}
    </Page>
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

