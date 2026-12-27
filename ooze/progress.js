// What is open to play. A world's first level opens when the first level of the world before it is
// passed, and its other levels when its own first is. Worlds without levels are stepped over.

// Returns a Map from each locked level id to the level that opens it.
export function locks(worlds, passed) {
  const locked = new Map();
  let gate = null; // the first level of the world before
  let opener = null; // the first level of all
  for (const { levels, aside } of worlds) {
    if (!levels.length) continue;
    const [first, ...rest] = levels;
    const before = aside ? opener : gate;
    if (before && !passed(before.id)) locked.set(first.id, before);
    for (const level of rest) if (!passed(first.id)) locked.set(level.id, first);
    if (!aside) gate = first;
    opener ??= first;
  }
  return locked;
}
