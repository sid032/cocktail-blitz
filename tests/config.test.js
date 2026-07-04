const { bootGame } = require("./helpers");

beforeEach(() => {
  window.localStorage.clear();
  bootGame();
});

describe("BLITZ_CONFIG", () => {
  test("declares the required identity fields", () => {
    const cfg = window.BLITZ_CONFIG;
    ["key", "title", "titleAccent", "emoji", "tagline", "itemNoun", "loadingVerb"].forEach(
      (field) => {
        expect(typeof cfg[field]).toBe("string");
        expect(cfg[field].length).toBeGreaterThan(0);
      }
    );
  });

  test("the accent is part of the title", () => {
    const cfg = window.BLITZ_CONFIG;
    expect(cfg.title).toContain(cfg.titleAccent);
  });

  test("provides decorative emoji", () => {
    expect(Array.isArray(window.BLITZ_CONFIG.decor)).toBe(true);
    expect(window.BLITZ_CONFIG.decor.length).toBeGreaterThan(0);
  });

  test("ships exactly ten leaderboard seeds", () => {
    expect(window.BLITZ_CONFIG.seeds).toHaveLength(10);
  });

  test("seeds are sorted by descending score with valid shapes", () => {
    const seeds = window.BLITZ_CONFIG.seeds;
    seeds.forEach((s) => {
      expect(typeof s.name).toBe("string");
      expect(s.name.length).toBeGreaterThan(0);
      expect(Number.isInteger(s.score)).toBe(true);
      expect(s.score).toBeGreaterThan(0);
    });
    for (let i = 1; i < seeds.length; i++) {
      expect(seeds[i - 1].score).toBeGreaterThanOrEqual(seeds[i].score);
    }
  });

  test("seed names are unique", () => {
    const names = window.BLITZ_CONFIG.seeds.map((s) => s.name);
    expect(new Set(names).size).toBe(names.length);
  });
});
