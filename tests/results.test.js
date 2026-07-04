const { bootGame } = require("./helpers");

const $ = (id) => document.getElementById(id);
const answerButtons = () =>
  Array.prototype.slice.call(document.querySelectorAll(".btn-answer"));
const COUNTDOWN_MS = 640 * 3 + 420;
const FEEDBACK_MS = 520;
const RUN_MS = 60 * 1000;

let b;

function startPlaying() {
  jest.advanceTimersByTime(8000);
  $("btn-play").click();
  jest.advanceTimersByTime(COUNTDOWN_MS);
}
function correctIndex() {
  const cur = b.state().current;
  return cur.choices.indexOf(cur.answer);
}
function answerCorrect() {
  answerButtons()[correctIndex()].click();
  jest.advanceTimersByTime(FEEDBACK_MS);
}
function answerWrong() {
  const wrong = (correctIndex() + 1) % answerButtons().length;
  answerButtons()[wrong].click();
  jest.advanceTimersByTime(FEEDBACK_MS);
}

describe("results screen after a finished run", () => {
  beforeEach(() => {
    window.localStorage.clear();
    jest.useFakeTimers();
    b = bootGame();
    startPlaying();
    answerCorrect();
    answerCorrect();
    answerWrong(); // one miss for the recap
    jest.advanceTimersByTime(RUN_MS);
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  test("shows the results screen with the final score", () => {
    expect($("screen-results").hidden).toBe(false);
    expect($("final-score").textContent).toBe("2");
  });

  test("a first scoring run is celebrated as a new best and stored", () => {
    expect($("best-line").innerHTML).toContain("NEW BEST");
    expect(window.confetti).toHaveBeenCalled();
    expect(b.store.get("best", null)).toBe(2);
  });

  test("a sub-leaderboard score shows the chase-the-board gap line", () => {
    expect($("qualify").hidden).toBe(true);
    expect($("gap-line").hidden).toBe(false);
    expect($("gap-line").textContent).toMatch(/from the board/);
  });

  test("renders the recap of missed items", () => {
    expect($("recap").hidden).toBe(false);
    expect($("recap-summary").textContent).toBe("What you missed (1)");
    expect($("recap-list").querySelectorAll("li")).toHaveLength(1);
  });

  test("renders the full seeded leaderboard", () => {
    expect($("results-board").querySelectorAll("li")).toHaveLength(10);
  });
});

describe("qualifying for the leaderboard", () => {
  beforeEach(() => {
    window.localStorage.clear();
    jest.useFakeTimers();
    b = bootGame();
    // A short board means any point scored makes the cut.
    b.saveBoard([{ name: "Solo", score: 3, you: false }]);
    startPlaying();
    answerCorrect();
    jest.advanceTimersByTime(RUN_MS);
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  test("shows the qualify form with the earned rank", () => {
    expect($("qualify").hidden).toBe(false);
    expect($("qualify-title").textContent).toMatch(/You made the board! #\d+/);
    expect($("gap-line").hidden).toBe(true);
  });
});

describe("claiming a leaderboard spot", () => {
  beforeEach(() => {
    window.localStorage.clear();
    b = bootGame();
  });

  test("a valid name inserts the player onto the board and hides the form", () => {
    b._setRun({ qualifies: true, score: 25 });
    $("qualify").hidden = false;
    $("name-input").value = "Tester";
    $("name-form").dispatchEvent(new Event("submit", { cancelable: true }));

    const board = b.loadBoard();
    const mine = board.find((e) => e.you);
    expect(mine).toMatchObject({ name: "Tester", score: 25, you: true });
    expect(board.length).toBeLessThanOrEqual(10);
    expect($("qualify").hidden).toBe(true);
    expect(b.store.get("name", "")).toBe("Tester");
  });

  test("a too-short name is rejected and nothing is saved", () => {
    b._setRun({ qualifies: true, score: 25 });
    $("qualify").hidden = false;
    $("name-input").value = "A";
    $("name-form").dispatchEvent(new Event("submit", { cancelable: true }));

    expect(b.loadBoard().some((e) => e.you)).toBe(false);
    expect($("qualify").hidden).toBe(false);
  });

  test("skipping records no entry and hides the form (FR-21)", () => {
    b._setRun({ qualifies: true, score: 25 });
    $("qualify").hidden = false;
    $("btn-skip-name").click();

    expect(b.state().qualifies).toBe(false);
    expect($("qualify").hidden).toBe(true);
    expect(b.loadBoard().some((e) => e.you)).toBe(false);
  });
});
