import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Animated, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Check, ChevronDown, ChevronUp, Plus, ShoppingCart, Trash2, UsersRound } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { colors, rgbaHelper } from '../theme';
import { Page } from '../navigation/Shell';
import { EmptyState, PageHeader } from '../components/ui';
import { useTranslation } from '../lib/i18n';
import { clearDraft, loadDraft, saveDraft } from '../lib/draft';
import { useMutation, useQuery } from '../lib/convex-auth';
import { api } from '../lib/api';
import {
  getShoppingLocal,
  hydrateShoppingLocal,
  resetShoppingLocal,
  type LocalShoppingItem,
} from '../lib/shopping-local';
import { showNotice } from '../components/AppNotice';
import { AnimatedCheck } from '../components/motion';
import { tabScrollHandler } from '../navigation/tab-scroll';
import { newTempId } from '../lib/temp-entries';
import {
  applyJournalToRows,
  clearJournalOp,
  clearJournalOps,
  setJournalOp,
  type JournalOp,
} from '../lib/optimistic-journal';
import {
  addPendingOp,
  getConnNow,
  pendingOpsCount,
  pendingSettleDelay,
  subscribePendingOps,
} from '../lib/offline';

const INPUT_DRAFT = 'shopping-input';
const MIGRATION_KEY = 'spoonful:shopping-local-migrated';

type Item = LocalShoppingItem & { shared?: boolean };

