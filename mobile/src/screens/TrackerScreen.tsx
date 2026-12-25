import { tr2 } from '../lib/hardcoded-l10n';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, Text, View, KeyboardAvoidingView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useIsFocused } from '@react-navigation/native';
import { Alert } from '../lib/alert';
import { Droplets, Flame, Plus, Scale, ScanLine, Trash2, X } from 'lucide-react-native';
import { useMutation, useQuery } from '../lib/convex-auth';
import { api } from '../lib/api';
import { colors, fonts, rgbaHelper, readableText, subscribeTheme, mutedOn } from '../theme';
import { Page } from '../navigation/Shell';
import { AppButton, GlassCard, PageHeader, TextField } from '../components/ui';
import { TrackerExtras as TrackerPanel } from '../components/TrackerExtras';
import { useCachedList, addPendingOp, flushPendingOps, getConnNow } from '../lib/offline';
import { addWeightLocal } from '../lib/tracker-local';
import { saveNutritionProfileToAccount } from '../lib/account-sync';
import { cancelTempEntry, isTempCancelled, newTempId, settleTempEntry } from '../lib/temp-entries';
import { clearJournalOp, setJournalOp } from '../lib/optimistic-journal';
import {
  computeTargets,
  setNutritionProfile,
  useNutritionProfile,
  type Activity,
  type GoalTag,
  type NutritionProfile,
  type Sex,
} from '../lib/nutrition-profile';
import { useTranslation } from '../lib/i18n';
import { tabScrollHandler, useScrollTopOnTabPress } from '../navigation/tab-scroll';
import { easeOutSoft } from '../components/motion';

function startOfDay(ts: number) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
function parseNum(v: string): number | undefined {
  const n = Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : undefined;
}
function roundN(v: number) {
  return Math.round(v * 10) / 10;
}

function pctOf(value: number, goal: number): number {
  const v = Number(value);
  const g = Number(goal);
  if (!Number.isFinite(v) || !Number.isFinite(g) || g <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((v / g) * 100)));
}

