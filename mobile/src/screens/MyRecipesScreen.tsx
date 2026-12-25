import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChefHat, Folder, FolderPlus, Pencil, Play, Plus, Trash2, X } from 'lucide-react-native';

import { Alert } from '../lib/alert';
import { useMutation, useQuery } from '../lib/convex-auth';
import { api } from '../lib/api';
import { colors } from '../theme';
import { Page } from '../navigation/Shell';
import { navigate } from '../navigation/rootRef';
import { tabScrollHandler, useScrollTopOnTabPress } from '../navigation/tab-scroll';
import { AppButton, EmptyState, GlassCard, SearchField } from '../components/ui';
import { ExpandableHero, HeroChip, RevealItem } from '../components/ExpandableHero';
import { RecipeImage } from '../components/RecipeImage';
import { CollectionModal } from '../components/CollectionModal';
import { asRecipeFromDoc, formatCuisine } from '../lib/recipe';
import { useCachedList, addPendingOp, getConnNow } from '../lib/offline';
import { cancelTempEntry } from '../lib/temp-entries';
import { clearJournalOp, setJournalOp } from '../lib/optimistic-journal';
import { useTranslation } from '../lib/i18n';
import { tr2 } from '../lib/hardcoded-l10n';
import { useTranslatedTexts } from '../lib/recipe-translation-cache';

type KitchenItem = { kind: 'mine' | 'saved'; doc: any };

