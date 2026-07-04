const fs = require("fs");
const path = require("path");
const { bootGame, ROOT } = require("./helpers");

let items;

beforeEach(() => {
  window.localStorage.clear();
  bootGame();
  items = window.BLITZ_ITEMS;
});

const VALID_TIERS = ["E", "M", "H"];

describe("BLITZ_ITEMS", () => {
  test("is a non-empty array", () => {
    expect(Array.isArray(items)).toBe(true);
    expect(items.length).toBeGreaterThan(0);
  });

  test("every item has the required fields with correct types", () => {
    items.forEach((it) => {
      expect(typeof it.id).toBe("string");
      expect(it.id.length).toBeGreaterThan(0);
      expect(typeof it.name).toBe("string");
      expect(it.name.length).toBeGreaterThan(0);
      expect(Array.isArray(it.aliases)).toBe(true);
      expect(typeof it.group).toBe("string");
      expect(typeof it.img).toBe("string");
      expect(VALID_TIERS).toContain(it.tier);
    });
  });

  test("ids are unique", () => {
    const ids = items.map((it) => it.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("image paths point under img/ and match a real file on disk", () => {
    items.forEach((it) => {
      expect(it.img).toMatch(/^img\//);
      expect(fs.existsSync(path.join(ROOT, it.img))).toBe(true);
    });
  });

  test("has enough items in each tier to fill a full run", () => {
    const byTier = { E: 0, M: 0, H: 0 };
    items.forEach((it) => byTier[it.tier]++);
    // A 60s run pulls Easy early, then Medium, then Hard — every tier must be
    // usable, and there must be plenty for the no-repeat rule (FR-6).
    expect(byTier.E).toBeGreaterThanOrEqual(5);
    expect(byTier.M).toBeGreaterThanOrEqual(3);
    expect(byTier.H).toBeGreaterThanOrEqual(3);
  });

  test("aliases never duplicate the item's own name", () => {
    items.forEach((it) => {
      const lowerAliases = it.aliases.map((a) => a.toLowerCase());
      expect(lowerAliases).not.toContain(it.name.toLowerCase());
    });
  });
});
