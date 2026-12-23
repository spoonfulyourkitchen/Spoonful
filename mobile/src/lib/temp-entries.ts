import { api } from './api';
import { convexClient } from './convex-auth';
import { clearJournalOp, setJournalOp } from './optimistic-journal';

// Optimistic rows (e.g. a meal that is still being saved) get a temporary id.
// If the user deletes such a row before the server answers, the server row that
// is created afterwards must be deleted too. Otherwise a refetch would bring
// the deleted row back.
export type TempKind = 'calorie' | 'recipe' | 'saved';

let tempSeq = 0;
const cancelled = new Set<string>();

export function newTempId(prefix = 'tmp'): string {
  tempSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${tempSeq.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function cancelTempEntry(id: unknown): void {
  const key = String(id ?? '');
  if (key.startsWith('tmp-')) cancelled.add(key);
}

export function isTempCancelled(id: unknown): boolean {
  const key = String(id ?? '');
  return !!key && cancelled.has(key);
}

// Returns true when the temp row was deleted while its create request ran.
// In that case the created server row is removed immediately.
export async function settleTempEntry(
  kind: TempKind,
  tempId: string | null | undefined,
  createdId: string | null | undefined,
): Promise<boolean> {
  const key = String(tempId ?? '');
  if (!key || !cancelled.has(key)) return false;
  cancelled.delete(key);
  if (!createdId) return true;
  // Keep the created row hidden in every refetch until it is deleted, and let
  // the durable journal replay the delete if the device reloads or goes offline.
  const ns = kind === 'calorie' ? 'calorie' : kind === 'recipe' ? 'recipe' : 'saved';
  const op = setJournalOp({
    ns,
    key: `${ns}:id:${createdId}`,
    kind: `${kind}-remove`,
    id: String(createdId),
  });
  try {
    if (kind === 'calorie') await convexClient.mutation(api.calorieEntries.remove, { id: createdId });
    else if (kind === 'recipe') await convexClient.mutation(api.recipes.remove, { id: createdId });
    else if (kind === 'saved') await convexClient.mutation(api.savedRecipes.remove, { id: createdId });
    clearJournalOp(op);
  } catch {
    // Journal stays and replays the delete automatically.
  }
  return true;
}