export function MyRecipesScreen() {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<any>(null);
  useScrollTopOnTabPress(scrollRef);
  const mineLive = useQuery(api.recipes.list);
  const { data: mine, apply: applyMine } = useCachedList('mine', mineLive);
  const savedLive = useQuery(api.savedRecipes.list);
  const { data: saved, apply: applySaved } = useCachedList('saved', savedLive);
  const collectionsLive = useQuery(api.collections.list);
  const { data: collections } = useCachedList<any>('collections', collectionsLive as any);
  const removeRecipe = useMutation(api.recipes.remove);
  const removeSaved = useMutation(api.savedRecipes.remove);
  const { t, lang } = useTranslation();

  const [search, setSearch] = useState('');
  const [active, setActive] = useState('all');
  const [addOpen, setAddOpen] = useState(false);
  const [collectionsOpen, setCollectionsOpen] = useState(false);

  const mineItems = useMemo<any[]>(() => mine ?? [], [mine]);
  const savedItems = useMemo<any[]>(() => saved ?? [], [saved]);
  const colls = useMemo<any[]>(() => collections ?? [], [collections]);

  const titleTexts = useTranslatedTexts(
    [...mineItems, ...savedItems].map((recipe: any) => String(recipe.title ?? '')),
    lang,
  );

  const filtered: KitchenItem[] = useMemo(() => {
    const q = search.trim().toLowerCase();
    const match = (doc: any) =>
      !q || `${doc.title ?? ''} ${doc.notes ?? ''} ${doc.description ?? ''}`.toLowerCase().includes(q);
    const result: KitchenItem[] = [];
    if (active === 'all' || active === 'mine') {
      result.push(...mineItems.filter(match).map((doc) => ({ kind: 'mine' as const, doc })));
    }
    if (active === 'all' || active === 'saved' || colls.some((c) => c._id === active)) {
      const list = savedItems.filter((doc) => {
        if (!match(doc)) return false;
        if (active !== 'all' && active !== 'saved') return (doc.collectionIds ?? []).includes(active);
        return true;
      });
      result.push(...list.map((doc) => ({ kind: 'saved' as const, doc })));
    }
    return result;
  }, [mineItems, savedItems, search, active, colls]);

  const countFor = (group: string) =>
    group === 'all' ? mineItems.length + savedItems.length
      : group === 'mine' ? mineItems.length
        : group === 'saved' ? savedItems.length
          : savedItems.filter((r) => (r.collectionIds ?? []).includes(group)).length;

  // Collections sorted by recipe count: fullest first, smallest last.
  const sortedColls = useMemo(
    () =>
      [...colls].sort(
        (a, b) =>
          countFor(b._id) - countFor(a._id) || String(a.name ?? '').localeCompare(String(b.name ?? '')),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [colls, savedItems],
  );
  const topColls = sortedColls.slice(0, 4);
  const collGroups: any[][] = [];
  for (let i = 4; i < sortedColls.length; i += 4) collGroups.push(sortedColls.slice(i, i + 4));
  const renderCollChip = (c: any) => (
    <HeroChip
      key={c._id}
      label={`${c.name} · ${countFor(c._id)}`}
      active={active === c._id}
      onPress={() => setActive(active === c._id ? 'all' : c._id)}
      style={{ width: '100%' }}
      renderIcon={(color) => <Folder size={13} color={color} strokeWidth={2.4} />}
    />
  );

  const openRecipe = (item: KitchenItem, origin?: { x: number; y: number; width: number; height: number; thumb?: number }) =>
    navigate('RecipeDetail', {
      recipeId: item.kind === 'saved' ? item.doc.recipeKey ?? item.doc._id : item.doc._id,
      title: item.doc.title,
      source: item.kind,
      recipe: asRecipeFromDoc(item.doc),
      origin,
    });

  const editItem = (item: KitchenItem) => {
    if (item.kind === 'saved') navigate('RecipeForm', { recipe: item.doc, savedId: item.doc._id });
    else navigate('RecipeForm', { recipe: item.doc });
  };

  const confirmDelete = (recipe: any) => {
    Alert.alert(t('recipe.deleteConfirm'), t('recipe.deleteDesc'), [
      { text: t('recipe.keepRecipe'), style: 'cancel' },
      {
        text: t('recipe.deleteRecipe'),
        style: 'destructive',
        onPress: () => {
          applyMine((prev: any[]) => prev.filter((r: any) => r._id !== recipe._id));
          // A recipe that is still being created has no server id yet. Mark it
          // cancelled so the finished create request removes the new row again.
          if (String(recipe._id).startsWith('tmp-')) {
            cancelTempEntry(recipe._id);
            return;
          }
          const op = setJournalOp({ ns: 'recipe', key: `recipe:id:${recipe._id}`, kind: 'recipe-remove', id: String(recipe._id) });
          void (async () => {
            if (getConnNow() === 'offline') {
              await addPendingOp('recipe.remove', { id: recipe._id });
              return;
            }
            try {
              await removeRecipe({ id: recipe._id });
              clearJournalOp(op);
            } catch {
              await addPendingOp('recipe.remove', { id: recipe._id });
            }
          })();
        },
      },
    ]);
  };

  const removeSavedRecipe = (doc: any) => {
    const recipeKey = doc?.recipeKey;
    const keyId = String(doc?._id ?? recipeKey ?? '');
    applySaved((prev: any[]) => prev.filter((r: any) => r._id !== doc._id && (!recipeKey || r.recipeKey !== recipeKey)));
    const op = setJournalOp({
      ns: 'saved',
      key: `saved:r:${recipeKey || keyId}`,
      kind: 'saved-remove',
      ...(keyId ? { id: keyId } : {}),
      ...(recipeKey ? { recipeKey: String(recipeKey) } : {}),
    });
    void (async () => {
      if (getConnNow() === 'offline') {
        await addPendingOp('saved.remove', { id: doc._id, recipeKey });
        return;
      }
      try {
        await removeSaved({ id: doc._id, recipeKey });
        clearJournalOp(op);
      } catch {
        await addPendingOp('saved.remove', { id: doc._id, recipeKey });
      }
    })();
  };

  const openEditor = () => {
    setAddOpen(false);
    // Close the sheet first: navigating while the modal is still mounted can
    // get swallowed on web, which left the user on "Meine Rezepte".
    setTimeout(() => navigate('RecipeForm', {}), 100);
  };

  const openCollections = () => {
    setAddOpen(false);
    setCollectionsOpen(true);
  };

  const loading = mine === undefined || saved === undefined;

  return (
    <Page>
      <View style={{ paddingHorizontal: 18 }}>
        <ExpandableHero
          eyebrow={t('s.mineEyebrow')}
          title={t('s.mineTitle')}
          right={(
            <Pressable
              onPress={() => setAddOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={tr2('Neu', 'New', lang)}
              style={({ pressed }) => [
                { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, backgroundColor: colors.darkButtonText, paddingHorizontal: 12, paddingVertical: 9 },
                pressed && { opacity: 0.85 },
              ]}
            >
              <Plus size={16} color={colors.darkButton} strokeWidth={2.6} />
              <Text style={{ color: colors.darkButton, fontWeight: '800', fontSize: 12.5 }}>{t('s.mineNew')}</Text>
            </Pressable>
          )}
          groups={collGroups.map((row, gi) => ({
            key: `colls-${gi}`,
            render: (anim: any) => (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {row.map((c, ci) => (
                  <RevealItem key={c._id} anim={anim} index={ci} style={{ flexGrow: 1, flexBasis: '47%' }}>
                    {renderCollChip(c)}
                  </RevealItem>
                ))}
              </View>
            ),
          }))}
          hintLabel={tr2('Weiter ziehen', 'Pull down for more', lang)}
          onOpenAll={() => setCollectionsOpen(true)}
          openAllLabel={tr2('Sammlungen verwalten', 'Manage collections', lang)}
        >
          {topColls.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {topColls.map((c) => (
                <View key={c._id} style={{ flexGrow: 1, flexBasis: '47%' }}>
                  {renderCollChip(c)}
                </View>
              ))}
            </View>
          ) : null}
        </ExpandableHero>
        <SearchField
          value={search}
          onChangeText={setSearch}
          placeholder={tr2('In deiner Küche suchen', 'Search your kitchen', lang)}
          style={{ marginBottom: 10 }}
        />
      </View>

      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={colors.accentInk} />
        </View>
      ) : filtered.length === 0 ? (
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
          <EmptyState
            icon={<ChefHat size={26} color={colors.accentInk} strokeWidth={2} />}
            title={mineItems.length + savedItems.length ? t('saved.nothingSaved') : t('dashboard.startBook')}
            body={mineItems.length + savedItems.length ? t('saved.bookmarkDesc') : t('s.mineStartBody')}
            action={(
              <AppButton
                label={t('s.mineCreateFirst')}
                variant="dark"
                onPress={openEditor}
                icon={<Plus size={18} color="#fff" />}
              />
            )}
          />
        </ScrollView>
      ) : (
        <ScrollView ref={scrollRef} contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 0, gap: 12, paddingBottom: 96 + insets.bottom }} onScroll={tabScrollHandler} scrollEventThrottle={16}>
          {filtered.map((item) => (
            <KitchenCard
              key={`${item.kind}-${item.doc._id}`}
              item={item}
              title={titleTexts[item.doc.title] ?? item.doc.title}
              openRecipe={openRecipe}
              editItem={editItem}
              confirmDelete={confirmDelete}
              removeSavedRecipe={removeSavedRecipe}
            />
          ))}
        </ScrollView>
      )}

      <Modal visible={addOpen} transparent animationType="fade" onRequestClose={() => setAddOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlayStrong }}>
          <Pressable style={{ flex: 1 }} onPress={() => setAddOpen(false)} />
          <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, paddingBottom: 30 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: colors.textPrimary }}>
                {tr2('Etwas Neues', 'Something new', lang)}
              </Text>
              <Pressable onPress={() => setAddOpen(false)} hitSlop={10}>
                <X size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <Pressable onPress={openEditor} style={addRow}>
              <View style={addIcon}><ChefHat size={19} color={colors.accentInk} /></View>
              <View style={{ flex: 1 }}>
                <Text style={addTitle}>{tr2('Neues Rezept', 'New recipe', lang)}</Text>
                <Text style={addSub}>{tr2('Selbst eintragen und in deiner Küche speichern', 'Write it yourself and keep it in your kitchen', lang)}</Text>
              </View>
            </Pressable>
            <Pressable onPress={openCollections} style={[addRow, { marginTop: 8 }]}>
              <View style={addIcon}><FolderPlus size={19} color={colors.accentInk} /></View>
              <View style={{ flex: 1 }}>
                <Text style={addTitle}>{tr2('Neue Sammlung', 'New collection', lang)}</Text>
                <Text style={addSub}>{tr2('Gespeicherte Rezepte gruppieren', 'Group your saved recipes', lang)}</Text>
              </View>
            </Pressable>
          </View>
        </View>
      </Modal>

      <CollectionModal
        visible={collectionsOpen}
        collections={colls}
        mode="manage"
        onClose={() => setCollectionsOpen(false)}
      />
    </Page>
  );
}

