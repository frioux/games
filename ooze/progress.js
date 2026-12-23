// What is open to play. A world's first level opens when the first level of the world before it is
// passed, and its other levels when its own first is. Worlds without levels are stepped over.

// Returns a Map from each locked level id to the level that opens it.
export function locks(worlds, passed) {
  const locked = new Map();
  let gate = null; // the first level of the world before
  for (const { levels } of worlds) {
    if (!levels.length) continue;
    const [first, ...rest] = levels;
    if (gate && !passed(gate.id)) locked.set(first.id, gate);
    for (const level of rest) if (!passed(first.id)) locked.set(level.id, first);
    gate = first;
  }
  return locked;
}