export function ShoppingScreen() {
  const { t, tn } = useTranslation();
  const rows = useQuery(api.shoppingList.list) as any[] | undefined;
  const addItem = useMutation(api.shoppingList.add);
  const addMany = useMutation(api.shoppingList.addMany);
  const toggleItem = useMutation(api.shoppingList.toggle);
  const removeItem = useMutation(api.shoppingList.remove);
  const clearChecked = useMutation(api.shoppingList.clearChecked);

  const [items, setItems] = useState<Item[]>([]);
  // Mirror of the list for handlers, so two fast taps always use the newest
  // state and not a stale render value.
  const itemsRef = useRef<Item[]>([]);
  const pendingAdds = useRef(new Map<string, { cancelled: boolean; checked: boolean }>());
  const applyItems = useCallback((updater: (prev: Item[]) => Item[]) => {
    const next = updater(itemsRef.current);
    itemsRef.current = next;
    setItems(next);
  }, []);
  const [synced, setSynced] = useState(false);
  const [name, setName] = useState('');
  const [doneOpen, setDoneOpen] = useState(false);
  const draftReady = useRef(false);
  const migrated = useRef(false);

  const mapRows = useCallback(
    (list: any[]): Item[] => list
      .map((r) => ({
        id: String(r?._id ?? r?.id ?? ''),
        name: String(r?.name ?? ''),
        checked: !!r?.checked,
        recipeTitle: r?.recipeTitle ? String(r.recipeTitle) : null,
        at: Number(r?.createdAt) || 0,
        shared: !!r?.householdId,
      }))
      // Stable order: items created together share the same timestamp, so the
      // server order alone can change between two responses (list jumping).
      .sort((a, b) => (a.at - b.at) || a.id.localeCompare(b.id)),
    [],
  );

  useEffect(() => {
    let alive = true;
    hydrateShoppingLocal().then(() => {
      if (!alive) return;
      // The old on-device list is only a fallback while offline. Showing it
      // online flashed deleted items and old counts on every visit.
      if (!synced && getConnNow() === 'offline') {
        const local = getShoppingLocal();
        if (local.length) applyItems(() => local.map((i) => ({ ...i })));
      }
    });
    loadDraft<string>(INPUT_DRAFT).then((value) => {
      if (alive && typeof value === 'string' && value.trim()) setName(value);
      draftReady.current = true;
    });
    return () => {
      alive = false;
    };
  }, [synced, applyItems]);

  const pending = useSyncExternalStore(subscribePendingOps, pendingOpsCount, pendingOpsCount);

  useEffect(() => {
    if (!rows) return;
    setSynced(true);
    if (pending > 0) return;
    const visible = (applyJournalToRows('shopping', rows) ?? []) as any[];
    const delay = pendingSettleDelay();
    if (!delay) {
      applyItems(() => mapRows(visible));
      return;
    }
    const timer = setTimeout(() => applyItems(() => mapRows(visible)), delay);
    return () => clearTimeout(timer);
  }, [rows, mapRows, pending, applyItems]);

  useEffect(() => {
    if (!rows || migrated.current || rows.length) return;
    migrated.current = true;
    void (async () => {
      // Import the old on-device list once. Without the flag, emptying the
      // server list later brought already deleted items back from the snapshot.
      try {
        const done = await AsyncStorage.getItem(MIGRATION_KEY);
        if (done) {
          resetShoppingLocal();
          return;
        }
        await AsyncStorage.setItem(MIGRATION_KEY, '1');
      } catch {}
      const local = getShoppingLocal();
      if (!local.length) return;
      void addMany({ items: local.map((i) => ({ name: i.name, recipeTitle: i.recipeTitle ?? null })) })
        .then(() => {
          resetShoppingLocal();
        })
        .catch(() => undefined);
    })();
  }, [rows, addMany]);

  useEffect(() => {
    if (!draftReady.current) return;
    const timer = setTimeout(() => {
      if (name.trim()) void saveDraft(INPUT_DRAFT, name);
      else void clearDraft(INPUT_DRAFT);
    }, 400);
    return () => clearTimeout(timer);
  }, [name]);

  const openItems = useMemo(() => items.filter((i) => !i.checked), [items]);
  const doneItems = useMemo(() => items.filter((i) => i.checked), [items]);
  const sharedCount = useMemo(() => items.filter((i) => i.shared).length, [items]);

  const groups = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const item of openItems) {
      const key = String(item.recipeTitle ?? '').trim();
      const bucket = map.get(key);
      if (bucket) bucket.push(item);
      else map.set(key, [item]);
    }
    return Array.from(map.entries()).map(([title, list]) => ({ title, items: list }));
  }, [openItems]);

  const total = items.length;
  const pct = total ? Math.round((doneItems.length / total) * 100) : 0;

  const removeRealItem = (id: string) => {
    const op = setJournalOp({ ns: 'shopping', key: `shopping:id:${id}`, kind: 'shopping-remove', id });
    void removeItem({ id })
      .then(() => clearJournalOp(op))
      .catch(() => {
        void addPendingOp('shopping.remove', { id });
      });
  };

  const toggleRealItem = (id: string, checked: boolean) => {
    const op = setJournalOp({ ns: 'shopping', key: `shopping:id:${id}`, kind: 'shopping-toggle', id, checked });
    void toggleItem({ id })
      .then(() => clearJournalOp(op))
      .catch(() => {
        void addPendingOp('shopping.toggle', { id });
      });
  };

  // Adds an item right away. If it is removed or checked before the server
  // answers, that intent is applied to the created server row too.
  const addItemNow = (value: string, recipeTitle: string | null, opts?: { checked?: boolean; at?: number }) => {
    const tempId = newTempId('tmp');
    const checked = !!opts?.checked;
    const temp: Item = { id: tempId, name: value, checked, recipeTitle, at: opts?.at ?? Date.now() };
    pendingAdds.current.set(tempId, { cancelled: false, checked });
    applyItems((all) => [...all, temp]);
    void addItem({ name: value, recipeTitle })
      .then((created: any) => {
        const entry = pendingAdds.current.get(tempId);
        pendingAdds.current.delete(tempId);
        if (!entry) return;
        const newId = String(created?._id ?? created?.id ?? '');
        if (!newId) return;
        if (entry.cancelled) {
          removeRealItem(newId);
          return;
        }
        applyItems((all) => all.map((i) => (i.id === tempId ? { ...i, id: newId } : i)));
        if (entry.checked) toggleRealItem(newId, true);
      })
      .catch((e) => {
        pendingAdds.current.delete(tempId);
        applyItems((all) => all.filter((i) => i.id !== tempId));
        showNotice({ title: e instanceof Error ? e.message : t('s.hhError'), tone: 'error' });
      });
  };

  const onAdd = () => {
    const value = name.trim();
    if (!value) return;
    addItemNow(value, null);
    setName('');
    void clearDraft(INPUT_DRAFT);
  };

  const onToggle = (item: Item) => {
    const cur = itemsRef.current.find((i) => i.id === item.id) ?? item;
    const next = !cur.checked;
    applyItems((all) => all.map((i) => (i.id === item.id ? { ...i, checked: next } : i)));
    if (item.id.startsWith('tmp-')) {
      const entry = pendingAdds.current.get(item.id);
      if (entry) entry.checked = next;
      return;
    }
    toggleRealItem(item.id, next);
  };

  const onRemove = (item: Item) => {
    applyItems((all) => all.filter((i) => i.id !== item.id));
    if (item.id.startsWith('tmp-')) {
      const entry = pendingAdds.current.get(item.id);
      if (entry) entry.cancelled = true;
    } else {
      removeRealItem(item.id);
    }
    showNotice({
      title: t('s.shopRemoved', { name: item.name }),
      tone: 'info',
      actions: [{ label: t('s.undo'), onPress: () => undoRemove(item) }],
    });
  };

  const undoRemove = (back: Item) => {
    if (back.id.startsWith('tmp-')) {
      const entry = pendingAdds.current.get(back.id);
      if (entry) {
        // The original add is still running: simply let it finish.
        entry.cancelled = false;
        applyItems((all) => {
          if (all.some((i) => i.id === back.id)) return all;
          return [...all, back].sort((a, b) => (a.at - b.at) || a.id.localeCompare(b.id));
        });
        return;
      }
    }
    addItemNow(back.name, back.recipeTitle ?? null, { checked: back.checked, at: back.at });
  };

  const clearDone = () => {
    const ops: JournalOp[] = [];
    for (const item of itemsRef.current) {
      if (!item.checked) continue;
      if (item.id.startsWith('tmp-')) {
        const entry = pendingAdds.current.get(item.id);
        if (entry) entry.cancelled = true;
        continue;
      }
      ops.push(setJournalOp({ ns: 'shopping', key: `shopping:id:${item.id}`, kind: 'shopping-remove', id: item.id }));
    }
    applyItems((all) => all.filter((i) => !i.checked));
    void clearChecked({})
      .then(() => clearJournalOps(ops))
      .catch(() => {
        void addPendingOp('shopping.clearChecked', {});
      });
  };

  return (
    <Page>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 0, paddingBottom: 64 }} keyboardShouldPersistTaps="handled" onScroll={tabScrollHandler} scrollEventThrottle={16}>
        <PageHeader eyebrow={t('shopping.whatYouNeed')} title={t('shopping.title')} subtitle={`${openItems.length} ${tn('s.shopOpen', openItems.length)}`} />

        {!synced ? (
          <View style={{ paddingVertical: 18, alignItems: 'center' }}>
            <ActivityIndicator color={colors.accentInk} />
          </View>
        ) : null}

        {total ? (
          <View style={{ marginBottom: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.textSecondary }}>
                {doneItems.length} / {total} {t('common.done')}
              </Text>
              <Text style={{ fontSize: 12.5, fontWeight: '800', color: colors.accentInk }}>{pct}%</Text>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surfaceMuted, overflow: 'hidden' }}>
              <View style={{ width: `${pct}%`, height: '100%', borderRadius: 3, backgroundColor: colors.accent }} />
            </View>
          </View>
        ) : null}

        {sharedCount ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 10, borderRadius: 12, backgroundColor: colors.accentSoft, paddingHorizontal: 12, paddingVertical: 9 }}>
            <UsersRound size={14} color={colors.accentInk} />
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.accentInk }}>{t('s.shopSharedToHh')}</Text>
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={t('shopping.addItemPlaceholder')}
            placeholderTextColor={colors.textSecondary}
            onSubmitEditing={onAdd}
            returnKeyType="done"
            style={{
              flex: 1,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: colors.cardBorder,
              backgroundColor: colors.card,
              paddingHorizontal: 14,
              paddingVertical: 12,
              fontSize: 16,
              color: colors.textPrimary,
            }}
          />
          <Pressable
            onPress={onAdd}
            accessibilityRole="button"
            accessibilityLabel={t('common.add')}
            style={({ pressed }) => [{
              width: 48,
              borderRadius: 14,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.accent,
              opacity: pressed ? 0.8 : name.trim() ? 1 : 0.55,
            }]}
          >
            <Plus size={22} color={colors.accentText} strokeWidth={2.6} />
          </Pressable>
        </View>

        {synced && !items.length ? (
          <EmptyState icon={<ShoppingCart size={22} color={colors.accentInk} />} title={t('shopping.emptyList')} body={t('s.shopEmptyBody')} />
        ) : null}

        {groups.map((group) => (
          <View
            key={group.title || 'own'}
            style={{ marginBottom: 10, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card, paddingHorizontal: 12, paddingVertical: 6 }}
          >
            {group.title ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 6, paddingBottom: 2 }}>
                <ShoppingCart size={12} color={colors.accentInk} />
                <Text numberOfLines={1} style={{ flex: 1, fontSize: 11.5, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase', color: colors.textSecondary }}>
                  {group.title}
                </Text>
              </View>
            ) : null}
            {group.items.map((item) => (
              <ItemRow key={item.id} item={item} onToggle={onToggle} onRemove={onRemove} />
            ))}
          </View>
        ))}

        {doneItems.length ? (
          <View style={{ marginTop: 4, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card, overflow: 'hidden' }}>
            <Pressable onPress={() => setDoneOpen((v) => !v)} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 12, opacity: pressed ? 0.8 : 1 }]}>
              <Check size={15} color={colors.success} />
              <Text style={{ flex: 1, fontSize: 13, fontWeight: '700', color: colors.textPrimary }}>
                {t('common.done')} · {doneItems.length}
              </Text>
              {doneOpen ? <ChevronUp size={16} color={colors.textSecondary} /> : <ChevronDown size={16} color={colors.textSecondary} />}
            </Pressable>
            {doneOpen ? (
              <View style={{ paddingHorizontal: 12, paddingBottom: 12 }}>
                {doneItems.map((item) => (
                  <ItemRow key={item.id} item={item} onToggle={onToggle} onRemove={onRemove} />
                ))}
                <Pressable
                  onPress={clearDone}
                  style={({ pressed }) => [{ marginTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, paddingVertical: 10, backgroundColor: colors.surfaceMuted, opacity: pressed ? 0.75 : 1 }]}
                >
                  <Trash2 size={14} color={colors.textSecondary} />
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.textSecondary }}>{t('s.shopClearDone')}</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </Page>
  );
}

