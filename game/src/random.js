// Tumbang! Physics Sandbox — small seeded RNG (mulberry32) so every
// scripted scene and screenshot setup replays exactly the same way.
(function (global) {
  'use strict';

  function makeRng(seed) {
    var state = (seed >>> 0) || 1;
    function next() {
      state |= 0;
      state = (state + 0x6D2B79F5) | 0;
      var t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return {
      next: next,
      range: function (lo, hi) { return lo + (hi - lo) * next(); },
      int: function (lo, hi) { return Math.floor(lo + (hi - lo + 1) * next()); },
      pick: function (arr) { return arr[Math.floor(next() * arr.length)]; },
      chance: function (p) { return next() < p; }
    };
  }

  global.TumbangRng = { makeRng: makeRng };
})(typeof window !== 'undefined' ? window : globalThis);
