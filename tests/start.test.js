const { bootGame } = require("./helpers");

const $ = (id) => document.getElementById(id);

let b;

beforeEach(() => {
  window.localStorage.clear();
  b = bootGame();
});

describe("start screen", () => {
  test("boot fills in the branded title, tagline and best score", () => {
    expect($("title-emoji").textContent).toBe(window.BLITZ_CONFIG.emoji);
    expect($("tagline").textContent).toBe(window.BLITZ_CONFIG.tagline);
    expect($("title-main").innerHTML).toContain("accent");
    expect($("start-best").textContent).toBe("\u2014"); // em dash when no best yet
  });

  test("start screen reflects a stored personal best", () => {
    b.store.set("best", 17);
    bootGame(); // reboot reads the stored value
    expect($("start-best").textContent).toBe("17");
  });

  test("the leaderboard sheet opens, renders seeds, and closes", () => {
    expect($("board-sheet").hidden).toBe(true);
    $("btn-show-board").click();
    expect($("board-sheet").hidden).toBe(false);
    expect($("start-board").querySelectorAll("li")).toHaveLength(10);

    $("btn-close-board").click();
    expect($("board-sheet").hidden).toBe(true);
  });

  test("clicking the sheet backdrop closes it, clicking the card does not", () => {
    $("btn-show-board").click();
    // click originating on the card should not close the sheet
    $("start-board").dispatchEvent(new Event("click", { bubbles: true }));
    expect($("board-sheet").hidden).toBe(false);
    // click on the backdrop itself closes it
    $("board-sheet").click();
    expect($("board-sheet").hidden).toBe(true);
  });

  test("the Home button returns to the start screen", () => {
    $("btn-home").click();
    expect($("screen-start").hidden).toBe(false);
    expect($("screen-game").hidden).toBe(true);
    expect($("screen-results").hidden).toBe(true);
  });
});
