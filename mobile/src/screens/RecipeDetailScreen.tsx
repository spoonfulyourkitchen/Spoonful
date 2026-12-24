import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Share,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { Alert } from '../lib/alert';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft, ArrowUp, Heart, Clock3, Flame, Share2,
  ShoppingCart, Trash2, Pencil, Zap,
} from 'lucide-react-native';
import { easeOutSoft } from '../components/motion';
import { useAction, useMutation, useQuery } from '../lib/convex-auth';
import { api, SHARE_RETRY_WAIT_MS } from '../lib/api';
import { readIntroAnswers } from '../lib/intro-answers';
import { colors, difficultyColor, mutedOn, readableText, rgbaHelper, subscribeTheme } from '../theme';
import { showNotice } from '../components/AppNotice';
import { PressFillButton } from '../components/PressFillButton';
import { navigate, goBack } from '../navigation/rootRef';
import { AppButton, GlassCard, InfoBox, MenuOrb, SectionLabel } from '../components/ui';
import { RecipeImage } from '../components/RecipeImage';
import { StepPhotoSlideshow, StepPhotoStrip, useStepPhotos } from '../components/StepPhotoSlideshow';
import { ReportPhotoButton } from '../components/ReportPhotoButton';
import { CollectionModal } from '../components/CollectionModal';
import { useTranslation } from '../lib/i18n';
import { tr2 } from '../lib/hardcoded-l10n';
import { addPendingOp, applyCachedList, getConnNow, useCachedList } from '../lib/offline';
import { cancelTempEntry, newTempId, settleTempEntry } from '../lib/temp-entries';
import { applyJournalToRows, clearJournalOp, setJournalOp } from '../lib/optimistic-journal';
import { LibraryRecipe, difficultyLabel, formatCuisine, formatDiet, recipeLines, totalMinutes } from '../lib/recipe';
import { getRecipeTranslation, rememberRecipeTranslation } from '../lib/recipe-translation-cache';
import { getRememberedRecipe, rememberRecipe } from '../lib/recipe-store';
import { TutorialTarget } from '../components/TutorialTarget';
import { tutorialAction, useTutorialTarget } from '../lib/tutorial';
import { imageSource } from '../lib/image-url';

const HERO_H = 250;
type TileOrigin = { x: number; y: number; width: number; height: number; thumb?: number };

