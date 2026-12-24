import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Animated, Easing, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Camera, Droplets, Minus, Scale, ScanLine, Search, TrendingDown, TrendingUp } from 'lucide-react-native';
import { markReviewAction } from '../lib/review';
import { useMutation, useQuery } from '../lib/convex-auth';
import { api } from '../lib/api';
import { colors } from '../theme';
import { GlassCard } from './ui';
import { Collapsible } from './Collapsible';
import { useTranslation } from '../lib/i18n';
import { localeFor, tr2 } from '../lib/hardcoded-l10n';
import { searchFoods, productByBarcode, scaleToPortion, type FoodHit } from '../lib/foodFacts';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { subscribePendingBarcode, takePendingBarcode } from '../lib/scan-bus';
import { FoodPortionSheet } from './FoodPortionSheet';
import { Popup } from './Popup';
import { tutorialAction, useTutorialTarget } from '../lib/tutorial';
import { BARCODE_L10N, TRACKER_L10N, pick } from '../lib/l10n';
import { addPendingOp, getConnNow } from '../lib/offline';
import { useLocalPrefs } from '../lib/local-prefs';
import { computeTargets, setNutritionProfile, useNutritionProfile } from '../lib/nutrition-profile';
import { saveNutritionProfileToAccount } from '../lib/account-sync';
import { isTempCancelled, settleTempEntry } from '../lib/temp-entries';
import {
  addWaterLocal,
  addWeightLocal,
  getWaterLocal,
  getWeightsLocal,
  hydrateTrackerLocal,
  subscribeTrackerLocal,
  undoWaterLocal,
  waterConfirmAdd,
  waterConfirmRemove,
  waterServerTotal,
  weightMarkSynced,
  weightsServerList,
} from '../lib/tracker-local';

