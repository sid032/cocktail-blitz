---
artifact: prd
version: "1.0"
created: 2026-06-12
status: draft
---

# PRD: Cocktail Blitz — 60-Second Cocktail Identification Game

## Overview

### Problem Statement

Cocktail Blitz is the sister game to Pastry Blitz (see [PRD-pastry-blitz.md](PRD-pastry-blitz.md)). The thesis is identical: beautiful photography *is* the gameplay. Cocktails are an even stronger fit for visual identification than pastries — glassware, color, and garnish are distinctive signals that reward real knowledge (a Negroni and an Old Fashioned read very differently to a trained eye), while classics like the Margarita and Mojito give every player a foothold.

Building a sister title also validates that the Blitz format is a *franchise*: one game engine, one design system, multiple content packs.

### Solution Summary

A mobile-first web game sharing the Pastry Blitz engine and ruleset. The player gets **60 seconds** to identify as many cocktails as possible. Each round shows one **high-resolution photo** and **three multiple-choice names**; correct = **+1**, wrong = 0, instant advance either way. Results show score, personal best, a **mock global leaderboard** with arcade-style name entry on qualifying, and a collapsible **"What you missed"** recap. Presentation is **bold game-show energy** with a night-bar twist: dark backdrop, neon accents — a deliberate palette contrast to Pastry Blitz so the two games feel like siblings, not clones.

### Target Users

- **Primary:** Casual mobile players looking for a 1–2 minute pick-up-and-play game.
- **Secondary:** Cocktail enthusiasts, bartenders, and home mixologists who want to flex on the hard tier (Vieux Carré, Hanky Panky, Last Word).
- **Tertiary:** Demo audiences evaluating the Blitz engine as a reusable franchise.

## Goals & Success Metrics

### Goals

1. Deliver the same instantly-understandable 60-second loop as Pastry Blitz with zero new onboarding concepts.
2. Prove the engine is content-pack reusable: same rules, same screens, different theme and data.
3. Make cocktail identification feel fair from photos alone — glass, color, and garnish must carry the answer.

### Success Metrics

| Metric | Current Baseline | Target | Timeline |
|--------|-----------------|--------|----------|
| Time from page load to first playable game | n/a | < 3 seconds on 4G mobile | At launch |
| First-time player completes a full 60s run without confusion | n/a | 9 of 10 playtesters | At launch |
| Players who immediately start a second run | n/a | ≥ 60% of playtesters | At launch |
| Median questions answered per 60s run | n/a | 15–25 | At launch |
| Image load delay visible to player mid-game | n/a | 0 occurrences (preloading) | At launch |

### Non-Goals

- Real multi-user competition, accounts, or server-synced leaderboards.
- Recipes, ABV info, or education content beyond the answer reveal — this is an arcade game, not a bartending course.
- Age gating or drinking-promotion mechanics; the game depicts drinks, never consumption, and contains no purchase or venue integration.
- Native apps; browser only.

## User Stories

Identical to Pastry Blitz US-1 through US-9, with "pastry/dessert" replaced by "cocktail." No new stories — by design. The one content-specific addition:

| ID | User Story | Priority |
|----|-----------|----------|
| US-10 | As a cocktail enthusiast, I want visually-similar drinks (e.g. Daiquiri vs. Gimlet) used as wrong answers in late questions so that a top score proves real knowledge of glassware, color, and garnish. | P1 |

## Scope

### In Scope

- 60-second blitz mode — identical ruleset to Pastry Blitz (FR-1–FR-8 inherited).
- Curated image library: **150+ cocktail photos**, uniform square dimensions.
- Difficulty ramp with Hard tier gated behind the first completed run (FR-10/10a inherited).
- Similarity-aware distractors built on cocktail families (sours, tiki, martini-style, highballs, creamy, coffee, stirred-spirit-forward) — covers US-10.
- Mock global leaderboard with cocktail-themed seeded player names; arcade name entry on qualify.
- Collapsible "What you missed" results recap (FR-24a–c inherited).
- Personal best, leaderboard, and first-run-flag persistence via `localStorage`.
- Night-bar game-show theme: dark backdrop, neon accent palette, oversized timer, confetti on personal best.
- Mobile-first responsive layout; full offline play after first load; image preloading.

### Out of Scope

- Everything out of scope for Pastry Blitz (backend, accounts, sound, sharing, localization).
- Drink recipes, ingredient lists, or "how to make it" content.
- Brand-specific drinks or sponsored placements.

### Future Considerations

- **Cross-game profile** — one identity and a combined trophy room across Blitz titles; deferred until a third content pack proves the franchise.
- **Mocktail pack** — alcohol-free variant of the same engine; pure content work once the engine ships.
- **Daily challenge and sound design** — inherited from the Pastry Blitz future list.

## Solution Design

### Functional Requirements

The Pastry Blitz functional spec (FR-1 through FR-31, including FR-10a and FR-24a–c) applies in full, with "pastry/dessert" read as "cocktail." Deltas and content-specific requirements:

#### Content & Imagery (replaces FR-25–FR-27)

