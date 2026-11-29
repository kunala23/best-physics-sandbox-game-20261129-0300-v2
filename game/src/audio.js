// Tumbang! Physics Sandbox — synthesised sound effects (Web Audio only).
// No audio files: every thud, snap and boom is built from oscillators and
// filtered noise at run time. Silent until the first user gesture, as the
// browser requires, and silent in screenshot mode.
(function (global) {
  'use strict';

  function makeAudio() {
    var ctx = null;
    var enabled = true;
    var muted = false;

    function ensure() {
      if (ctx) return ctx;
      try {
        var AC = global.AudioContext || global.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      } catch (e) {
        ctx = null;
      }
      return ctx;
    }

    function unlock() {
      var c = ensure();
      if (c && c.state === 'suspended') c.resume().catch(function () {});
    }

    function noiseBuffer(c, seconds) {
      var len = Math.floor(c.sampleRate * seconds);
      var buf = c.createBuffer(1, len, c.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      return buf;
    }

    function burst(opts) {
      if (muted || !enabled) return;
      var c = ensure();
      if (!c) return;
      try {
        var t = c.currentTime;
        var osc = c.createOscillator();
        var gain = c.createGain();
        osc.type = opts.wave || 'sine';
        osc.frequency.setValueAtTime(opts.from || 120, t);
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to || 40), t + opts.dur);
        gain.gain.setValueAtTime(opts.vol || 0.25, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + opts.dur);
        osc.connect(gain).connect(c.destination);
        osc.start(t);
        osc.stop(t + opts.dur + 0.02);
        if (opts.noise) {
          var src = c.createBufferSource();
          src.buffer = noiseBuffer(c, opts.dur);
          var filter = c.createBiquadFilter();
          filter.type = opts.noiseType || 'lowpass';
          filter.frequency.value = opts.noiseFreq || 800;
          var ng = c.createGain();
          ng.gain.setValueAtTime(opts.noiseVol || 0.2, t);
          ng.gain.exponentialRampToValueAtTime(0.001, t + opts.dur);
          src.connect(filter).connect(ng).connect(c.destination);
          src.start(t);
          src.stop(t + opts.dur + 0.02);
        }
      } catch (e) { /* audio is decoration; never break the game */ }
    }

    function thud(strength) {
      burst({ from: 120, to: 48, dur: 0.15, vol: 0.12 + 0.25 * strength, noise: true, noiseFreq: 520, noiseVol: 0.10 * strength });
    }

    function snap() {
      burst({ wave: 'square', from: 880, to: 320, dur: 0.07, vol: 0.14, noise: true, noiseType: 'highpass', noiseFreq: 2100, noiseVol: 0.12 });
    }

    function boom() {
      burst({ from: 95, to: 30, dur: 0.7, vol: 0.5, noise: true, noiseFreq: 320, noiseVol: 0.4 });
    }

    function click() {
      burst({ wave: 'triangle', from: 700, to: 540, dur: 0.05, vol: 0.08 });
    }

    function win() {
      var c = ensure();
      if (!c || muted || !enabled) return;
      try {
        var notes = [523, 659, 784, 1046, 1318];
        for (var i = 0; i < notes.length; i++) {
          var t = c.currentTime + i * 0.1;
          var osc = c.createOscillator();
          var gain = c.createGain();
          osc.type = 'triangle';
          osc.frequency.value = notes[i];
          gain.gain.setValueAtTime(0.15, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
          osc.connect(gain).connect(c.destination);
          osc.start(t);
          osc.stop(t + 0.25);
        }
      } catch (e) {}
    }

    return {
      unlock: unlock,
      thud: thud,
      snap: snap,
      boom: boom,
      click: click,
      win: win,
      setMuted: function (m) { muted = !!m; },
      isMuted: function () { return muted; },
      setEnabled: function (e) { enabled = !!e; }
    };
  }

  global.TumbangAudio = { makeAudio: makeAudio };
})(typeof window !== 'undefined' ? window : globalThis);
