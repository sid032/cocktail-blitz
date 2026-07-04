"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");

function readFile(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

// Extract just the <body> markup from index.html so the game scripts can find
// every element they query during boot().
function bodyMarkup() {
  const html = readFile("index.html");
  const match = html.match(/<body>([\s\S]*?)<\/body>/i);
  if (!match) throw new Error("could not locate <body> in index.html");
  // Drop the <script> tags — we load those ourselves in a controlled order.
  return match[1].replace(/<script[\s\S]*?<\/script>/gi, "");
}

// Boot the real game engine inside the current jsdom document and return the
// window.__blitz testing hook. Each call gives a fresh document + storage.
function bootGame() {
  document.documentElement.innerHTML = "<head></head><body>" + bodyMarkup() + "</body>";

  // confetti is a vendored dependency loaded before the game in index.html.
  window.confetti = jest.fn();

  // jsdom doesn't implement scrollTo; showScreen calls it on every transition.
  window.scrollTo = function () {};

  // jsdom doesn't implement matchMedia; the engine reads it once at boot.
  if (!window.matchMedia) {
    window.matchMedia = function () {
      return { matches: false, addEventListener: function () {}, removeEventListener: function () {} };
    };
  }

  // Load the three source files in order via require so Jest instruments them
  // for coverage. Under jsdom, window/document/localStorage/etc. are globals, so
  // the browser scripts run as-is; config must land before game.js reads it.
  // resetModules re-runs each file (and its boot()) on every bootGame() call.
  jest.resetModules();
  ["../config.js", "../data/items.js", "../game.js"].forEach(function (rel) {
    require(rel);
  });

  return window.__blitz;
}

module.exports = { bootGame, readFile, ROOT };