function KitchenCard({
  item,
  title,
  openRecipe,
  editItem,
  confirmDelete,
  removeSavedRecipe,
}: {
  item: KitchenItem;
  title?: string;
  openRecipe: (i: KitchenItem, origin?: { x: number; y: number; width: number; height: number; thumb?: number }) => void;
  editItem: (i: KitchenItem) => void;
  confirmDelete: (d: any) => void;
  removeSavedRecipe: (d: any) => void;
}) {
  const { t } = useTranslation();
  const doc = item.doc;
  const total = (doc.prepTime ?? 0) + (doc.cookTime ?? 0);
  const imgRef = useRef<any>(null);
  const open = () => {
    const node = imgRef.current;
    if (node?.measureInWindow) {
      node.measureInWindow((x: number, y: number, w: number, h: number) => {
        openRecipe(item, w > 0 && h > 0 ? { x, y, width: w, height: h, thumb: 110 } : undefined);
      });
    } else {
      openRecipe(item);
    }
  };
  return (
    <GlassCard variant="solid" pad={0} radius={20}>
      <Pressable onPress={open} style={{ flexDirection: 'row' }}>
        <View ref={imgRef} collapsable={false} style={{ width: 100, height: 100 }}>
          <RecipeImage uri={doc.imageUrl} thumbWidth={110} style={{ width: '100%', height: '100%' }} />
        </View>
        <View style={{ flex: 1, padding: 13, justifyContent: 'center' }}>
          <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '700', color: colors.textPrimary }}>
            {title ?? doc.title}
          </Text>
          <Text numberOfLines={1} style={{ fontSize: 12.5, color: colors.textSecondary, marginTop: 5 }}>
            {`${total} min${doc.cuisine ? ` · ${formatCuisine(doc.cuisine)}` : ''}${doc.calories != null ? ` · ${doc.calories} kcal` : ''}`}
          </Text>
          {item.kind === 'saved' && doc.notes ? (
            <Text numberOfLines={1} style={{ fontSize: 12.5, color: colors.textSecondary, marginTop: 4 }}>{doc.notes}</Text>
          ) : null}
        </View>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 8, padding: 10, borderTopWidth: 1, borderTopColor: colors.cardBorder }}>
        <Pressable onPress={open} style={[rowBtn, { backgroundColor: colors.accentSoft, borderColor: 'transparent' }]}>
          <Play size={14} color={colors.accentInk} strokeWidth={2.4} />
          <Text numberOfLines={1} style={[rowText, { color: colors.accentInk }]}>{t('common.open')}</Text>
        </Pressable>
        <Pressable onPress={() => editItem(item)} style={rowBtn}>
          <Pencil size={14} color={colors.textSecondary} strokeWidth={2.2} />
          <Text numberOfLines={1} style={rowText}>{t('recipe.edit')}</Text>
        </Pressable>
        {item.kind === 'saved' ? (
          <>
            <Pressable onPress={() => removeSavedRecipe(doc)} style={[rowBtn, { backgroundColor: colors.roseBg, borderColor: 'transparent' }]}>
              <Trash2 size={14} color={colors.rose} strokeWidth={2.2} />
              <Text numberOfLines={1} style={[rowText, { color: colors.rose }]}>{t('common.delete')}</Text>
            </Pressable>
          </>
        ) : (
          <Pressable onPress={() => confirmDelete(doc)} style={[rowBtn, { backgroundColor: colors.roseBg, borderColor: 'transparent' }]}>
            <Trash2 size={14} color={colors.rose} strokeWidth={2.2} />
            <Text numberOfLines={1} style={[rowText, { color: colors.rose }]}>{t('common.delete')}</Text>
          </Pressable>
        )}
      </View>
    </GlassCard>
  );
}

const rowBtn = {
  flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3,
  paddingHorizontal: 3, paddingVertical: 9, borderRadius: 10,
  borderWidth: 1, borderColor: colors.cardBorder,
} as const;
const rowText = { get color() { return colors.textSecondary; }, fontWeight: '700', fontSize: 10 } as const;
const addRow = {
  flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16,
  borderWidth: 1, get borderColor() { return colors.cardBorder; }, get backgroundColor() { return colors.card; }, padding: 14,
} as const;
const addIcon = {
  width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
  get backgroundColor() { return colors.accentSoft; },
} as const;
const addTitle = { fontSize: 15, fontWeight: '700', get color() { return colors.textPrimary; } } as const;
const addSub = { fontSize: 12.5, get color() { return colors.textSecondary; }, marginTop: 2 } as const;