export function RecipeDetailScreen({ route, navigation }: any) {
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const { t, lang } = useTranslation();
  const { recipeId, source = 'library', recipe: inlineRecipe, guides: routeGuides, origin } = route.params ?? {} as any;
  const originRect: TileOrigin | null = origin && origin.width > 0 && origin.height > 0 ? origin : null;
  const detailSource = source as string;
  useEffect(() => {
    if (inlineRecipe) rememberRecipe(inlineRecipe);
  }, [inlineRecipe]);
  const recipe: LibraryRecipe | undefined = inlineRecipe ?? getRememberedRecipe(recipeId);
  const recipeKey = inlineRecipe?.id ?? recipeId ?? inlineRecipe?.recipeKey ?? '';

  
  const scrollRef = useRef<any>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const savedListRaw = useQuery(api.savedRecipes.list);
  const savedList = applyJournalToRows('saved', savedListRaw as any[] | undefined) as any[] | undefined;
  const collectionsLive = useQuery(api.collections.list) as any[] | undefined;
  const { data: collections } = useCachedList<any>('collections', collectionsLive);
  const shoppingRows = useQuery(api.shoppingList.list) as any[] | undefined;
  const myShares = useQuery((api.sharing as any).myShares) as any[] | undefined;
  const saveRecipe = useMutation(api.savedRecipes.save);
  const removeSaved = useMutation(api.savedRecipes.remove);
  const addToShopping = useMutation(api.shoppingList.addMany);
  const logMeal = useMutation(api.calorieEntries.log);
  const removeRecipe = useMutation(api.recipes.remove);
  const translateRecipe = useAction(api.translate.translateRecipe);
  const [translated, setTranslated] = useState<any>(() => getRecipeTranslation(recipeKey, lang));
  const addToListRef = useRef(false);
  const [cartLocal, setCartLocal] = useState(false);
  // Once this recipe is on the shopping list the cart button stays filled,
  // like the tracker button. It also derives from the saved list itself, so it
  // is still filled after leaving and reopening the recipe.
  const cartTitleKey = String(recipe?.title ?? '').trim().toLowerCase();
  const cartOnServer = !!cartTitleKey && (shoppingRows ?? []).some(
    (row: any) => String(row?.recipeTitle ?? '').trim().toLowerCase() === cartTitleKey,
  );
  const cartActive = cartLocal || cartOnServer;

  useEffect(() => {
    let alive = true;
    const generated = detailSource === 'assistant' || detailSource === 'video';
    if (!recipe || !lang || lang === 'en' || generated) {
      setTranslated(null);
      return () => {
        alive = false;
      };
    }
    const cached = getRecipeTranslation(recipeKey, lang);
    if (cached) {
      setTranslated(cached);
      return () => {
        alive = false;
      };
    }
    setTranslated(null);
    void translateRecipe({
      recipeKey: recipeKey || recipe.title,
      targetLanguage: lang,
      title: recipe.title,
      description: recipe.description ?? '',
      ingredients: recipe.ingredients ?? [],
      steps: recipe.steps ?? [],
    })
      .then((res: any) => {
        if (!alive || !res) return;
        rememberRecipeTranslation(recipeKey, lang, res);
        setTranslated(res);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [recipeKey, lang, translateRecipe, recipe, detailSource]);
  const [logOpen, setLogOpen] = useState(false);
  const [logPortions, setLogPortions] = useState(1);

  useEffect(() => {
    let alive = true;
    void readIntroAnswers().then((stored) => {
      if (!alive) return;
      const size = Number(stored?.householdSize ?? 0);
      if (size > 0) setLogPortions(Math.max(1, Math.min(12, size)));
    });
    return () => {
      alive = false;
    };
  }, []);
  const [logBusy, setLogBusy] = useState(false);
  const [_retryAt, setRetryAt] = useState<number | null>(null);
  
  const myProfile = useQuery(api.users.currentUser) as any;
  const { photos: stepPhotos } = useStepPhotos(recipeKey, myProfile?.id);
  const [slideshowOpen, setSlideshowOpen] = useState(false);
  const [slideshowStart, setSlideshowStart] = useState(0);


  const savedDoc = savedList?.find((s: any) => s.recipeKey === recipeKey);
  

  const savedOnServer = savedList === undefined ? null : !!(savedList as any[]).find((s: any) => s.recipeKey === recipeKey);
  const [saveOptimistic, setSaveOptimistic] = useState<boolean | null>(null);
  const [collectionPickerOpen, setCollectionPickerOpen] = useState(false);
  // Last state the user asked for (not the last rendered value). Two quick taps
  // on the heart therefore alternate correctly instead of sending two deletes.
  // Kept until the user changes it again or a request fails; the journal overlay
  // keeps the server list in sync with the intended state in the meantime.
  const saveIntent = useRef<boolean | null>(null);
  const isSaved = (saveOptimistic ?? savedOnServer ?? false) && detailSource !== 'mine';
  // Clean shared-element transition:
  // Open: the page background fades in, the tapped card image grows into the
  // hero (flight 1 -> 0), then texts and action bar follow in one short rise.
  // Close: the same flight runs backwards to the card while the page fades,
  // so the library or kitchen list is visible again underneath.
  const hasOrigin = !!originRect && winW > 0;
  const flight = useRef(new Animated.Value(hasOrigin ? 1 : 0)).current;
  const scrim = useRef(new Animated.Value(hasOrigin ? 0 : 1)).current;
  const content = useRef(new Animated.Value(0)).current;
  const chrome = useRef(new Animated.Value(hasOrigin ? 0 : 1)).current;
  const [ghostOn, setGhostOn] = useState<boolean>(hasOrigin);
  // The long detail body mounts only after the hero flight has started, so the
  // flight animates on an idle JS thread (no stutter while the recipe renders).
  const [contentMounted, setContentMounted] = useState<boolean>(!hasOrigin);
  const heroReadyRef = useRef(!hasOrigin);
  const flightDoneRef = useRef(!hasOrigin);
  const leavingRef = useRef(false);
  const leftRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let mountTimer: any = null;
    let swapTimer: any = null;
    const revealChrome = () => {
      if (cancelled || leavingRef.current) return;
      setGhostOn(false);
      Animated.timing(chrome, { toValue: 1, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    };
    if (hasOrigin) {
      setGhostOn(true);
      flight.setValue(1);
      scrim.setValue(0);
      content.setValue(0);
      chrome.setValue(0);
      Animated.timing(scrim, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      }).start();
      Animated.timing(flight, {
        toValue: 0,
        duration: 420,
        easing: Easing.bezier(0.22, 0.82, 0.24, 1),
        useNativeDriver: false,
      }).start(({ finished }) => {
        if (!finished || cancelled) return;
        flightDoneRef.current = true;
        // Swap the thumbnail ghost for the real hero only once its full image is
        // ready; a fallback timer prevents an endless ghost on slow networks.
        if (heroReadyRef.current) revealChrome();
        else swapTimer = setTimeout(revealChrome, 600);
      });
      mountTimer = setTimeout(() => {
        if (cancelled || leavingRef.current) return;
        setContentMounted(true);
        Animated.timing(content, {
          toValue: 1,
          duration: 330,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      }, 150);
    } else {
      setGhostOn(false);
      setContentMounted(true);
      scrim.setValue(1);
      content.setValue(0);
      Animated.parallel([
        Animated.timing(content, {
          toValue: 1,
          duration: 340,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(chrome, { toValue: 1, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]).start();
    }
    return () => {
      cancelled = true;
      clearTimeout(mountTimer);
      clearTimeout(swapTimer);
      flight.stopAnimation();
      scrim.stopAnimation();
      content.stopAnimation();
      chrome.stopAnimation();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onHeroLoaded = useCallback(() => {
    if (heroReadyRef.current) return;
    heroReadyRef.current = true;
    if (flightDoneRef.current && !leavingRef.current) {
      // Hero image finished after the flight: reveal it right away.
      setGhostOn(false);
      Animated.timing(chrome, { toValue: 1, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    }
  }, [chrome]);

  // Closing animation in every direction (back button, system back, gestures).
  useEffect(() => {
    if (!navigation?.addListener) return;
    const unsub = navigation.addListener('beforeRemove', (e: any) => {
      if (leftRef.current) return;
      e.preventDefault();
      if (leavingRef.current) return;
      leavingRef.current = true;
      const go = () => {
        leftRef.current = true;
        navigation.dispatch(e.data.action);
      };
      if (hasOrigin) {
        flightDoneRef.current = false;
        setGhostOn(true);
        flight.setValue(0);
        // Keep the page filled while the image shrinks back to its card; the
        // list replaces this screen the moment the image has landed.
        Animated.parallel([
          Animated.timing(flight, {
            toValue: 1,
            duration: 320,
            easing: Easing.bezier(0.4, 0, 0.2, 1),
            useNativeDriver: false,
          }),
          Animated.timing(chrome, { toValue: 0, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(content, { toValue: 0, duration: 180, delay: 40, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        ]).start(go);
      } else {
        Animated.parallel([
          Animated.timing(scrim, { toValue: 0, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver: false }),
          Animated.timing(content, { toValue: 0, duration: 180, easing: Easing.in(Easing.quad), useNativeDriver: true }),
          Animated.timing(chrome, { toValue: 0, duration: 160, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        ]).start(go);
      }
    });
    return unsub;
  }, [navigation, hasOrigin, flight, scrim, content, chrome]);
  const savePop = useRef(new Animated.Value(1)).current;
  const ripple = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!isSaved) {
      ripple.setValue(0);
      return;
    }
    ripple.setValue(0);
    Animated.parallel([
      Animated.sequence([
        Animated.spring(savePop, { toValue: 1.32, damping: 7, stiffness: 320, mass: 0.6, useNativeDriver: true }),
        Animated.spring(savePop, { toValue: 0.9, damping: 9, stiffness: 300, mass: 0.6, useNativeDriver: true }),
        Animated.spring(savePop, { toValue: 1, damping: 11, stiffness: 220, mass: 0.7, useNativeDriver: true }),
      ]),
      Animated.timing(ripple, { toValue: 1, duration: 460, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]).start();
  }, [isSaved, savePop, ripple]);

  
  const backTarget = useTutorialTarget('tut-detail-back', { onPress: () => goBack() });
  const saveTarget = useTutorialTarget('tut-detail-save', { onPress: () => {
    if (isSaved) void toggleSave();
    else setCollectionPickerOpen(true);
  } });

  
  const shareAsText = async () => {
    if (!recipe) return;
    const body = [
      view.title,
      view.description ?? '',
      '',
      `${t('recipe.ingredients')}:`,
      ...recipeLines(view.ingredients).map((x: string) => `- ${x}`),
      '',
      `${t('recipe.steps')}:`,
      ...recipeLines(view.steps).map((s: string, i: number) => `${i + 1}. ${s}`),
      '',
      `${t('recipe.nutrition')}: ${recipe.calories ?? '-'} kcal · ${recipe.protein ?? '-'} ${t('common.protein')} · ${recipe.carbs ?? '-'} ${t('common.carbs')} · ${recipe.fat ?? '-'} ${t('common.fat')}`,
    ].join('\n');
    try {
      await Share.share({ title: view.title, message: body });
    } catch {}
  };

  const startCooking = () => {
    if (!recipe) return;
    

    const useTr = !!translated;
    const cookSteps = recipe.steps ?? [];
    const cookIngredients = recipe.ingredients ?? [];
    navigate('Cooking', {
      recipeKey: recipeKey || recipe.title,
      title: recipe.title,
      description: recipe.description ?? '',
      guides: (recipe as any).guides?.length ? (recipe as any).guides : routeGuides,
      steps: cookSteps.length ? cookSteps : [tr2('Bereite deine Zutaten vor und genieße es.', 'Prepare your ingredients and enjoy.', lang)],
      totalTime: totalMinutes(recipe),
      ingredients: cookIngredients,
      translatedTitle: useTr ? translated.title : undefined,
      translatedSteps: useTr ? translated.steps : undefined,
      translatedIngredients: useTr ? translated.ingredients : undefined,
      calories: recipe.calories,
      protein: recipe.protein,
      carbs: recipe.carbs,
      fat: recipe.fat,
    });
  };

  
  const toggleSave = async (collectionId: string | null = null) => {
    if (!recipe) return;
    const current = saveIntent.current ?? savedOnServer ?? false;
    const next = !current;
    saveIntent.current = next;
    setSaveOptimistic(next);
    const key = recipeKey || recipe.title;
    if (!next) {
      showNotice({ title: t('s.savedRemoved'), tone: 'info' });
      applyCachedList<any>('saved', (prev) =>
        prev.filter((s) => s.recipeKey !== key && (!savedDoc || s._id !== savedDoc._id)),
      );
      const op = setJournalOp({
        ns: 'saved',
        key: `saved:r:${key}`,
        kind: 'saved-remove',
        ...(savedDoc?._id ? { id: String(savedDoc._id) } : {}),
        recipeKey: key,
      });
      try {
        if (getConnNow() === 'offline') {
          await addPendingOp('saved.remove', { id: savedDoc?._id ?? key, recipeKey: key });
          return;
        }
        await removeSaved({ ...(savedDoc?._id ? { id: savedDoc._id } : {}), recipeKey: key });
        clearJournalOp(op);
      } catch (e) {
        // Never bring a removed favorite back: the journal keeps it hidden and
        // replays the removal until the server confirms it.
        if (saveIntent.current !== false) return;
        Alert.alert(t('s.xCouldNotUpdate'), e instanceof Error ? e.message : t('common.tryAgain'));
      }
      return;
    }
    const payload = {
      recipeKey: key,
      title: recipe.title,
      description: recipe.description ?? '',
      ingredients: recipe.ingredients ?? [],
      steps: recipe.steps ?? [],
      guides: (recipe as any).guides ?? [],
      prepTime: recipe.prepTime ?? 0,
      cookTime: recipe.cookTime ?? 0,
      cuisine: recipe.cuisine ?? 'Other',
      dietaryRestrictions: recipe.dietaryRestrictions ?? [],
      imageUrl: recipe.imageUrl,
      difficulty: recipe.difficulty ?? 'medium',
      calories: recipe.calories,
      protein: recipe.protein,
      carbs: recipe.carbs,
      fat: recipe.fat,
      tips: (recipe as any).tips ?? [],
      note: (recipe as any).note,
      collectionIds: collectionId ? [collectionId] : [],
    };
    const tempSaved = { _id: newTempId('tmp-save'), ...payload };
    applyCachedList<any>('saved', (prev) => [tempSaved, ...prev.filter((s) => s.recipeKey !== key)]);
    const op = setJournalOp({ ns: 'saved', key: `saved:r:${key}`, kind: 'saved-save', recipeKey: key, payload });
    // Direct feedback: the heart fills right away, the notice comes at once.
    showNotice({ title: t('s.savedToCollection'), body: recipe.title, tone: 'success' });
    try {
      if (getConnNow() === 'offline') await addPendingOp('saved.save', payload);
      else {
        await saveRecipe(payload);
        clearJournalOp(op);
      }
    } catch (e) {
      clearJournalOp(op);
      applyCachedList<any>('saved', (prev) => prev.filter((s) => s._id !== tempSaved._id));
      if (saveIntent.current !== true) return;
      saveIntent.current = null;
      setSaveOptimistic(null);
      Alert.alert(t('s.xCouldNotUpdate'), e instanceof Error ? e.message : t('common.tryAgain'));
    }
  };

  const addIngredientsToList = async () => {
    if (!recipe || addToListRef.current) return;
    if (cartActive) {
      showNotice({ title: t('shr.added'), body: recipe.title, tone: 'success' });
      return;
    }
    const names = recipeLines(translated?.ingredients?.length ? translated.ingredients : recipe.ingredients);
    if (names.length === 0) {
      Alert.alert(t('s.xNothingToAdd'), tr2('Dieses Rezept hat keine Zutatenliste.', 'This recipe has no listed ingredients.', lang));
      return;
    }
    addToListRef.current = true;
    setCartLocal(true);
    // Direct feedback, no waiting state on the button.
    showNotice({ title: t('shr.added'), body: recipe.title, tone: 'success' });
    try {
      await addToShopping({ items: names.map((name) => ({ name, recipeKey, recipeTitle: recipe.title })) });
    } catch (e) {
      setCartLocal(false);
      Alert.alert(t('s.xCouldNotAdd'), e instanceof Error ? e.message : t('common.tryAgain'));
    } finally {
      addToListRef.current = false;
    }
  };

  const confirmLog = async () => {
    if (!recipe || logBusy) return;
    const portions = Math.max(1, Math.min(12, logPortions));
    const r1 = (v: number) => Math.round(v * 10) / 10;
    const tempEntry = {
      _id: newTempId('tmp-log'),
      title: portions > 1 ? `${recipe.title} x${portions}` : recipe.title,
      calories: r1((recipe.calories ?? 0) * portions),
      protein: r1((recipe.protein ?? 0) * portions),
      carbs: r1((recipe.carbs ?? 0) * portions),
      fat: r1((recipe.fat ?? 0) * portions),
      eatenAt: Date.now(),
    };
    applyCachedList<any>('tracker', (prev) => [tempEntry, ...prev]);
    showNotice({ title: tr2('Im Tracker eingetragen', 'Logged to your tracker', lang), body: recipe.title, tone: 'success' });
    setLogBusy(true);
    try {
      const created: any = await logMeal({
        title: portions > 1 ? `${recipe.title} x${portions}` : recipe.title,
        calories: r1((recipe.calories ?? 0) * portions),
        protein: r1((recipe.protein ?? 0) * portions),
        carbs: r1((recipe.carbs ?? 0) * portions),
        fat: r1((recipe.fat ?? 0) * portions),
        eatenAt: Date.now(),
      });
      await settleTempEntry('calorie', tempEntry._id, created?._id ?? created?.id);
      setLogOpen(false);
    } catch (e) {
      Alert.alert(t('s.xCouldNotLog'), e instanceof Error ? e.message : t('common.tryAgain'));
    } finally {
      setLogBusy(false);
    }
  };


  const shareDoc = (myShares ?? []).find((s: any) => s.sourceRecipeId === recipeId);
  const shareStatus: 'none' | 'pending' | 'approved' | 'rejected' = shareDoc?.status ?? 'none';

  

  const shareRetryKey = `spoonful:share-retry:${recipeId ?? ''}`;
  const reviewedAt = Number((shareDoc as any)?.reviewedAt ?? NaN);
  const retryUntil = Number.isFinite(reviewedAt) ? reviewedAt + SHARE_RETRY_WAIT_MS : NaN;
  useEffect(() => {
    if (shareStatus !== 'rejected') return;
    const until = Number.isFinite(retryUntil) ? retryUntil : Date.now() + SHARE_RETRY_WAIT_MS;
    setRetryAt(until);
    void AsyncStorage.setItem(shareRetryKey, String(until)).catch(() => {});
  }, [shareStatus, shareRetryKey, retryUntil]);

  const performDelete = () => {
    applyCachedList<any>('mine', (prev) =>
      prev.filter((r) => String(r?._id ?? r?.id ?? '') !== String(recipeId)),
    );
    if (String(recipeId ?? '').startsWith('tmp-')) cancelTempEntry(recipeId);
    goBack();
    if (String(recipeId ?? '').startsWith('tmp-')) return;
    const op = setJournalOp({ ns: 'recipe', key: `recipe:id:${recipeId}`, kind: 'recipe-remove', id: String(recipeId) });
    void (async () => {
      try {
        if (getConnNow() === 'offline') {
          await addPendingOp('recipe.remove', { id: recipeId });
          return;
        }
        await removeRecipe({ id: recipeId });
        clearJournalOp(op);
      } catch (e) {
        // Keep the recipe hidden and let the journal retry the deletion.
        Alert.alert(t('s.xCouldNotUpdate'), e instanceof Error ? e.message : t('common.tryAgain'));
      }
    })();
  };

  // Delete needs a held press instead of a pop-up. A quick tap does nothing.
  const deleteHold = useRef(new Animated.Value(0)).current;
  const deleteFired = useRef(false);
  const deleteAnim = useRef<Animated.CompositeAnimation | null>(null);
  const startDeleteHold = () => {
    deleteFired.current = false;
    deleteHold.setValue(0);
    deleteAnim.current = Animated.timing(deleteHold, {
      toValue: 1,
      duration: 650,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    });
    deleteAnim.current.start(({ finished }) => {
      if (!finished || deleteFired.current) return;
      deleteFired.current = true;
      performDelete();
    });
  };
  const endDeleteHold = () => {
    if (deleteFired.current) return;
    deleteAnim.current?.stop();
    Animated.timing(deleteHold, { toValue: 0, duration: 170, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
  };

  if (!recipe) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <Text style={{ color: colors.textSecondary }}>{t('s.xRecipeNotFound')}</Text>
      </View>
    );
  }

  const diff = difficultyColor(recipe.difficulty);
  const hasNutrition = recipe.calories != null || recipe.protein != null || recipe.carbs != null || recipe.fat != null;
  const view = translated
    ? {
        title: translated.title || recipe.title,
        description: (translated.description || recipe.description) as string | undefined,
        ingredients: translated.ingredients?.length ? translated.ingredients : recipe.ingredients ?? [],
        steps: translated.steps?.length ? translated.steps : recipe.steps ?? [],
      }
    : recipe;
  const stepGuides: any[] = (Array.isArray((recipe as any).guides) && (recipe as any).guides.length
    ? (recipe as any).guides
    : Array.isArray(routeGuides) ? routeGuides : []) ?? [];

  const contentStyle = {
    opacity: content,
    transform: [{ translateY: content.interpolate({ inputRange: [0, 1], outputRange: [22, 0] }) }],
  };
  const heroShown = hasOrigin ? !ghostOn : true;
  // The ghost uses the same cached thumbnail as the grid card, so its very
  // first frame is the card photo (no placeholder flash, no async crop lookup).
  const ghostImage = recipe.imageUrl ? imageSource(recipe.imageUrl, originRect?.thumb ?? 260) : undefined;

  return (
    <Animated.View style={{ flex: 1 }}>
      {/* Page background: fades in over the list, fades away on close. */}
      <Animated.View
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.bg, opacity: scrim }}
      />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingBottom: 190 + insets.bottom }}
        showsVerticalScrollIndicator={false}
        onScroll={(e) => {
          tutorialAction('tut-detail-ingredients');
          const y = e.nativeEvent.contentOffset.y;
          

          setShowScrollTop((prev) => (prev ? y > 500 : y > 900));
        }}
        scrollEventThrottle={16}
      >
        <View style={{ height: HERO_H }}>
          <Animated.View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: heroShown ? 1 : 0 }}>
            <RecipeImage uri={recipe.imageUrl} thumbWidth={500} onLoad={onHeroLoaded} style={{ width: '100%', height: HERO_H }} />
            {recipe.imageCredit ? (
              <View
                pointerEvents="none"
                style={{ position: 'absolute', top: insets.top + 14, left: 64, right: 64, alignItems: 'center' }}
              >
                <Text
                  numberOfLines={2}
                  style={{
                    fontSize: 9,
                    lineHeight: 12,
                    color: '#FFFFFF',
                    backgroundColor: 'rgba(0,0,0,0.45)',
                    paddingHorizontal: 6,
                    paddingVertical: 2,
                    borderRadius: 6,
                    overflow: 'hidden',
                    textAlign: 'center',
                  }}
                >
                  {`© ${recipe.imageCredit.replace(' / ', ' · ')}`}
                </Text>
              </View>
            ) : null}
            <Animated.View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 10, left: 12, flexDirection: 'row', gap: 8, opacity: chrome }}>
              <Pressable ref={backTarget.ref as any} collapsable={false} onPress={backTarget.onPress} style={roundBtn} accessibilityRole="button" accessibilityLabel={t('common.back')}>
                <ArrowLeft size={20} color={colors.textPrimary} strokeWidth={2.2} />
              </Pressable>
              {detailSource !== 'mine' && recipe.imageUrl ? (
                <ReportPhotoButton recipeKey={recipeKey} recipeTitle={recipe.title} imageUrl={recipe.imageUrl} />
              ) : null}
            </Animated.View>
            <Animated.View style={{ opacity: chrome, position: 'absolute', top: insets.top + 10, right: 12 }}>
              <MenuOrb tone="light" />
            </Animated.View>
          </Animated.View>
        </View>

        {contentMounted ? (
        <Animated.View style={contentStyle}>
        {stepPhotos.length ? (
          <View style={{ paddingHorizontal: 18 }}>
            <StepPhotoStrip
              photos={stepPhotos}
              label={t('s.slideTitle')}
              onOpen={(i) => {
                setSlideshowStart(i);
                setSlideshowOpen(true);
              }}
            />
          </View>
        ) : null}

        <StepPhotoSlideshow
          visible={slideshowOpen}
          photos={stepPhotos}
          steps={recipeLines(view.steps)}
          title={recipe.title}
          startIndex={slideshowStart}
          onClose={() => setSlideshowOpen(false)}
        />

        <View style={{ paddingHorizontal: 18, marginTop: 24 }}>
          <View>
            <Text style={{ fontSize: 13, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', color: colors.accentInk }}>
              {formatCuisine(recipe.cuisine)}
              {recipe.dietaryRestrictions?.length ? ` · ${recipe.dietaryRestrictions.map((d: string) => formatDiet(d)).join(' · ')}` : ''}
            </Text>
            <Text style={{ fontSize: 27, fontWeight: '800', color: colors.textPrimary, fontFamily: 'serif', letterSpacing: -0.4, marginTop: 5, lineHeight: 34 }}>
              {view.title}
            </Text>
            {view.description ? (
              <Text style={{ fontSize: 14, lineHeight: 21, color: colors.textSecondary, marginTop: 8 }}>{view.description}</Text>
            ) : null}
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            <MetaPill icon={<Clock3 size={13} color={colors.accentInk} />} text={`${Number(recipe.prepTime) || 0} ${t('common.min')} ${t('recipe.prepTime')}`} />
            {recipe.cookTime ? <MetaPill icon={<Clock3 size={13} color={colors.accentInk} />} text={`${recipe.cookTime} ${t('common.min')} ${t('recipe.cookTime')}`} /> : null}
            <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: diff.bg }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: diff.fg }}>{difficultyLabel(recipe.difficulty)}</Text>
            </View>
          </View>

          <View>
            {hasNutrition ? (
              <GlassCard pad={10} radius={20} style={{ marginTop: 16 }}>
                <View style={{ flexDirection: 'row' }}>
                  <InfoBox label={t('common.kcal')} value={recipe.calories != null ? `${recipe.calories}` : '-'} accent />
                  <InfoBox label={t('common.protein')} value={recipe.protein != null ? `${recipe.protein}g` : '-'} />
                  <InfoBox label={t('common.carbs')} value={recipe.carbs != null ? `${recipe.carbs}g` : '-'} />
                  <InfoBox label={t('common.fat')} value={recipe.fat != null ? `${recipe.fat}g` : '-'} />
                </View>
              </GlassCard>
            ) : null}
          </View>

          <View>
          <SectionLabel style={{ marginTop: 20 }}>{t('recipe.ingredients')}</SectionLabel>
          <TutorialTarget id="tut-detail-ingredients">
            <GlassCard pad={16} radius={20} variant="solid">
            {recipeLines(view.ingredients).map((ing: string, i: number) => (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 5 }}>
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent, marginTop: 7, marginRight: 10 }} />
                <Text style={{ fontSize: 15, color: colors.textPrimary, flex: 1 }}>{ing}</Text>
              </View>
            ))}
            {!recipeLines(view.ingredients).length ? <Text style={{ color: colors.textSecondary }}>{t('s.xNoIngredients')}</Text> : null}
            </GlassCard>
          </TutorialTarget>
          </View>

          <View>
          <SectionLabel style={{ marginTop: 20 }}>{t('recipe.steps')}</SectionLabel>
          {recipeLines(view.steps).map((step: string, i: number) => {
            const guide = stepGuides[i];
            return (
              <View key={i} style={{ flexDirection: 'row', marginBottom: 14 }}>
                <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginRight: 12, marginTop: 1 }}>
                  <Text style={{ color: colors.accentText, fontSize: 13, fontWeight: '800' }}>{i + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, lineHeight: 22, color: colors.textPrimary }}>{step}</Text>
                  {guide?.coach || guide?.look ? (
                    <View style={{ marginTop: 7, borderRadius: 12, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.surfaceMuted, padding: 10, gap: 4 }}>
                      {guide?.coach ? (
                        <Text style={{ fontSize: 13, lineHeight: 19, color: colors.textPrimary }}>
                          <Text style={{ fontWeight: '800', color: colors.accentInk }}>{tr2('Kochtipp: ', 'Coach tip: ', lang)}</Text>
                          {guide.coach}
                        </Text>
                      ) : null}
                      {guide?.look ? (
                        <Text style={{ fontSize: 13, lineHeight: 19, color: colors.textSecondary }}>
                          <Text style={{ fontWeight: '800' }}>{tr2('Achte auf: ', 'Look for: ', lang)}</Text>
                          {guide.look}
                        </Text>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })}
          {!recipeLines(view.steps).length ? <Text style={{ color: colors.textSecondary }}>{t('s.xNoSteps')}</Text> : null}

          {detailSource === 'mine' ? (
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <Pressable onPress={() => navigate('RecipeForm', { recipe })} style={[actionGhost, { flex: 1 }]}>
                <Pencil size={16} color={colors.textPrimary} strokeWidth={2} />
                <Text style={{ color: colors.textPrimary, fontWeight: '600', fontSize: 14 }}>{t('recipe.edit')}</Text>
              </Pressable>
              <Pressable
                onPressIn={startDeleteHold}
                onPressOut={endDeleteHold}
                accessibilityHint={t('recipe.deleteDesc')}
                style={[actionGhost, { flex: 1, backgroundColor: colors.roseBg, borderColor: rgbaHelper('#e11d48', 0.25), overflow: 'hidden' }]}
              >
                <Animated.View
                  pointerEvents="none"
                  style={{
                    position: 'absolute', left: 0, top: 0, bottom: 0, width: '100%',
                    backgroundColor: rgbaHelper('#e11d48', 0.26),
                    opacity: deleteHold,
                    transform: [{ scaleX: deleteHold }],
                  }}
                />
                <Trash2 size={16} color={colors.rose} strokeWidth={2} />
                <Text style={{ color: colors.rose, fontWeight: '600', fontSize: 14 }}>{t('recipe.delete')}</Text>
              </Pressable>
            </View>
          ) : null}
          </View>
        </View>
        </Animated.View>
        ) : null}
      </ScrollView>

      {ghostOn && originRect ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: originRect.x,
            top: originRect.y,
            width: originRect.width,
            height: originRect.height,
            zIndex: 500,
            elevation: 500,
            overflow: 'hidden',
            backgroundColor: colors.accentSoft,
            transformOrigin: 'top left',
            transform: [
              { translateX: flight.interpolate({ inputRange: [0, 1], outputRange: [-originRect.x, 0] }) },
              { translateY: flight.interpolate({ inputRange: [0, 1], outputRange: [-originRect.y, 0] }) },
              { scaleX: flight.interpolate({ inputRange: [0, 1], outputRange: [winW / originRect.width, 1] }) },
              { scaleY: flight.interpolate({ inputRange: [0, 1], outputRange: [HERO_H / originRect.height, 1] }) },
            ],
            borderRadius: flight.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }),
          } as any}
        >
          {ghostImage ? (
            <Image source={ghostImage as any} resizeMode="cover" style={{ width: '100%', height: '100%' }} />
          ) : null}
        </Animated.View>
      ) : null}

      {showScrollTop ? (
        <Pressable
          onPress={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
          hitSlop={8}
          style={({ pressed }) => [{ position: 'absolute', right: 18, bottom: 158 + insets.bottom, width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, opacity: pressed ? 0.8 : 0.96 }]}
          accessibilityLabel={t('s.backToTop')}
        >
          <ArrowUp size={20} color={colors.textPrimary} strokeWidth={2.2} />
        </Pressable>
      ) : null}

      <CollectionModal
        visible={collectionPickerOpen}
        collections={collections ?? []}
        mode="pick"
        onChoose={(collectionId) => { setCollectionPickerOpen(false); void toggleSave(collectionId); }}
        onClose={() => setCollectionPickerOpen(false)}
      />

      <Animated.View
        style={{
          position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 12 + insets.bottom,
          backgroundColor: colors.header, borderTopWidth: 1, borderTopColor: colors.cardBorder,
          opacity: chrome,
          transform: [{ translateY: chrome.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
        }}
      >
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {detailSource !== 'mine' ? (
            <Pressable
              ref={saveTarget.ref as any}
              collapsable={false}
              onPress={() => {
                if (isSaved) void toggleSave();
                else setCollectionPickerOpen(true);
              }}
              style={({ pressed }) => [{ width: 50, height: 50, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: isSaved ? colors.rose : colors.cardBorder, backgroundColor: isSaved ? colors.rose : colors.card, opacity: pressed ? 0.82 : 1 }]}
            >
              {isSaved ? (
                <Animated.View
                  pointerEvents="none"
                  style={{
                    position: 'absolute', width: 50, height: 50, borderRadius: 15,
                    borderWidth: 2, borderColor: colors.rose,
                    opacity: ripple.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.55, 0] }),
                    transform: [{ scale: ripple.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1.45] }) }],
                  }}
                />
              ) : null}
              <Animated.View style={{ transform: [{ scale: savePop }, { rotate: savePop.interpolate({ inputRange: [0.9, 1, 1.32], outputRange: ['-8deg', '0deg', '6deg'] }) }] }}>
                <Heart
                  size={22}
                  color={isSaved ? readableText(colors.rose) : colors.textPrimary}
                  strokeWidth={2.2}
                  fill={isSaved ? readableText(colors.rose) : 'transparent'}
                />
              </Animated.View>
            </Pressable>
          ) : null}
          <PressFillButton
            fluid
            onPress={() => void addIngredientsToList()}
            active={cartActive}
            accessibilityLabel={t('shopping.title')}
            style={{ flex: 1, height: 50 }}
            renderIcon={(color) => <ShoppingCart size={20} color={color} strokeWidth={2} />}
          />
          <PressFillButton
            fluid
            onPress={() => void shareAsText()}
            accessibilityLabel={t('shr.share')}
            style={{ flex: 1, height: 50 }}
            renderIcon={(color) => <Share2 size={20} color={color} strokeWidth={2} />}
          />
          {detailSource !== 'mine' ? (
            <PressFillButton
              fluid
              onPress={() => { setLogPortions(1); setLogOpen(true); }}
              accessibilityLabel={t('s.xLogMeal')}
              style={{ flex: 1, height: 50 }}
              renderIcon={(color) => <Zap size={20} color={color} strokeWidth={2} />}
            />
          ) : null}
        </View>
        <AppButton label={t('dialog.startCooking')} variant="dark" style={{ marginTop: 8 }} icon={<Flame size={18} color={colors.darkButtonText} />} onPress={startCooking} />
      </Animated.View>

      <Modal visible={logOpen} transparent animationType="fade" onRequestClose={() => setLogOpen(false)}>
        <View style={{ flex: 1, backgroundColor: colors.overlayStrong, alignItems: 'center', justifyContent: 'center', padding: 22 }}>
          <View style={{ width: '100%', maxWidth: 380, borderRadius: 24, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, padding: 20 }}>
            <Text style={{ fontSize: 19, fontWeight: '800', color: colors.textPrimary }}>
              {tr2('Wie viele Portionen?', 'How many servings?', lang)}
            </Text>
            <Text style={{ fontSize: 12.5, color: colors.textSecondary, marginTop: 4 }}>
              {recipe?.calories ?? 0} {t('common.kcal')} {tr2('pro Portion', 'per serving', lang)}
            </Text>

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18, marginTop: 18 }}>
              <Pressable onPress={() => setLogPortions((v) => Math.max(1, v - 1))} accessibilityRole="button" accessibilityLabel="minus" style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted }}>
                <Text style={{ fontSize: 22, fontWeight: '700', color: colors.textPrimary }}>-</Text>
              </Pressable>
              <Text style={{ minWidth: 44, textAlign: 'center', fontSize: 30, fontWeight: '800', color: colors.textPrimary, fontVariant: ['tabular-nums'] }}>{logPortions}</Text>
              <Pressable onPress={() => setLogPortions((v) => Math.min(12, v + 1))} accessibilityRole="button" accessibilityLabel="plus" style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted }}>
                <Text style={{ fontSize: 22, fontWeight: '700', color: colors.textPrimary }}>+</Text>
              </Pressable>
            </View>

            <Text style={{ textAlign: 'center', fontSize: 19, fontWeight: '800', color: colors.accentInk, marginTop: 14 }}>
              {Math.round((recipe?.calories ?? 0) * logPortions)} {t('common.kcal')}
            </Text>

            <AppButton label={logBusy ? '…' : tr2('Eintragen', 'Log meal', lang)} variant="dark" style={{ marginTop: 14 }} onPress={() => void confirmLog()} />
            <Pressable onPress={() => setLogOpen(false)} style={{ marginTop: 10, alignItems: 'center' }} accessibilityRole="button">
              <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textSecondary }}>{t('common.cancel')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </Animated.View>
  );
}

