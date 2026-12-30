import { describe, expect, test } from "bun:test";
import { createHistory, pushHistory, undoHistory, redoHistory } from "../history";

describe("undo/redo history", () => {
  test("pushes, undoes, and redoes cleanly", () => {
    let h = createHistory({ n: 0 });
    h = pushHistory(h, { n: 1 });
    h = pushHistory(h, { n: 2 });
    expect(h.present).toEqual({ n: 2 });
    expect(h.past.length).toBe(2);

    h = undoHistory(h);
    expect(h.present).toEqual({ n: 1 });
    expect(h.future).toEqual([{ n: 2 }]);

    h = redoHistory(h);
    expect(h.present).toEqual({ n: 2 });
    expect(h.future).toEqual([]);
  });

  test("pushing after undo truncates redo branch and caps past length", () => {
    let h = createHistory(0);
    for (let i = 1; i <= 60; i++) {
      h = pushHistory(h, i, 50);
    }
    expect(h.past.length).toBe(50);
    expect(h.present).toBe(60);

    h = undoHistory(h);
    h = pushHistory(h, 999, 50);
    expect(h.present).toBe(999);
    expect(h.future).toEqual([]);
  });
});