export function TrackerExtras({ onLocalLog, mode }: { onLocalLog?: (payload: any) => string | void; mode?: 'food' | 'water' | 'weight' } = {}) {
  const localPrefs = useLocalPrefs();
  const { t, lang } = useTranslation();
  const logManual = useMutation(api.calorieEntries.logManual);
  

  const addWaterServer = useMutation(api.tracker.addWater);
  const removeWaterServer = useMutation(api.tracker.removeWater);
  const addWeightServer = useMutation(api.tracker.addWeight);
  const waterLocal = useSyncExternalStore(subscribeTrackerLocal, getWaterLocal, getWaterLocal);
  const weightLocal = useSyncExternalStore(subscribeTrackerLocal, getWeightsLocal, getWeightsLocal);

  // Cached queries: no new request on every tab switch, and fresh data after a change.
  const waterTodayQuery = useQuery(api.tracker.waterToday as any);
  const weightsQuery = useQuery(api.tracker.weights as any);

  useEffect(() => {
    void hydrateTrackerLocal();
  }, []);

  useEffect(() => {
    if (!waterTodayQuery || typeof waterTodayQuery !== 'object') return;
    const amounts = Array.isArray((waterTodayQuery as any).amounts)
      ? ((waterTodayQuery as any).amounts as number[])
      : undefined;
    waterServerTotal(Number((waterTodayQuery as any).totalMl ?? 0), amounts);
  }, [waterTodayQuery]);

  useEffect(() => {
    if (Array.isArray(weightsQuery)) weightsServerList(weightsQuery as any);
  }, [weightsQuery]);

  

  const onScannedRef = useRef<((code: string) => void) | null>(null);
  useEffect(() => {
    const code = takePendingBarcode();
    if (code) onScannedRef.current?.(code);
    return subscribePendingBarcode((next) => onScannedRef.current?.(next));
  }, []);

  
  
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({ food: false, water: false, weight: false });
  const toggleSection = (key: string) => setOpenSections((s) => ({ ...s, [key]: !s[key] }));

  // One source of truth for goal and weight: the nutrition profile that also
  // drives the tracker targets. Tapping a suggestion changes exactly this.
  const nutrition = useNutritionProfile();
  const bodyWeight = nutrition.weight;
  const goal: 'lose' | 'keep' | 'gain' = nutrition.goal === 'cut' ? 'lose' : nutrition.goal === 'bulk' ? 'gain' : 'keep';
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<FoodHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [barcode, setBarcode] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  
  const [pending, setPending] = useState<FoodHit | null>(null);
  
  const [popup, setPopup] = useState<{ title: string; body?: string } | null>(null);
  const [kgInput, setKgInput] = useState('');
  const [kgBusy, setKgBusy] = useState(false);
  
  const barcodeTarget = useTutorialTarget('tut-barcode');

  const savedWaterGoal = Number(localPrefs.waterGoalMl ?? 0);
  const waterGoalMl = savedWaterGoal > 0 ? Math.round(savedWaterGoal) : Math.round((bodyWeight * 35) / 100) * 100;
  const totalMl = waterLocal.totalMl;
  const waterPct = waterGoalMl ? Math.min(100, Math.round((totalMl / waterGoalMl) * 100)) : 0;

  // Water card: the litres count smoothly and the bucket fills with a soft
  // spring. Each + button just asks for more water; the visual follows.
  const [displayMl, setDisplayMl] = useState(totalMl);
  const mlAnim = useRef(new Animated.Value(totalMl)).current;
  const liquid = useRef(new Animated.Value(waterPct / 100)).current;
  const waterPop = useRef(new Animated.Value(1)).current;
  const lastMl = useRef(totalMl);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const id = mlAnim.addListener(({ value }) => setDisplayMl(Math.round(value)));
    return () => mlAnim.removeListener(id);
  }, [mlAnim]);
  useEffect(() => {
    const from = lastMl.current;
    lastMl.current = totalMl;
    // Web: no per-frame JS tween or React re-render storm while drinking;
    // the numbers and the fill jump straight to the new value.
    if (Platform.OS === 'web') {
      mlAnim.stopAnimation();
      mlAnim.setValue(totalMl);
      liquid.setValue(waterPct / 100);
      setDisplayMl(totalMl);
      return;
    }
    mlAnim.stopAnimation();
    mlAnim.setValue(from);
    Animated.timing(mlAnim, { toValue: totalMl, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    Animated.spring(liquid, { toValue: waterPct / 100, damping: 15, stiffness: 120, mass: 0.9, useNativeDriver: false }).start();
    if (from !== totalMl) {
      waterPop.setValue(0.92);
      Animated.spring(waterPop, { toValue: 1, damping: 10, stiffness: 260, mass: 0.6, useNativeDriver: true }).start();
    }
  }, [totalMl, waterPct, mlAnim, liquid, waterPop]);

  
  // Water changes run one after another, so the server deletes the same entry
  // that the local minus button removed (fast plus/minus taps stay in order).
  const waterQueue = useRef<Promise<void>>(Promise.resolve());
  const queueWater = (task: () => Promise<void>) => {
    waterQueue.current = waterQueue.current.then(task, task);
    return waterQueue.current;
  };

  const addWater = (ml: number) => {
    addWaterLocal(ml);
    void queueWater(async () => {
      if (getConnNow() === 'offline') {
        await addPendingOp('tracker.water.add', { ml });
        return;
      }
      try {
        await addWaterServer({ ml });
        waterConfirmAdd(ml);
      } catch {
        await addPendingOp('tracker.water.add', { ml });
      }
    });
  };

  const undoWater = () => {
    const amount = undoWaterLocal();
    if (!amount) return;
    void queueWater(async () => {
      if (getConnNow() === 'offline') {
        await addPendingOp('tracker.water.undo', { ml: amount });
        return;
      }
      try {
        await removeWaterServer({});
        waterConfirmRemove(amount);
      } catch {
        await addPendingOp('tracker.water.undo', { ml: amount });
      }
    });
  };

  
  const trend = useMemo(() => {
    const rows = weightLocal
      .map((w) => ({ kg: Number(w.kg), at: Number(w.at ?? 0) }))
      .filter((w) => Number.isFinite(w.kg))
      .sort((a, b) => a.at - b.at);
    if (rows.length < 2) return null;
    const cutoff = Date.now() - 14 * 86400000;
    const recent = rows.filter((r) => r.at >= cutoff);
    const base = recent[0] ?? rows[0];
    const last = rows[rows.length - 1];
    const delta = Math.round((last.kg - base.kg) * 10) / 10;
    const weeks = Math.max(1, Math.round((Date.now() - base.at) / (7 * 86400000)));
    return { last: last.kg, delta, weeks, points: rows.slice(-14) };
  }, [weightLocal]);

  // Weight bars grow one after another from the baseline.
  const barVals = useRef(Array.from({ length: 14 }, () => new Animated.Value(0))).current;
  const suggestion = useMemo<'lose' | 'keep' | 'gain' | null>(() => {
    if (!trend) return null;
    const perWeek = trend.delta / Math.max(1, trend.weeks);
    if (goal === 'lose') {
      // Weight rises or drops far too fast for a cut: hold instead.
      if (perWeek > 0.2 || perWeek < -1.2) return 'keep';
      return null;
    }
    if (goal === 'gain') {
      if (perWeek < -0.2 || perWeek > 1.0) return 'keep';
      return null;
    }
    if (perWeek > 0.5) return 'lose';
    if (perWeek < -0.5) return 'gain';
    return null;
  }, [trend, goal]);

  const suggestedTag = suggestion === 'lose' ? 'cut' : suggestion === 'gain' ? 'bulk' : 'maintain';
  const suggestedTargets = useMemo(
    () => (suggestion && trend ? computeTargets({ ...nutrition, goal: suggestedTag, weight: trend.last }) : null),
    [suggestion, trend, nutrition, suggestedTag],
  );

  useEffect(() => {
    barVals.forEach((v) => v.stopAnimation());
    if (!trend) return;
    // Web: show the bars without 14 staggered JS height animations.
    if (Platform.OS === 'web') {
      barVals.forEach((v) => v.setValue(1));
      return;
    }
    barVals.forEach((v) => v.setValue(0));
    Animated.stagger(
      26,
      trend.points.map((_: any, i: number) =>
        Animated.timing(barVals[i], { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
      ),
    ).start();
  }, [trend, barVals]);

  const goalWord = (g: string) => t(g === 'lose' ? 'onb.lose' : g === 'gain' ? 'onb.gain' : 'onb.keep');

  
  const applySuggestion = async () => {
    if (!suggestion || !trend) return;
    const nextWeight = Math.round(trend.last * 10) / 10;
    // Recalculate targets from the latest weight and the new goal. Every
    // subscriber (tracker header, dashboard, AI Chef, water goal) updates.
    const updated = setNutritionProfile({
      goal: suggestion === 'lose' ? 'cut' : suggestion === 'gain' ? 'bulk' : 'maintain',
      weight: nextWeight,
    });
    const nextTargets = computeTargets(updated);
    // Same writer as every other profile edit: stores goal and weight on the
    // phone and queues the server copy.
    await saveNutritionProfileToAccount(updated);
    setPopup({
      title: pick(lang, TRACKER_L10N.goalAdjustedTitle),
      body: `${goalWord(suggestion)} · ${nextTargets.budget} kcal ${tr2('pro Tag', 'per day', lang)} · ${nextTargets.protein} g ${tr2('Protein', 'protein', lang)} · ${nextTargets.carbs} g ${tr2('Kohlenhydrate', 'carbs', lang)} · ${nextTargets.fat} g ${tr2('Fett', 'fat', lang)}`,
    });
  };

  

  const saveWeight = async () => {
    const kg = Number(kgInput.replace(',', '.'));
    if (!Number.isFinite(kg) || kg < 20 || kg > 400) {
      setPopup({ title: pick(lang, TRACKER_L10N.weightTitle), body: pick(lang, TRACKER_L10N.weightInvalid) });
      return;
    }
    const entry = addWeightLocal(kg);
    setKgInput('');
    setPopup({ title: pick(lang, TRACKER_L10N.weightTitle), body: pick(lang, TRACKER_L10N.weightSaved) });
    if (getConnNow() === 'offline') {
      await addPendingOp('tracker.weight.add', { kg: entry.kg, at: entry.at });
      return;
    }
    setKgBusy(true);
    try {
      await addWeightServer({ weightKg: entry.kg, at: entry.at });
      weightMarkSynced(entry.id);
    } catch {
      await addPendingOp('tracker.weight.add', { kg: entry.kg, at: entry.at });
    } finally {
      setKgBusy(false);
    }
  };

  const runSearch = async () => {
    setSearching(true);
    try {
      setHits(await searchFoods(query));
    } finally {
      setSearching(false);
    }
  };

  const runBarcode = async () => {
    setSearching(true);
    try {
      const hit = await productByBarcode(barcode);
      setHits(hit ? [hit] : []);
      if (hit?.name) setQuery(hit.name);
      if (!hit) setPopup({ title: pick(lang, BARCODE_L10N.noCodeTitle), body: pick(lang, BARCODE_L10N.notInDatabase) });
      if (hit) { setPending(hit); markReviewAction('barcode'); }
    } finally {
      setSearching(false);
    }
  };

  
  const onScanned = async (code: string) => {
    setBarcode(code);
    setSearching(true);
    try {
      const hit = await productByBarcode(code);
      if (!hit) {
        setPopup({ title: pick(lang, BARCODE_L10N.noCodeTitle), body: pick(lang, BARCODE_L10N.notInDatabase) });
        return;
      }
      setHits([hit]);
      if (hit.name) setQuery(hit.name);
      setPending(hit);
      markReviewAction('barcode');
    } finally {
      setSearching(false);
    }
  };
  
  onScannedRef.current = onScanned;

  

  const confirmPortion = async (hit: FoodHit, grams: number) => {
    const scaled = scaleToPortion(hit, grams);
    const payload = {
      title: `${hit.brand ? `${hit.name} (${hit.brand})` : hit.name} · ${grams} g`,
      calories: scaled.calories,
      protein: scaled.protein,
      carbs: scaled.carbs,
      fat: scaled.fat,
    };
    const tempId = onLocalLog?.(payload);
    setPending(null);
    setHits([]);
    setQuery('');
    setBarcode('');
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
      await settleTempEntry('calorie', typeof tempId === 'string' ? tempId : null, created?._id ?? created?.id);
    } catch {
      if (typeof tempId !== 'string' || !isTempCancelled(tempId)) await addPendingOp('tracker.log', payload);
    }
  };

  return (
    <>
      {!mode ? (
        <Collapsible bare title={pick(lang, TRACKER_L10N.scanCardTitle)} open={openSections.food} onToggle={() => toggleSection('food')} />
      ) : null}
      <GlassCard visible={!mode ? openSections.food : mode === 'food'} pad={mode === 'food' ? 18 : 16} radius={mode === 'food' ? 26 : 20}>
        {mode === 'food' ? (
          <Pressable
            onPress={() => {
              tutorialAction('tut-barcode');
              setScannerOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={pick(lang, BARCODE_L10N.scanTitle)}
            style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, borderRadius: 18, paddingVertical: 18, backgroundColor: colors.darkButton, marginBottom: 14, opacity: pressed ? 0.85 : 1 }]}
          >
            <Camera size={19} color={colors.darkButtonText} strokeWidth={2.4} />
            <Text style={{ color: colors.darkButtonText, fontWeight: '800', fontSize: 15 }}>{pick(lang, BARCODE_L10N.scanTitle)}</Text>
          </Pressable>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 12, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card, paddingHorizontal: 10 }}>
            <Search size={15} color={colors.textSecondary} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t('x.searchHint')}
              placeholderTextColor={colors.textSecondary}
              style={[{ flex: 1, paddingVertical: 9, color: colors.textPrimary }, { backgroundColor: 'transparent' }]}/>
          </View>
          <Pressable
            onPress={() => void runSearch()}
            style={{ height: 38, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.darkButton, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ color: colors.darkButtonText, fontWeight: '800', fontSize: 12 }}>{t('common.search')}</Text>
          </Pressable>
        </View>

        <View ref={barcodeTarget.ref as any} collapsable={false} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 12, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card, paddingHorizontal: 10 }}>
            <ScanLine size={15} color={colors.textSecondary} />
            <TextInput
              value={barcode}
              onChangeText={setBarcode}
              keyboardType="number-pad"
              placeholder={t('x.barcode')}
              placeholderTextColor={colors.textSecondary}
              style={[{ flex: 1, paddingVertical: 9, color: colors.textPrimary }, { backgroundColor: 'transparent' }]}/>
          </View>
          <Pressable
            onPress={() => {
              tutorialAction('tut-barcode');
              setScannerOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={pick(lang, BARCODE_L10N.scanTitle)}
            style={({ pressed }) => [{ height: 38, width: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, opacity: pressed ? 0.85 : 1 }]}
          >
            <Camera size={17} color={colors.accentText} strokeWidth={2.4} />
          </Pressable>
          <Pressable
            onPress={() => {
              tutorialAction('tut-barcode');
              void runBarcode();
            }}
            style={{ height: 38, paddingHorizontal: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card }}
          >
            <Text style={{ color: colors.textPrimary, fontWeight: '800', fontSize: 12 }}>{t('x.barcode')}</Text>
          </Pressable>
        </View>

        {searching ? <ActivityIndicator style={{ marginTop: 12 }} color={colors.accentInk} /> : null}

        {!searching && hits.length ? (
          <View style={{ marginTop: 12, gap: 8 }}>
            {hits.slice(0, 6).map((hit) => (
              <View
                key={`${hit.code}-${hit.name}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card, padding: 10 }}
              >
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={2} style={{ fontSize: 13.5, fontWeight: '700', color: colors.textPrimary }}>
                    {hit.name}
                  </Text>
                  <Text style={{ fontSize: 11.5, color: colors.textSecondary, marginTop: 2 }}>
                    {hit.kcal ?? '-'} kcal · {hit.protein ?? '-'}P {hit.carbs ?? '-'}C {hit.fat ?? '-'}F · {t('x.per100g')}
                  </Text>
                </View>
                <Pressable onPress={() => setPending(hit)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: colors.accentSoft }}>
                  <Text style={{ color: colors.accentInk, fontWeight: '800', fontSize: 12 }}>{t('x.logIt')}</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}

        {!searching && !hits.length && (query.length > 2 || barcode.length > 5) ? (
          <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 10 }}>{t('x.noResults')}</Text>
        ) : null}
      </GlassCard>

      {!mode ? (
        <Collapsible bare title={t('x.water')} open={openSections.water} onToggle={() => toggleSection('water')} />
      ) : null}
      <GlassCard visible={!mode ? openSections.water : mode === 'water'} pad={mode === 'water' ? 20 : 16} radius={mode === 'water' ? 26 : 20}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: rgbaCyan(0.16), alignItems: 'center', justifyContent: 'center' }}>
            <Droplets size={17} color={colors.cyan} strokeWidth={2.3} />
          </View>
          <Text style={{ flex: 1, fontSize: 11, fontWeight: '900', letterSpacing: 0.8, textTransform: 'uppercase', color: colors.textSecondary }}>{t('x.water')}</Text>
          <Pressable
            onPress={undoWater}
            accessibilityRole="button"
            accessibilityLabel={tr2('Letztes Wasser entfernen', 'Remove last water', lang)}
            style={({ pressed }) => [{
              width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surfaceMuted,
              alignItems: 'center', justifyContent: 'center', opacity: totalMl <= 0 ? 0.4 : pressed ? 0.65 : 1,
              transform: pressed ? [{ scale: 0.94 }] : undefined,
            }]}
          >
            <Minus size={15} color={colors.textPrimary} />
          </Pressable>
        </View>

        <Animated.View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: 12, transform: [{ scale: waterPop }] }}>
          <Text style={{ fontSize: 54, lineHeight: 58, fontWeight: '900', letterSpacing: -2, color: colors.textPrimary, fontVariant: ['tabular-nums'] }}>
            {(displayMl / 1000).toFixed(2)}
          </Text>
          <Text style={{ fontSize: 15, fontWeight: '800', color: colors.textSecondary, paddingBottom: 10 }}>L</Text>
          <View style={{ flex: 1 }} />
          <View style={{ borderRadius: 999, backgroundColor: rgbaCyan(0.16), paddingHorizontal: 10, paddingVertical: 5, marginBottom: 7 }}>
            <Text style={{ fontSize: 12.5, fontWeight: '800', color: colors.cyan, fontVariant: ['tabular-nums'] }}>
              {waterGoalMl ? Math.min(100, Math.round((displayMl / waterGoalMl) * 100)) : 0}%
            </Text>
          </View>
        </Animated.View>
        <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textSecondary, marginTop: 2 }}>
          {tr2('Tagesziel', 'Daily goal', lang)} {(waterGoalMl / 1000).toFixed(1)} L
        </Text>

        {/* Water bucket: fills softly to the current level. */}
        <View style={{ height: 126, borderRadius: 20, backgroundColor: colors.surfaceMuted, marginTop: 14, overflow: 'hidden', borderWidth: 1, borderColor: colors.cardBorder }}>
          <Animated.View
            style={{
              position: 'absolute', left: 0, right: 0, bottom: 0,
              height: liquid.interpolate({ inputRange: [0, 1], outputRange: [0, 126], extrapolate: 'clamp' }),
              backgroundColor: colors.cyan,
              opacity: 0.94,
            }}
          >
            <View style={{ height: 5, backgroundColor: 'rgba(255,255,255,0.32)' }} />
          </Animated.View>
          {[25, 50, 75].map((p) => (
            <View
              key={p}
              pointerEvents="none"
              style={{ position: 'absolute', left: 12, right: 12, bottom: (126 * p) / 100, height: 1, backgroundColor: 'rgba(120,120,120,0.16)' }}
            />
          ))}
          {[0, 1, 2].map((i) => (
            <View
              key={i}
              pointerEvents="none"
              style={{ position: 'absolute', right: 12, bottom: 10 + i * 34, width: 8, height: 8, borderRadius: 4, backgroundColor: (waterGoalMl ? (displayMl / waterGoalMl) * 100 : 0) > i * 33 ? 'rgba(255,255,255,0.8)' : 'rgba(120,120,120,0.18)' }}
            />
          ))}
        </View>

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
          {[250, 500, 750].map((ml) => (
            <Pressable
              key={ml}
              onPress={() => addWater(ml)}
              accessibilityRole="button"
              accessibilityLabel={ml + ' ml'}
              style={({ pressed }) => [{
                flex: 1, borderRadius: 16, paddingVertical: mode === 'water' ? 15 : 11,
                alignItems: 'center', backgroundColor: pressed ? rgbaCyan(0.2) : colors.surfaceMuted,
                transform: pressed ? [{ scale: 0.96 }] : undefined,
              }]}
            >
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: colors.textPrimary }}>+{ml} ml</Text>
            </Pressable>
          ))}
        </View>
      </GlassCard>

      {!mode ? (
        <Collapsible bare title={pick(lang, TRACKER_L10N.weightTitle)} open={openSections.weight} onToggle={() => toggleSection('weight')} />
      ) : null}
      <GlassCard visible={!mode ? openSections.weight : mode === 'weight'} pad={mode === 'weight' ? 20 : 16} radius={mode === 'weight' ? 26 : 20}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 12 }}>
          <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Scale size={17} color={colors.accentInk} strokeWidth={2.3} />
          </View>
          <Text style={{ flex: 1, fontSize: 11, fontWeight: '900', letterSpacing: 0.8, textTransform: 'uppercase', color: colors.textSecondary }}>{pick(lang, TRACKER_L10N.weightTitle)}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: 14, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card, paddingHorizontal: 12 }}>
            <TextInput
              value={kgInput}
              onChangeText={setKgInput}
              keyboardType="decimal-pad"
              placeholder={pick(lang, TRACKER_L10N.weightPlaceholder)}
              placeholderTextColor={colors.textSecondary}
              style={[{ flex: 1, minWidth: 0, paddingVertical: 11, color: colors.textPrimary }, { backgroundColor: 'transparent' }]}/>
            <Text numberOfLines={1} style={{ fontSize: 12.5, color: colors.textSecondary, flexShrink: 0 }}>kg</Text>
          </View>
          <Pressable
            onPress={() => void saveWeight()}
            disabled={kgBusy}
            accessibilityRole="button"
            accessibilityLabel={pick(lang, TRACKER_L10N.save)}
            style={({ pressed }) => [{ borderRadius: 14, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.darkButton, opacity: kgBusy ? 0.6 : pressed ? 0.85 : 1 }]}
          >
            {kgBusy ? (
              <ActivityIndicator size="small" color={colors.darkButtonText} />
            ) : (
              <Text style={{ color: colors.darkButtonText, fontWeight: '800', fontSize: 13 }}>{pick(lang, TRACKER_L10N.save)}</Text>
            )}
          </Pressable>
        </View>

        {trend ? (
          <View style={{ marginTop: mode === 'weight' ? 18 : 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
              <Text style={{ fontSize: mode === 'weight' ? 54 : 32, fontWeight: '900', letterSpacing: -2, color: colors.textPrimary, fontVariant: ['tabular-nums'] }}>{trend.last}</Text>
              <Text style={{ fontSize: 15, fontWeight: '800', color: colors.textSecondary, paddingBottom: 10 }}>kg</Text>
              <View style={{ flex: 1 }} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingBottom: 11 }}>
                {trend.delta <= 0 ? <TrendingDown size={16} color={colors.success} /> : <TrendingUp size={16} color={colors.accentInk} />}
                <Text style={{ fontSize: 13, fontWeight: '800', color: trend.delta <= 0 ? colors.success : colors.accentInk }}>
                  {trend.delta > 0 ? '+' : ''}
                  {trend.delta} kg
                </Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: mode === 'weight' ? 132 : 46, marginTop: 12 }}>
              {trend.points.map((p: any, i: number) => {
                const values = trend.points.map((x: any) => x.kg);
                const min = Math.min(...values);
                const span = Math.max(0.5, Math.max(...values) - min);
                const h = (mode === 'weight' ? 18 : 8) + ((p.kg - min) / span) * (mode === 'weight' ? 100 : 34);
                const v = barVals[i] ?? barVals[0];
                return (
                  <Animated.View
                    key={i}
                    style={{
                      flex: 1,
                      height: v.interpolate({ inputRange: [0, 1], outputRange: [0, h] }),
                      borderRadius: 4,
                      backgroundColor: i === trend.points.length - 1 ? colors.accent : colors.accentSoft,
                    }}
                  />
                );
              })}
            </View>
            {suggestion ? (
              <Pressable
                onPress={() => void applySuggestion()}
                style={({ pressed }) => [{ marginTop: 12, borderRadius: 13, paddingVertical: 12, alignItems: 'center', backgroundColor: colors.darkButton, opacity: pressed ? 0.85 : 1 }]}
              >
                <Text style={{ color: colors.darkButtonText, fontWeight: '800', fontSize: 13, textAlign: 'center', paddingHorizontal: 12 }}>
                  {t('x.adjustGoal')}: {goalWord(suggestion)}{suggestedTargets ? ` · ${suggestedTargets.budget} kcal` : ''}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : !mode ? (
          <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 10 }}>{pick(lang, TRACKER_L10N.weightHint)}</Text>
        ) : null}

        {mode === 'weight' && weightLocal.length > 1 ? (
          <View style={{ marginTop: 16 }}>
            {weightLocal.slice(-4).reverse().map((w: any, i: number) => (
              <View key={String(w.at) + '-' + i} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderTopWidth: 1, borderTopColor: colors.cardBorder }}>
                <Text style={{ flex: 1, fontSize: 12.5, color: colors.textSecondary }}>
                  {new Date(Number(w.at || Date.now())).toLocaleDateString(localeFor(lang), { day: '2-digit', month: 'short' })}
                </Text>
                <Text style={{ fontSize: 13.5, fontWeight: '800', color: colors.textPrimary }}>{w.kg} kg</Text>
              </View>
            ))}
          </View>
        ) : null}
      </GlassCard>

      <BarcodeScannerModal visible={scannerOpen} onClose={() => setScannerOpen(false)} onCode={(code) => void onScanned(code)} />
      <FoodPortionSheet
        hit={pending}
        visible={!!pending}
        onClose={() => setPending(null)}
        onConfirm={(grams) => {
          if (pending) void confirmPortion(pending, grams);
        }}
      />
      <Popup
        visible={!!popup}
        onClose={() => setPopup(null)}
        closeLabel={pick(lang, TRACKER_L10N.ok)}
        icon={<ScanLine size={20} color={colors.accentInk} />}
        title={popup?.title ?? ''}
        body={popup?.body}
        actions={[{ label: pick(lang, TRACKER_L10N.ok), onPress: () => setPopup(null) }]}
      />
    </>
  );
}

function rgbaCyan(alpha: number): string {
  const hex = String(colors.cyan || '#0891b2').replace('#', '');
  const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex.slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 8;
  const g = parseInt(full.slice(2, 4), 16) || 145;
  const b = parseInt(full.slice(4, 6), 16) || 178;
  return `rgba(${r},${g},${b},${alpha})`;
}

export default TrackerExtras;
