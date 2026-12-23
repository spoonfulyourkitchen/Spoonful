// Runs async tasks one after another for the same key (e.g. one item id).
// Tasks with different keys still run in parallel, so fast deletes of
// different items are not delayed by each other. Tasks for the same entry
// (e.g. toggle + toggle, or toggle + delete) keep the order of the taps.
const chains = new Map<string, Promise<unknown>>();

export function enqueueSerial<T>(key: string, task: () => Promise<T>): Promise<T> {
  const prev = chains.get(key) ?? Promise.resolve();
  const run = prev.then(task, task);
  const tail = run.then(
    () => undefined,
    () => undefined,
  );
  chains.set(key, tail);
  void tail.then(() => {
    if (chains.get(key) === tail) chains.delete(key);
  });
  return run;
}