const ItemRow = React.memo(function ItemRow({ item, onToggle, onRemove }: { item: Item; onToggle: (item: Item) => void; onRemove: (item: Item) => void }) {
  // Toggle squash: the check circle stretches while pressed and springs back.
  const squash = useRef(new Animated.Value(1)).current;
  const press = (down: boolean) => {
    Animated.spring(squash, {
      toValue: down ? 1.22 : 1,
      damping: down ? 14 : 7,
      stiffness: down ? 400 : 260,
      mass: 0.5,
      useNativeDriver: true,
    }).start();
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Pressable
        onPress={() => onToggle(item)}
        onPressIn={() => press(true)}
        onPressOut={() => press(false)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: !!item.checked }}
        style={({ pressed }) => [{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 11, opacity: pressed ? 0.75 : 1 }]}
      >
        <Animated.View style={{ width: 22, height: 22, transform: [{ scaleX: squash }, { scaleY: squash.interpolate({ inputRange: [1, 1.22], outputRange: [1, 0.78] }) }] }}>
          {!item.checked ? (
            <View
              style={{
                position: 'absolute',
                left: 0, top: 0, right: 0, bottom: 0,
                borderRadius: 11,
                borderWidth: 2,
                borderColor: colors.cardBorder,
              }}
            />
          ) : null}
          <AnimatedCheck checked={!!item.checked} size={22} color="#ffffff" circleColor={colors.success} />
        </Animated.View>
        <Text
          numberOfLines={2}
          style={{
            flex: 1,
            fontSize: 15.5,
            color: item.checked ? colors.textSecondary : colors.textPrimary,
            textDecorationLine: item.checked ? 'line-through' : 'none',
          }}
        >
          {item.name}
        </Text>
      </Pressable>
      <Pressable onPress={() => onRemove(item)} hitSlop={12} accessibilityLabel={item.name} style={{ padding: 6 }}>
        <Trash2 size={16} color={rgbaHelper(colors.rose, 0.8)} />
      </Pressable>
    </View>
  );
});

export default ShoppingScreen;
