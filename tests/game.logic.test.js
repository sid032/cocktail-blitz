const { bootGame } = require("./helpers");

let b;

beforeEach(() => {
  window.localStorage.clear();
  b = bootGame();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("escapeHtml", () => {
  test("escapes all HTML-sensitive characters", () => {
    expect(b.escapeHtml('<a href="x">&\'</a>')).toBe(
      "&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;"
    );
  });

  test("coerces non-strings and leaves safe text untouched", () => {
    expect(b.escapeHtml("Mojito")).toBe("Mojito");
    expect(b.escapeHtml(42)).toBe("42");
  });
});

describe("shuffle", () => {
  test("returns the same array reference and preserves membership", () => {
    const arr = [1, 2, 3, 4, 5];
    const out = b.shuffle(arr);
    expect(out).toBe(arr);
    expect(out.slice().sort((a, c) => a - c)).toEqual([1, 2, 3, 4, 5]);
  });

  test("handles empty and single-element arrays", () => {
    expect(b.shuffle([])).toEqual([]);
    expect(b.shuffle([9])).toEqual([9]);
  });
});

describe("insertionRank", () => {
  const board = [{ score: 30 }, { score: 20 }, { score: 10 }];

  test("ranks a top score first", () => {
    expect(b.insertionRank(board, 40)).toBe(1);
  });

  test("newest entry ranks above equal scores (tie rule)", () => {
    expect(b.insertionRank(board, 20)).toBe(2);
  });

  test("ranks a middling score by position", () => {
    expect(b.insertionRank(board, 15)).toBe(3);
  });

  test("appends to the end when it beats nothing", () => {
    expect(b.insertionRank(board, 5)).toBe(4);
  });

  test("first place on an empty board", () => {
    expect(b.insertionRank([], 1)).toBe(1);
  });
});

describe("tierTarget", () => {
  test("first five questions are always Easy", () => {
    for (let i = 0; i < 5; i++) {
      expect(b.tierTarget(i, false)).toBe("E");
      expect(b.tierTarget(i, true)).toBe("E");
    }
  });

  test("mid game mixes Easy and Medium on a 0.45 threshold", () => {
    jest.spyOn(Math, "random").mockReturnValue(0.4);
    expect(b.tierTarget(7, false)).toBe("E");
    Math.random.mockReturnValue(0.5);
    expect(b.tierTarget(7, false)).toBe("M");
  });

  test("late game stays Medium until hard is unlocked", () => {
    jest.spyOn(Math, "random").mockReturnValue(0.99);
    expect(b.tierTarget(20, false)).toBe("M");
  });

  test("late game mixes Medium and Hard once unlocked", () => {
    jest.spyOn(Math, "random").mockReturnValue(0.4);
    expect(b.tierTarget(20, true)).toBe("M");
    Math.random.mockReturnValue(0.6);
    expect(b.tierTarget(20, true)).toBe("H");
  });
});

describe("sameGroupChance", () => {
  test("increases with question index", () => {
    expect(b.sameGroupChance(0)).toBeCloseTo(0.15);
    expect(b.sameGroupChance(7)).toBeCloseTo(0.55);
    expect(b.sameGroupChance(20)).toBeCloseTo(0.9);
  });
});

describe("FALLBACK", () => {
  test("each tier prefers itself first", () => {
    expect(b.FALLBACK.E[0]).toBe("E");
    expect(b.FALLBACK.M[0]).toBe("M");
    expect(b.FALLBACK.H[0]).toBe("H");
    expect(b.FALLBACK.E).toHaveLength(3);
  });
});

describe("namesOf", () => {
  test("includes the lowercased name and aliases", () => {
    const set = b.namesOf({ name: "Gin & Tonic", aliases: ["G&T", "Gin Tonic"] });
    expect(set["gin & tonic"]).toBe(true);
    expect(set["g&t"]).toBe(true);
    expect(set["gin tonic"]).toBe(true);
  });

  test("tolerates a missing aliases array", () => {
    const set = b.namesOf({ name: "Negroni" });
    expect(set.negroni).toBe(true);
  });
});

describe("conflicts", () => {
  test("items sharing an xgroup conflict", () => {
    expect(
      b.conflicts({ name: "A", xgroup: "martini" }, { name: "B", xgroup: "martini" })
    ).toBe(true);
  });

  test("null xgroups do not conflict on xgroup alone", () => {
    expect(
      b.conflicts(
        { name: "A", xgroup: null, aliases: [] },
        { name: "B", xgroup: null, aliases: [] }
      )
    ).toBe(false);
  });

  test("a shared name or alias conflicts", () => {
    expect(
      b.conflicts(
        { name: "Daiquiri", aliases: [] },
        { name: "Frozen Daiquiri", aliases: ["daiquiri"] }
      )
    ).toBe(true);
  });

  test("unrelated items do not conflict", () => {
    expect(
      b.conflicts(
        { name: "Mojito", aliases: [], xgroup: null },
        { name: "Negroni", aliases: [], xgroup: null }
      )
    ).toBe(false);
  });
});

describe("store", () => {
  test("round-trips JSON values under the config key namespace", () => {
    b.store.set("greeting", { hi: 1 });
    expect(b.store.get("greeting", null)).toEqual({ hi: 1 });
    expect(window.localStorage.getItem("cocktailBlitz.greeting")).toBe('{"hi":1}');
  });

  test("returns the fallback for missing keys", () => {
    expect(b.store.get("nope", "fallback")).toBe("fallback");
  });

  test("returns the fallback when stored JSON is corrupt", () => {
    window.localStorage.setItem("cocktailBlitz.broken", "{not json");
    expect(b.store.get("broken", "safe")).toBe("safe");
  });

  test("set swallows storage errors (private-browsing safe)", () => {
    jest.spyOn(window.localStorage.__proto__, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceeded");
    });
    expect(() => b.store.set("x", 1)).not.toThrow();
  });
});

describe("loadBoard / saveBoard", () => {
  test("seeds a default board of 10 when none is stored", () => {
    const board = b.loadBoard();
    expect(board).toHaveLength(10);
    expect(board[0]).toMatchObject({ name: "ShakerMaker", score: 26, you: false });
  });

  test("returns a previously saved board", () => {
    const saved = [{ name: "Me", score: 99, you: true }];
    b.saveBoard(saved);
    expect(b.loadBoard()).toEqual(saved);
  });
});

describe("unusedOfTier / pickAnswerItem / pickDistractors", () => {
  test("unusedOfTier respects the used set and the requested tier", () => {
    b._setRun({ used: {} });
    const easy = b.unusedOfTier("E");
    expect(easy.length).toBeGreaterThan(0);
    expect(easy.every((it) => it.tier === "E")).toBe(true);

    const first = easy[0];
    b._setRun({ used: { [first.id]: true } });
    expect(b.unusedOfTier("E").some((it) => it.id === first.id)).toBe(false);
  });

  test("pickAnswerItem returns an unused item for the current tier", () => {
    b._setRun({ used: {}, qIndex: 0, hardUnlocked: false });
    const item = b.pickAnswerItem();
    expect(item).toBeTruthy();
    expect(item).toHaveProperty("id");
  });

  test("pickAnswerItem returns null when the whole library is used", () => {
    b._setRun({ used: {}, qIndex: 0, hardUnlocked: true });
    const used = {};
    ["E", "M", "H"].forEach((t) => b.unusedOfTier(t).forEach((it) => (used[it.id] = true)));
    b._setRun({ used, qIndex: 0, hardUnlocked: true });
    expect(b.pickAnswerItem()).toBeNull();
  });

  test("pickDistractors returns two non-conflicting items distinct from the answer", () => {
    b._setRun({ used: {}, qIndex: 0, hardUnlocked: false });
    const answer = b.pickAnswerItem();
    const distractors = b.pickDistractors(answer);
    expect(distractors).toHaveLength(2);
    distractors.forEach((d) => {
      expect(d.id).not.toBe(answer.id);
      expect(b.conflicts(d, answer)).toBe(false);
    });
    expect(distractors[0].id).not.toBe(distractors[1].id);
  });
});