function buildDetailStyles() {
  return {
    roundBtn: {
      width: 40, height: 40, borderRadius: 20,
      alignItems: 'center', justifyContent: 'center',
      backgroundColor: colors.dark ? rgbaHelper('#ffffff', 0.12) : rgbaHelper('#ffffff', 0.9),
      borderWidth: 1, borderColor: colors.cardBorder,
    } as const,
    actionGhost: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
      borderRadius: 12, paddingVertical: 11, borderWidth: 1,
      borderColor: colors.cardBorder, backgroundColor: colors.card,
    } as const,
    actionBtnSecondary: {
      flex: 1, height: 50, borderRadius: 15, borderWidth: 1, borderColor: colors.cardBorder,
      backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center', gap: 2,
    } as const,
  };
}
let detailStyles = buildDetailStyles();
let roundBtn = detailStyles.roundBtn;
let actionGhost = detailStyles.actionGhost;
let actionBtnSecondary = detailStyles.actionBtnSecondary;
subscribeTheme(() => {
  detailStyles = buildDetailStyles();
  roundBtn = detailStyles.roundBtn;
  actionGhost = detailStyles.actionGhost;
  actionBtnSecondary = detailStyles.actionBtnSecondary;
});

function MetaPill({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: colors.surfaceMuted }}>
      {icon}
      <Text style={{ fontSize: 12, color: colors.textSecondary, fontWeight: '600' }}>{text}</Text>
    </View>
  );
}

