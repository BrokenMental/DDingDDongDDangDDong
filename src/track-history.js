// Projects are JSON data. Keep immutable snapshots separate from live track objects.
export function createTrackHistory(tracks, limit = 50, charBudget = 8_000_000) {
  const states = [JSON.stringify(tracks)];
  let cursor = 0;

  function move(delta, save) {
    const snapshot = states[cursor + delta];
    if (!snapshot) return;
    const restored = JSON.parse(snapshot);
    if (!save(restored)) return;
    cursor += delta;
    return restored;
  }

  return {
    get canUndo() { return cursor > 0; },
    get canRedo() { return cursor < states.length - 1; },
    record(next) {
      const snapshot = JSON.stringify(next);
      if (snapshot === states[cursor]) return;
      cursor++;
      states.splice(cursor);
      states.push(snapshot);
      let size = states.reduce((sum, state) => sum + state.length, 0);
      while (cursor > 1 && (cursor > limit || size > charBudget)) {
        size -= states.shift().length;
        cursor--;
      }
    },
    undo: save => move(-1, save),
    redo: save => move(1, save),
  };
}
