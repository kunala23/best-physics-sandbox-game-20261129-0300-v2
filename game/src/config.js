// Tumbang! Physics Sandbox — shared tuning, palettes and level definitions.
//
// Every number in this file is our own: no external physics library, no
// copied level. The game runs on a 1280x800 logical playfield; the canvas
// element itself carries those exact dimensions.
(function (global) {
  'use strict';

  var TumbangConfig = {
    // Logical playfield (canvas internal resolution).
    viewWidth: 1280,
    viewHeight: 800,
    groundY: 668,

    // Verlet integration.
    gravity: 1600,          // px / s^2
    substeps: 2,            // physics substeps per 60 Hz frame
    constraintIterations: 6,
    damping: 0.998,         // per-step velocity retention
    maxParticles: 600,

    // Materials: stiffness 0..1, breakStrain = stretch fraction that snaps.
    materials: {
      wood:  { stiff: 0.92, breakStrain: 0.24, color: '#a9742f', dark: '#7d5220', light: '#d9a45e' },
      plank: { stiff: 0.86, breakStrain: 0.21, color: '#bd8a42', dark: '#8f6528', light: '#e2b06a' },
      metal: { stiff: 1.0,  breakStrain: 0.11, color: '#8d9aa8', dark: '#5f6d7c', light: '#c3d0dc' },
      rope:  { stiff: 0.62, breakStrain: 0.48, color: '#d8c49a', dark: '#a68f5e', light: '#efe0b8' },
      gold:  { stiff: 0.95, breakStrain: 0.32, color: '#f2c230', dark: '#b8860b', light: '#ffe27a' },
      stone: { stiff: 1.0,  breakStrain: 0.09, color: '#9a938a', dark: '#6e675f', light: '#c4bdb2' }
    },

    // Part costs in build budget (bridge level).
    costs: { beam: 1, plank: 1, box: 2, ball: 1, wheel: 3, rope: 1, bomb: 2 },
    bridgeBudget: 26,

    // Challenge levels. Each level is a small script the world builder runs.
    levels: [
      {
        id: 'tower',
        name: 'Menara Runtuh',
        goal: 'Jatuhkan semua balok emas dari panggung — bom dan bola boleh dipakai.',
        hint: 'Seret bom ke dekat menara, lalu klik untuk meledakkannya. Balok emas harus jatuh dari panggung.',
        bombs: 3,
        balls: 5,
        timeLimit: 0
      },
      {
        id: 'bridge',
        name: 'Jembatan',
        goal: 'Bangun jembatan menyeberangi jurang, lalu kirim gerobak sampai ke seberang.',
        hint: 'Balok kayu dan tali saja. Anggaran 26 bagian. Tekan KIRIM GEROBAK saat jembatan siap.',
        bombs: 0,
        balls: 0,
        timeLimit: 0
      },
      {
        id: 'free',
        name: 'Bebas',
        goal: 'Bangun apa saja. Runtuhkan apa saja. Tidak ada skor — cuma fisika.',
        hint: 'Pilih alat di kiri, klik-seret untuk membangun. Tarik bagian dengan mouse untuk menggoyangnya.',
        bombs: 99,
        balls: 99,
        timeLimit: 0
      }
    ],

    // Colours for the scene.
    palette: {
      skyTop: '#6fbde8',
      skyBottom: '#dceffb',
      hillFar: '#a3cf8a',
      hillNear: '#79ac63',
      grass: '#57a047',
      dirt: '#86683f',
      dirtDark: '#6b4f30',
      ui: '#20303c',
      uiAccent: '#ffb020'
    }
  };

  global.TumbangConfig = TumbangConfig;
})(typeof window !== 'undefined' ? window : globalThis);
