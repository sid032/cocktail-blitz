const { bootGame } = require("./helpers");

// Drives a full run through the real DOM to exercise the engine's lifecycle:
// preload -> play -> countdown -> questions -> answering -> results.

let b;
const $ = (id) => document.getElementById(id);
const answerButtons = () =>
  Array.prototype.slice.call(document.querySelectorAll(".btn-answer"));

// countdown: 3 -> 2 -> 1 (COUNTDOWN_TICK_MS each) then GO! (420ms) -> startRun
const COUNTDOWN_MS = 640 * 3 + 420;
const FEEDBACK_MS = 520;
const RUN_MS = 60 * 1000;

function startPlaying() {
  jest.advanceTimersByTime(8000); // slow-network safety unlocks Play
  $("btn-play").click();
  jest.advanceTimersByTime(COUNTDOWN_MS);
}

function correctIndex() {
  const cur = b.state().current;
  return cur.choices.indexOf(cur.answer);
}

beforeEach(() => {
  window.localStorage.clear();
  jest.useFakeTimers();
  b = bootGame();
});

afterEach(() => {
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
});

test("Play is disabled until preloading reports ready", () => {
  expect($("btn-play").disabled).toBe(true);
  jest.advanceTimersByTime(8000);
  expect($("btn-play").disabled).toBe(false);
});

test("pressing Play runs the countdown then reveals a question", () => {
  startPlaying();
  const run = b.state();
  expect(run.phase).toBe("playing");
  expect($("screen-game").hidden).toBe(false);
  expect(run.current.choices.length).toBeGreaterThanOrEqual(1);
  expect($("photo").getAttribute("src")).toBe(run.current.answer.img);
});

test("a correct answer increments score and streak", () => {
  startPlaying();
  answerButtons()[correctIndex()].click();

  const run = b.state();
  expect(run.score).toBe(1);
  expect(run.streak).toBe(1);
  expect($("score").textContent).toBe("1");

  // second correct answer arms the streak badge (>= 2)
  jest.advanceTimersByTime(FEEDBACK_MS);
  answerButtons()[correctIndex()].click();
  expect(b.state().score).toBe(2);
  expect($("streak").hidden).toBe(false);
  expect($("streak-n").textContent).toBe("x2");
});

test("a wrong answer records a miss and resets the streak", () => {
  startPlaying();
  answerButtons()[correctIndex()].click(); // build a streak of 1
  jest.advanceTimersByTime(FEEDBACK_MS);

  const wrong = (correctIndex() + 1) % answerButtons().length;
  answerButtons()[wrong].click();

  const run = b.state();
  expect(run.streak).toBe(0);
  expect(run.misses).toHaveLength(1);
  expect($("streak").hidden).toBe(true);
});

test("a locked question ignores a second tap (double-tap guard)", () => {
  startPlaying();
  const idx = correctIndex();
  answerButtons()[idx].click();
  const scoreAfterFirst = b.state().score;
  answerButtons()[idx].click(); // still locked, before feedback resolves
  expect(b.state().score).toBe(scoreAfterFirst);
});

test("running out of time ends the run and shows results", () => {
  startPlaying();
  answerButtons()[correctIndex()].click();
  jest.advanceTimersByTime(RUN_MS); // burn the whole clock

  expect(b.state().phase).toBe("done");
  expect($("screen-results").hidden).toBe(false);
  expect($("screen-game").hidden).toBe(true);
  // a played run unlocks the hard tier for next time (FR-10a)
  expect(b.store.get("played", false)).toBe(true);
});

test("backgrounding the tab mid-run abandons it (no pause-cheating)", () => {
  startPlaying();
  Object.defineProperty(document, "hidden", { value: true, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));

  expect(b.state()).toBeNull();
  expect($("screen-start").hidden).toBe(false);
  Object.defineProperty(document, "hidden", { value: false, configurable: true });
});