- CFR-1: The image library MUST contain at least 150 photos of distinct cocktails spanning the classic canon (IBA-style classics), tiki, modern classics, party staples, and regional specialties.
- CFR-2: All photos MUST share identical pixel dimensions and aspect ratio so layout never shifts; sourced from a free image library (TheCocktailDB) with source records kept per image.
- CFR-3: Each photo MUST show the drink in its canonical presentation (correct glassware and signature garnish where one exists) — presentation is the gameplay signal.
- CFR-4: Items carry metadata: canonical name, alias group (e.g. Cuba Libre = Rum and Coke; Daiquiri / Frozen Daiquiri treated as one alias group), base spirit, family (sour, tiki, highball, stirred, creamy, coffee, spritz, shot), and difficulty tier.
- CFR-5: A distractor MUST never be an alias of the correct answer; late-game distractors draw preferentially from the same family or same glassware profile (covers US-10).

#### Theme delta

- CFR-6: Cocktail Blitz uses a dark "night bar" variant of the shared game-show design system: near-black backdrop, neon accents, identical layout, type scale, and motion language to Pastry Blitz. A player who has played one game must need zero relearning for the other.

### User Experience

Screen flow, layout, and interaction model are identical to Pastry Blitz (Start → countdown → Game → Results → [Name entry] → Leaderboard). Tagline: "Name that drink. 60 seconds. Go." Photography remains the hero; the dark theme exists to make drink colors and neon accents pop.

### Edge Cases

All Pastry Blitz edge cases apply (tier exhaustion fallback, expiry during feedback, tab backgrounding abandons run, storage unavailable, leaderboard ties, double-tap lock, slow first load). One content-specific addition:

| Scenario | Expected Behavior |
|----------|------------------|
| Two cocktails are visually near-identical in photos (e.g. Margarita vs. Daiquiri in identical glassware) | Curation pass must ensure each photo carries at least one distinguishing signal (glass, color, garnish); if a photo is genuinely indistinguishable, the visually-identical name is added to its alias-exclusion list so it cannot appear as that photo's distractor |

## Technical Considerations

### Constraints

- Shares the Pastry Blitz engine: entirely client-side, no runtime network calls, offline after first load.
- Built as a sibling standalone app in this repo; the engine should diverge only in theme tokens and the content manifest.
- Asset budget identical (~≤ 15 MB, responsive compression, preload-then-lazy strategy).

### Integration Points

- None at runtime. Build-time content pipeline downloads from TheCocktailDB, normalizes to uniform square dimensions, and records source per image.

### Data Requirements

- **Content manifest:** `{ id, name, aliases[], base, family, difficulty, imagePath, source }`.
- **Persisted (`localStorage`, keys namespaced per game):** personal best, last-used name, leaderboard state, has-completed-first-run flag. The two games MUST NOT share or overwrite each other's storage.
- **Seed data:** 10 fictional leaderboard entries, scores spanning ~8–26.

## Dependencies & Risks

### Dependencies

| Dependency | Owner | Status | Impact if Delayed |
|------------|-------|--------|-------------------|
| Pastry Blitz engine (game loop, results, leaderboard, persistence) | Eng | In development | Cocktail Blitz is a reskin + content pack of this engine; blocked without it |
| Curated 150+ cocktail image set with family/difficulty metadata | Shuai / content pass | Not started | Playable with placeholders; launch blocked |
| Confetti library (canvas-confetti, vendored) | Eng | Decided | Cosmetic only |

### Risks

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Source photos show non-canonical presentation (wrong glass/garnish), making questions unfair | M | H | Curation review per image; cut or alias-exclude ambiguous photos (see edge case) |
| Many cocktails look alike as photos, compressing effective difficulty | M | M | Lean on family-aware distractors; keep visually-distinctive drinks over photogenic duplicates during curation |
| Dark theme reduces photo pop or text contrast | L | M | Photos sit on elevated cards; maintain WCAG AA contrast for all text and states |
| Engine divergence between the two games over time | M | M | Single engine codebase pattern; only theme tokens and manifest differ |

## Timeline & Milestones

| Milestone | Description | Target |
|-----------|-------------|--------|
| M1 — Engine inherited | Pastry Blitz engine running with 10 placeholder cocktail images | Phase 1 |
| M2 — Content complete | 150+ curated cocktail images with family/difficulty metadata, smart distractors | Phase 2 |
| M3 — Theme & polish | Night-bar theme applied; juice, edge cases, namespaced persistence verified | Phase 3 |
| Launch | Playtest pass against success metrics; ship alongside Pastry Blitz | Phase 4 |

## Open Questions

None — all format decisions were resolved in the Pastry Blitz PRD v1.1 and are inherited here.

## Appendix

### Related Documents

- [PRD-pastry-blitz.md](PRD-pastry-blitz.md) — parent spec; FR numbering referenced throughout
- Design Specs — shared Blitz design system, to be created at M3
- Technical Design — to be created at M1

### Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-06-12 | Shuai Feng (drafted with Claude) | Initial draft as sister title to Pastry Blitz |