export function TrackerScreen({ route }: any) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<any>(null);
  useScrollTopOnTabPress(scrollRef);
  const entriesLive = useQuery(api.calorieEntries.list);
  const { data: entries, apply } = useCachedList('tracker', entriesLive);
  const logManual = useMutation(api.calorieEntries.logManual);
  const removeEntry = useMutation(api.calorieEntries.remove);
  const { t, lang } = useTranslation();
  const isFocused = useIsFocused();

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [kcal, setKcal] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [formTab, setFormTab] = useState<'recipes' | 'recent' | 'manual'>('manual');
  const [pickedRecipe, setPickedRecipe] = useState<any>(null);
  const [portions, setPortions] = useState(1);
  const savedLive = useQuery(api.savedRecipes.list) as any[] | undefined;
  const mineLive = useQuery(api.recipes.list) as any[] | undefined;
  const { data: savedCache } = useCachedList<any>('saved', savedLive);
  const { data: mineCache } = useCachedList<any>('mine', mineLive);
  const recipeOptions = useMemo(() => {
    const seen = new Set<string>();
    const all = [...(savedCache ?? []), ...(mineCache ?? [])];
    return all
      .filter((r) => {
        const key = String(r?.title ?? '').trim().toLowerCase();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 60);
  }, [savedCache, mineCache]);
  const openForm = () => {
    setPickedRecipe(null);
    setPortions(1);
    setFormTab(recipeOptions.length ? 'recipes' : recentFoods.length ? 'recent' : 'manual');
    setShowForm(true);
  };

  const profile = useNutritionProfile();
  const [showProfile, setShowProfile] = useState(false);
  const [ageT, setAgeT] = useState('');
  const [heightT, setHeightT] = useState('');
  const [weightT, setWeightT] = useState('');

  useEffect(() => {
    if (showProfile) {
      setAgeT(String(profile.age));
      setHeightT(String(profile.height));
      setWeightT(String(profile.weight));
    }
  }, [showProfile, profile.age, profile.height, profile.weight]);

  const updateProfile = (patch: Partial<NutritionProfile>) => {
    const updated = setNutritionProfile(patch);
    if (patch.weight !== undefined) {
      addWeightLocal(patch.weight);
      void addPendingOp('tracker.weight.add', { kg: patch.weight, at: Date.now() });
      if (getConnNow() !== 'offline') void flushPendingOps();
    }
    // Goal, body data and weight also go to the server, so a reinstall restores them.
    void saveNutritionProfileToAccount(updated);
  };

  const targets = computeTargets(profile);
  const kcalGoal = targets.budget;
  const proteinGoal = targets.protein;
  const carbsGoal = targets.carbs;
  const fatGoal = targets.fat;
  const activityLabel: Record<Activity, string> = { 1: t('ob.act1'), 2: t('ob.act2'), 3: t('ob.act3'), 4: t('ob.act4') };

  const all = useMemo(() => (entries ?? []) as any[], [entries]);
  const today = all.filter((e: any) => startOfDay(e.eatenAt) === startOfDay(Date.now()));
  const todayCal = today.reduce((s: number, e: any) => s + (e.calories ?? 0), 0);
  const todayProtein = roundN(today.reduce((s: number, e: any) => s + (e.protein ?? 0), 0));
  const todayCarbs = roundN(today.reduce((s: number, e: any) => s + (e.carbs ?? 0), 0));
  const todayFat = roundN(today.reduce((s: number, e: any) => s + (e.fat ?? 0), 0));

  const recentFoods = useMemo(() => {
    const cutoff = Date.now() - 14 * 86400000;
    const map = new Map<string, { title: string; calories: number | null; protein: number | null; carbs: number | null; fat: number | null; count: number; at: number }>();
    for (const e of all) {
      const title = String(e?.title ?? '').trim();
      if (!title || Number(e?.eatenAt) < cutoff) continue;
      const key = title.toLowerCase();
      const prev = map.get(key);
      if (prev) prev.count += 1;
      else
        map.set(key, {
          title,
          calories: e.calories ?? null,
          protein: e.protein ?? null,
          carbs: e.carbs ?? null,
          fat: e.fat ?? null,
          count: 1,
          at: Number(e.eatenAt) || 0,
        });
    }
    return [...map.values()].sort((a, b) => b.count - a.count || b.at - a.at).slice(0, 8);
  }, [all]);

  const [tab, setTab] = useState<'meals' | 'water' | 'barcode' | 'weight'>('meals');
  const tabKeys = ['meals', 'water', 'barcode', 'weight'] as const;
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const fade = useRef(new Animated.Value(1)).current;
  const rise = useRef(new Animated.Value(0)).current;
  const cardScale = useRef(new Animated.Value(1)).current;
  const calBar = useRef(new Animated.Value(0)).current;
  const [tabBarW, setTabBarW] = useState(0);
  const tabSlide = useRef(new Animated.Value(0)).current;
  const tabIdx = tabKeys.indexOf(tab);
  const SEG_GAP = 3;
  const segW = tabBarW > 0 ? (tabBarW - 8 - SEG_GAP * 3) / 4 : 0;
  useEffect(() => {
    if (!segW) return;
    Animated.spring(tabSlide, {
      toValue: tabIdx * (segW + SEG_GAP),
      damping: 20,
      stiffness: 210,
      mass: 0.75,
      useNativeDriver: true,
    }).start();
  }, [tabIdx, segW, tabSlide]);
  // Clean card entrance: fade + soft rise + tiny scale settle, no sideways slide.
  const enterPanel = (dir: number) => {
    fade.setValue(0);
    rise.setValue(dir >= 0 ? 14 : -10);
    cardScale.setValue(0.985);
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.spring(rise, { toValue: 0, damping: 22, stiffness: 210, mass: 0.8, useNativeDriver: true }),
      Animated.spring(cardScale, { toValue: 1, damping: 22, stiffness: 210, mass: 0.8, useNativeDriver: true }),
    ]).start();
  };
  const goTab = (next: 'meals' | 'water' | 'barcode' | 'weight', dir: number) => {
    if (next === tabRef.current) return;
    setTab(next);
    enterPanel(dir);
  };

  useEffect(() => {
    if (tab !== 'meals') return;
    calBar.setValue(0);
    Animated.timing(calBar, {
      toValue: pctOf(todayCal, kcalGoal) / 100,
      duration: 620,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, todayCal, kcalGoal]);

  useEffect(() => {
    const p = route?.params;
    if (!p) return;
    if (p.tab && ['meals', 'water', 'barcode', 'weight'].includes(p.tab)) {
      const next = p.tab as 'meals' | 'water' | 'barcode' | 'weight';
      if (next !== tabRef.current) {
        tabRef.current = next;
        setTab(next);
        enterPanel(1);
      }
    }
    if (p.openForm) openForm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.params?.nonce]);

  const proteinPct = pctOf(todayProtein, proteinGoal);
  const carbsPct = pctOf(todayCarbs, carbsGoal);
  const fatPct = pctOf(todayFat, fatGoal);
  const remaining = Math.max(0, Math.round((kcalGoal - todayCal) * 10) / 10);

  const submit = async () => {
    setError(null);
    if (!name.trim()) { setError(t('s.trackNeedName')); return; }
    const calories = parseNum(kcal);
    const gramsP = parseNum(protein);
    const gramsC = parseNum(carbs);
    const gramsF = parseNum(fat);
    if (calories === undefined && gramsP === undefined && gramsC === undefined && gramsF === undefined) {
      setError(t('s.trackNeedNutr'));
      return;
    }
    const payload = { title: name.trim(), calories: calories ?? null, protein: gramsP ?? null, carbs: gramsC ?? null, fat: gramsF ?? null };

    const tempId = newTempId('tmp');
    apply((prev: any[]) => [{ _id: tempId, ...payload, eatenAt: Date.now() }, ...prev]);
    setName(''); setKcal(''); setProtein(''); setCarbs(''); setFat(''); setShowForm(false);
    void (async () => {
      if (getConnNow() === 'offline') {
        await addPendingOp('tracker.log', payload);
        return;
      }
      try {
        const created: any = await logManual({ title: payload.title, calories, protein: gramsP, carbs: gramsC, fat: gramsF });
        await settleTempEntry('calorie', tempId, created?._id ?? created?.id);
      } catch {
        if (!isTempCancelled(tempId)) await addPendingOp('tracker.log', payload);
      }
    })();
  };

  const logRecipe = async (recipe: any, count: number) => {
    const scale = (value: any) => Math.round((Number(value) || 0) * count);
    const payload = {
      title: `${recipe.title} · ${count} ${tr2(count === 1 ? 'Portion' : 'Portionen', count === 1 ? 'portion' : 'portions', lang)}`,
      calories: scale(recipe.calories),
      protein: scale(recipe.protein),
      carbs: scale(recipe.carbs),
      fat: scale(recipe.fat),
    };
    const tempId = newTempId('tmp');
    apply((prev: any[]) => [{ _id: tempId, ...payload, eatenAt: Date.now() }, ...prev]);
    setShowForm(false);
    setPickedRecipe(null);
    setPortions(1);
    if (getConnNow() === 'offline') {
      await addPendingOp('tracker.log', payload);
      return;
    }
    try {
      const created: any = await logManual({
        title: payload.title,
        calories: payload.calories,
        protein: payload.protein,
        carbs: payload.carbs,
        fat: payload.fat,
      });
      await settleTempEntry('calorie', tempId, created?._id ?? created?.id);
    } catch {
      if (!isTempCancelled(tempId)) await addPendingOp('tracker.log', payload);
    }
  };

  const quickLog = async (food: { title: string; calories: number | null; protein: number | null; carbs: number | null; fat: number | null }) => {
    const payload = { title: food.title, calories: food.calories, protein: food.protein, carbs: food.carbs, fat: food.fat };
    const tempId = newTempId('tmp');
    apply((prev: any[]) => [{ _id: tempId, ...payload, eatenAt: Date.now() }, ...prev]);
    if (getConnNow() === 'offline') {
      await addPendingOp('tracker.log', payload);
      return;
    }
    try {
      const created: any = await logManual({
        title: payload.title,
        calories: payload.calories ?? undefined,
        protein: payload.protein ?? undefined,
        carbs: payload.carbs ?? undefined,
        fat: payload.fat ?? undefined,
      });
      await settleTempEntry('calorie', tempId, created?._id ?? created?.id);
    } catch {
      if (!isTempCancelled(tempId)) await addPendingOp('tracker.log', payload);
    }
  };

  const del = (id: any) => {
    if (String(id).startsWith('tmp-')) {
      // Still being saved: cancel the create request if it has not finished.
      cancelTempEntry(id);
      apply((prev: any[]) => prev.filter((e: any) => e._id !== id));
      return;
    }
    Alert.alert(t('s.trackRemoveT'), t('s.trackRemoveB'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('s.trackRemove'),
        style: 'destructive',
        onPress: () => {
          apply((prev: any[]) => prev.filter((e: any) => e._id !== id));
          const op = setJournalOp({ ns: 'calorie', key: `calorie:id:${id}`, kind: 'calorie-remove', id: String(id) });
          void (async () => {
            if (getConnNow() === 'offline') {
              await addPendingOp('tracker.remove', { id });
              return;
            }
            try {
              await removeEntry({ id });
              clearJournalOp(op);
            } catch {
              await addPendingOp('tracker.remove', { id });
            }
          })();
        },
      },
    ]);
  };

  return (
    <Page>
      <ScrollView ref={scrollRef} contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 0, paddingBottom: 96 + insets.bottom }} keyboardShouldPersistTaps="handled" onScroll={tabScrollHandler} scrollEventThrottle={16}>
        <PageHeader
            eyebrow={t('s.trackEyebrow')}
            title={t('tracker.title')}
            right={(
              <Pressable onPress={openForm} style={({ pressed }) => [{ borderRadius: 999, backgroundColor: readableText(colors.darkButton), paddingHorizontal: 13, paddingVertical: 9, opacity: pressed ? 0.85 : 1 }]}>
                <Text style={{ color: colors.darkButton, fontWeight: '800', fontSize: 13 }}>{t('tracker.logMeal')}</Text>
              </Pressable>
            )}
          >
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: 6 }}>
              <Text style={{ fontSize: 38, fontWeight: '900', letterSpacing: -1.4, color: readableText(colors.darkButton), fontVariant: ['tabular-nums'] }}>{remaining}</Text>
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: mutedOn(colors.darkButton, readableText(colors.darkButton), 0.85), paddingBottom: 7 }}>{t('common.kcal')}</Text>
              <View style={{ flex: 1 }} />
              <Pressable onPress={() => setShowProfile(true)} style={({ pressed }) => [{ borderRadius: 999, backgroundColor: rgbaHelper(readableText(colors.darkButton), 0.14), paddingHorizontal: 11, paddingVertical: 6, marginBottom: 4, opacity: pressed ? 0.8 : 1 }]}>
                <Text style={{ fontSize: 11.5, fontWeight: '800', color: colors.darkButtonText }}>{t('s.trackAdjust')}</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              {[
                { label: t('common.protein'), value: todayProtein, goal: proteinGoal, pct: proteinPct, color: colors.accent },
                { label: t('common.carbs'), value: todayCarbs, goal: carbsGoal, pct: carbsPct, color: colors.cyan },
                { label: t('common.fat'), value: todayFat, goal: fatGoal, pct: fatPct, color: colors.amber },
              ].map((m) => (
                <View key={m.label} style={{ flex: 1, borderRadius: 12, backgroundColor: rgbaHelper(readableText(colors.darkButton), 0.12), padding: 9 }}>
                  <Text numberOfLines={1} style={{ fontSize: 9, fontWeight: '900', letterSpacing: 0.2, textTransform: 'uppercase', color: mutedOn(colors.darkButton, readableText(colors.darkButton), 0.85) }}>{m.label}</Text>
                  <Text style={{ fontSize: 13.5, fontWeight: '800', color: readableText(colors.darkButton), marginTop: 2 }}>
                    {Math.round(m.value)}
                    <Text style={{ fontSize: 9.5, fontWeight: '600', color: mutedOn(colors.darkButton, readableText(colors.darkButton), 0.85) }}> / {m.goal} g</Text>
                  </Text>
                  <View style={{ height: 3, borderRadius: 2, backgroundColor: rgbaHelper(readableText(colors.darkButton), 0.18), marginTop: 6, overflow: 'hidden' }}>
                    <View style={{ height: 3, width: `${m.pct}%`, borderRadius: 2, backgroundColor: m.color }} />
                  </View>
                </View>
              ))}
            </View>
        </PageHeader>

        <View
          onLayout={(e) => {
            const w = Math.round(e.nativeEvent.layout.width);
            if (w > 0 && Math.abs(w - tabBarW) > 1) setTabBarW(w);
          }}
          accessibilityRole="tablist"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            borderRadius: 18,
            borderWidth: 1,
            borderColor: colors.cardBorder,
            backgroundColor: colors.surfaceMuted,
            padding: 4,
            marginBottom: 14,
          }}
        >
          {segW > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 4,
                bottom: 4,
                left: 4,
                width: segW,
                borderRadius: 14,
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: colors.cardBorder,
                shadowColor: '#000000',
                shadowOpacity: 0.1,
                shadowRadius: 8,
                shadowOffset: { width: 0, height: 3 },
                elevation: 3,
                transform: [{ translateX: tabSlide }],
              }}
            />
          ) : null}
          {([
            { key: 'meals' as const, label: tr2('Mahlzeiten', 'Meals', lang), Icon: Flame },
            { key: 'water' as const, label: t('x.water'), Icon: Droplets },
            { key: 'barcode' as const, label: 'Barcode', Icon: ScanLine },
            { key: 'weight' as const, label: tr2('Gewicht', 'Weight', lang), Icon: Scale },
          ]).map((entry) => {
            const active = tab === entry.key;
            return (
              <Pressable
                key={entry.key}
                onPress={() => goTab(entry.key, tabKeys.indexOf(entry.key) > tabKeys.indexOf(tab) ? 1 : -1)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  {
                    flex: 1,
                    marginHorizontal: SEG_GAP / 2,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    paddingVertical: 10,
                    borderRadius: 14,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <entry.Icon size={12} color={active ? colors.accentInk : colors.textSecondary} strokeWidth={active ? 2.6 : 2.2} />
                <Text numberOfLines={1} style={{ fontSize: 10.5, fontWeight: active ? '800' : '700', color: active ? colors.textPrimary : colors.textSecondary }}>
                  {entry.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Animated.View
          style={{
            opacity: fade,
            transform: [
              { translateY: rise },
              { scale: cardScale },
            ],
          }}
        >
          {tab === 'meals' ? (
            <GlassCard pad={20} radius={26}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ flex: 1, fontSize: 11, fontWeight: '900', letterSpacing: 0.8, textTransform: 'uppercase', color: colors.textSecondary }}>{t('tracker.today')}</Text>
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: colors.textPrimary, fontVariant: ['tabular-nums'] }}>{Math.round(todayCal)} / {kcalGoal} kcal</Text>
              </View>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.surfaceMuted, marginTop: 10, overflow: 'hidden' }}>
                <Animated.View
                  style={{
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: colors.accent,
                    width: calBar.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
                  }}
                />
              </View>

              <View style={{ flex: 1, marginTop: 6 }}>
                {today.length === 0 ? (
                  <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 30 }}>
                    <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                      <Flame size={24} color={colors.accentInk} strokeWidth={2.1} />
                    </View>
                    <Text style={{ fontSize: 14.5, fontWeight: '700', color: colors.textSecondary, marginTop: 12 }}>{t('tracker.noMeals')}</Text>
                  </View>
                ) : (
                  today.map((item: any, i: number) => (
                    <View key={item._id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderBottomWidth: i === today.length - 1 ? 0 : 1, borderBottomColor: colors.cardBorder }}>
                      <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', marginRight: 10 }}>
                        <Flame size={15} color={colors.accentInk} strokeWidth={2.2} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '700', color: colors.textPrimary }}>{item.title}</Text>
                        <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>
                          {new Date(item.eatenAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          {item.protein != null ? ` · P ${roundN(item.protein)}g` : ''}
                          {item.carbs != null ? ` · C ${roundN(item.carbs)}g` : ''}
                          {item.fat != null ? ` · F ${roundN(item.fat)}g` : ''}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 15, color: colors.accentInk, fontWeight: '800', marginRight: 10, fontVariant: ['tabular-nums'] }}>{Math.round(Number(item.calories) || 0)} kcal</Text>
                      <Pressable onPress={() => del(item._id)} hitSlop={8}>
                        <Trash2 size={16} color={colors.rose} strokeWidth={2} />
                      </Pressable>
                    </View>
                  ))
                )}
              </View>

              <AppButton label={t('tracker.logMeal')} variant="dark" icon={<Plus size={16} color={colors.darkButtonText} />} onPress={openForm} style={{ marginTop: 8 }} />
            </GlassCard>
          ) : null}

          <View style={{ display: tab === 'meals' ? 'none' : 'flex' }}>
            <TrackerPanel
              mode={tab === 'barcode' ? 'food' : tab === 'weight' ? 'weight' : 'water'}
              onLocalLog={(payload: any) => {
                const tempId = newTempId('tmp');
                apply((prev: any[]) => [{ _id: tempId, ...payload, eatenAt: Date.now() }, ...prev]);
                return tempId;
              }}
            />
          </View>
        </Animated.View>

        <Modal visible={showProfile} transparent animationType="slide" onRequestClose={() => setShowProfile(false)} statusBarTranslucent>
          <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlayStrong }}>
            <Pressable style={{ flex: 1 }} onPress={() => setShowProfile(false)} />
            <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26, maxHeight: '88%' }}>
              <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={{ flex: 1, fontFamily: fonts.display, fontSize: 20, fontWeight: '800', color: colors.textPrimary }}>{t('s.trackProfile')}</Text>
                  <Pressable onPress={() => setShowProfile(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.close')}>
                    <X size={20} color={colors.textSecondary} />
                  </Pressable>
                </View>
                <Text style={{ fontSize: 11, color: colors.textSecondary, marginBottom: 10 }}>{t('s.trackProfileSub')}</Text>
            <Text style={{ fontSize: 11, color: colors.textSecondary, marginBottom: 10 }}>{t('s.trackFormula')}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <TextField label={t('s.trackAge')} value={ageT} onChangeText={setAgeT} onBlur={() => { const n = parseNum(ageT); if (n !== undefined && n > 0 && n < 150) updateProfile({ age: n }); }} keyboardType="number-pad" />
              </View>
              <View style={{ flex: 1 }}>
                <TextField label={t('s.trackHeight')} value={heightT} onChangeText={setHeightT} onBlur={() => { const n = parseNum(heightT); if (n !== undefined && n > 0 && n < 250) updateProfile({ height: n }); }} keyboardType="number-pad" />
              </View>
              <View style={{ flex: 1 }}>
                <TextField label={t('s.trackWeightKg')} value={weightT} onChangeText={setWeightT} onBlur={() => { const n = parseNum(weightT); if (n !== undefined && n > 0 && n < 300) updateProfile({ weight: n }); }} keyboardType="decimal-pad" />
              </View>
            </View>

            <Text style={tinyLabel}>{t('ob.sexTitle')}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['male', 'female'] as Sex[]).map((s) => (
                <Pressable key={s} onPress={() => updateProfile({ sex: s })} style={({ pressed }) => [{ flex: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center', borderWidth: 1, borderColor: profile.sex === s ? colors.accent : colors.cardBorder, backgroundColor: profile.sex === s ? colors.accentSoft : colors.card, opacity: pressed ? 0.8 : 1 }]}>
                  <Text style={{ fontSize: 13, fontWeight: profile.sex === s ? '800' : '600', color: profile.sex === s ? colors.accentInk : colors.textPrimary }}>{s === 'male' ? t('s.trackMale') : t('s.trackFemale')}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={tinyLabel}>{t('s.trackActivity')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {([1, 2, 3, 4] as Activity[]).map((a) => (
                <Pressable key={a} onPress={() => updateProfile({ activity: a })} style={({ pressed }) => [{ paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: profile.activity === a ? colors.accent : colors.cardBorder, backgroundColor: profile.activity === a ? colors.accentSoft : colors.card, opacity: pressed ? 0.8 : 1 }]}>
                  <Text style={{ fontSize: 12, fontWeight: profile.activity === a ? '800' : '600', color: profile.activity === a ? colors.accentInk : colors.textPrimary }}>{activityLabel[a]}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={tinyLabel}>{t('s.trackGoal')}</Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {(['cut', 'maintain', 'bulk'] as GoalTag[]).map((g) => (
                <Pressable key={g} onPress={() => updateProfile({ goal: g })} style={({ pressed }) => [{ flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: profile.goal === g ? colors.accent : colors.cardBorder, backgroundColor: profile.goal === g ? colors.accentSoft : colors.card, opacity: pressed ? 0.8 : 1 }]}>
                  <Text style={{ fontSize: 12.5, fontWeight: profile.goal === g ? '800' : '600', color: profile.goal === g ? colors.accentInk : colors.textPrimary }}>
                    {g === 'cut' ? t('onb.lose') : g === 'bulk' ? t('onb.gain') : t('onb.keep')}
                  </Text>
                </Pressable>
              ))}
            </View>
                <AppButton label={t('common.done')} variant="dark" style={{ marginTop: 16 }} onPress={() => setShowProfile(false)} />
              </ScrollView>
            </View>
          </View>
        </Modal>

        <Modal
          visible={showForm && isFocused}
          transparent
          animationType="fade"
          onRequestClose={() => setShowForm(false)}
          statusBarTranslucent
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={{ flex: 1, backgroundColor: colors.overlayStrong }}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : undefined}
          >
            <View style={{ flex: 1, backgroundColor: colors.overlayStrong, justifyContent: 'center', paddingHorizontal: 20 }}>
              <Pressable style={{ flex: 1 }} onPress={() => setShowForm(false)} />
              <View style={{ backgroundColor: colors.bg, borderRadius: 24, maxHeight: '85%', width: '100%' }}>
                <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <Text style={{ flex: 1, fontFamily: fonts.display, fontSize: 20, fontWeight: '800', color: colors.textPrimary, textAlign: 'center' }}>{t('tracker.logMeal')}</Text>
                  <Pressable onPress={() => setShowForm(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.close')}>
                    <X size={20} color={colors.textSecondary} />
                  </Pressable>
                </View>

                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                  {[
                    { key: 'recipes' as const, label: tr2('Aus Rezepten', 'From recipes', lang) },
                    { key: 'recent' as const, label: tr2('Zuletzt', 'Recent', lang) },
                    { key: 'manual' as const, label: tr2('Manuell', 'Manual', lang) },
                  ].map((tab) => {
                    const active = formTab === tab.key;
                    return (
                      <Pressable
                        key={tab.key}
                        onPress={() => { setPickedRecipe(null); setFormTab(tab.key); }}
                        style={({ pressed }) => [{
                          flex: 1, borderRadius: 999, paddingVertical: 9, alignItems: 'center',
                          borderWidth: 1, borderColor: active ? colors.accent : colors.cardBorder,
                          backgroundColor: active ? colors.accentSoft : colors.card, opacity: pressed ? 0.85 : 1,
                        }]}
                      >
                        <Text style={{ fontSize: 13, fontWeight: '800', color: active ? colors.accentInk : colors.textPrimary }}>{tab.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                {formTab === 'recipes' ? (
                  pickedRecipe ? (
                    <View>
                      <Text style={{ fontSize: 16, fontWeight: '800', color: colors.textPrimary }}>{pickedRecipe.title}</Text>
                      <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 3 }}>
                        {Math.round(Number(pickedRecipe.calories) || 0)} kcal {tr2('pro Portion', 'per portion', lang)}
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 }}>
                        <Pressable onPress={() => setPortions((v) => Math.max(1, v - 1))} style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted }}>
                          <Text style={{ fontSize: 20, fontWeight: '800', color: colors.textPrimary }}>-</Text>
                        </Pressable>
                        <Text style={{ minWidth: 90, textAlign: 'center', fontSize: 15, fontWeight: '800', color: colors.textPrimary }}>
                          {portions} {tr2(portions === 1 ? 'Portion' : 'Portionen', portions === 1 ? 'portion' : 'portions', lang)}
                        </Text>
                        <Pressable onPress={() => setPortions((v) => Math.min(12, v + 1))} style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted }}>
                          <Text style={{ fontSize: 20, fontWeight: '800', color: colors.textPrimary }}>+</Text>
                        </Pressable>
                        <Text style={{ flex: 1, textAlign: 'right', fontSize: 14, fontWeight: '800', color: colors.accentInk }}>
                          {Math.round((Number(pickedRecipe.calories) || 0) * portions)} kcal
                        </Text>
                      </View>
                      <AppButton label={tr2('Eintragen', 'Add to tracker', lang)} variant="dark" onPress={() => void logRecipe(pickedRecipe, portions)} style={{ marginTop: 16 }} />
                    </View>
                  ) : (
                    <View>
                      {recipeOptions.length ? recipeOptions.map((recipe: any, i: number) => (
                        <Pressable
                          key={`${recipe.title}-${i}`}
                          onPress={() => { setPickedRecipe(recipe); setPortions(1); }}
                          style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.cardBorder, opacity: pressed ? 0.7 : 1 }]}
                        >
                          <View style={{ flex: 1 }}>
                            <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '700', color: colors.textPrimary }}>{recipe.title}</Text>
                            <Text style={{ fontSize: 11.5, color: colors.textSecondary, marginTop: 2 }}>
                              {Math.round(Number(recipe.calories) || 0)} kcal {tr2('pro Portion', 'per portion', lang)}
                            </Text>
                          </View>
                          <Plus size={16} color={colors.accentInk} />
                        </Pressable>
                      )) : (
                        <Text style={{ fontSize: 13, color: colors.textSecondary, paddingVertical: 8 }}>
                          {tr2('Noch keine gespeicherten Rezepte. Nutze Manuell.', 'No saved recipes yet. Use Manual.', lang)}
                        </Text>
                      )}
                    </View>
                  )
                ) : formTab === 'recent' ? (
                  <View>
                    {recentFoods.length ? recentFoods.map((food) => (
                      <Pressable
                        key={food.title}
                        onPress={() => {
                          setShowForm(false);
                          void quickLog(food);
                        }}
                        style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.cardBorder, opacity: pressed ? 0.7 : 1 }]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '700', color: colors.textPrimary }}>{food.title}</Text>
                          <Text style={{ fontSize: 11.5, color: colors.textSecondary, marginTop: 2 }}>
                            {food.calories ?? 0} kcal{food.protein != null ? ` · P ${Math.round(food.protein)}g` : ''}
                          </Text>
                        </View>
                        <Plus size={16} color={colors.accentInk} />
                      </Pressable>
                    )) : (
                      <Text style={{ fontSize: 13, color: colors.textSecondary, paddingVertical: 8 }}>
                        {tr2('Noch nichts eingetragen. Nutze Rezepte oder Manuell.', 'Nothing logged yet. Use Recipes or Manual.', lang)}
                      </Text>
                    )}
                  </View>
                ) : (
                  <>
                    <TextField label={t('tracker.mealName')} value={name} onChangeText={setName} placeholder={t('s.trackExample')} />
                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                      <View style={{ flex: 1 }}><TextField label={t('common.kcal')} value={kcal} onChangeText={setKcal} keyboardType="number-pad" placeholder="650" /></View>
                      <View style={{ flex: 1 }}><TextField label={`${t('common.protein')} (g)`} value={protein} onChangeText={setProtein} keyboardType="number-pad" placeholder="28" /></View>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                      <View style={{ flex: 1 }}><TextField label={`${t('common.carbs')} (g)`} value={carbs} onChangeText={setCarbs} keyboardType="number-pad" placeholder="55" /></View>
                      <View style={{ flex: 1 }}><TextField label={`${t('common.fat')} (g)`} value={fat} onChangeText={setFat} keyboardType="number-pad" placeholder="18" /></View>
                    </View>
                    {error ? <Text style={{ color: colors.rose, fontSize: 13, marginTop: 10, marginBottom: 6 }}>{error}</Text> : null}
                    <AppButton label={t('tracker.logMeal')} variant="dark" onPress={submit} style={{ marginTop: 8 }} />
                  </>
                )}
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      </ScrollView>
    </Page>
  );
}

function buildTinyLabel() {
  return {
    fontSize: 11, fontWeight: '700' as const, color: colors.textSecondary,
    textTransform: 'uppercase' as const, letterSpacing: 0.8,
    marginTop: 16, marginBottom: 6,
  };
}
let tinyLabel = buildTinyLabel();
subscribeTheme(() => { tinyLabel = buildTinyLabel(); });

