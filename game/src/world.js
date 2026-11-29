// Tumbang! Physics Sandbox — levels, goals and scoring.
//
// Each level builds its own static terrain (segments) and starting
// structure from the same part factories the player uses, then watches the
// world every frame for its win condition. Levels are data + a builder, so
// the screenshot scenes can load a level and fast-forward it.
(function (global) {
  'use strict';

  var CFG = null;
  function config() {
    if (!CFG) CFG = global.TumbangConfig;
    return CFG;
  }

  function makeWorld(engine, parts, rng) {
    var levelIndex = 0;
    var level = null;
    var goldParts = [];
    var cart = null;        // {wheels:[c,c], chassis, driving}
    var budgetLeft = 0;
    var bombsLeft = 0;
    var ballsLeft = 0;
    var score = 0;
    var won = false;
    var winText = '';
    var builtCount = 0;
    var brokenCount = 0;
    var elapsed = 0;

    function ground() {
      var cfg = config();
      engine.addSegment(-200, cfg.groundY, 1480, cfg.groundY, 0.7);
    }

    function clearLevel() {
      parts.clearAll();
      engine.segments.length = 0;
      engine.constraints.length = 0;
      engine.particles.length = 0;
      engine.circles.length = 0;
      goldParts = [];
      cart = null;
      won = false;
      winText = '';
      score = 0;
      builtCount = 0;
      brokenCount = 0;
      elapsed = 0;
    }

    // -- Level 1: Menara Runtuh -------------------------------------------
    function buildTower() {
      ground();
      var cfg = config();
      // Pedestal: a stone platform the gold must fall off. Its top is
      // low-friction so a knocked block slides off instead of stopping.
      engine.addSegment(440, 568, 860, 568, 0.4);
      engine.addSegment(440, 568, 440, cfg.groundY, 0.8);
      engine.addSegment(860, 568, 860, cfg.groundY, 0.8);
      // Two gold blocks and a wood crate standing on the pedestal, each
      // resting on the pedestal's top edge alone. Stacked crates are not
      // used here: in this engine a stack of crates transfers its load
      // through corner contacts that fight the constraint solver, and the
      // tower walks itself apart with no player input. Single crates on a
      // flat edge stand still, and a bomb still throws them off.
      var gcr = Math.max(6, 44 * 0.13);
      var g1 = parts.boxAt(600, 568 - gcr - 22, 44, 'gold', { gold: true });
      var g2 = parts.boxAt(700, 568 - gcr - 22, 44, 'gold', { gold: true });
      parts.boxAt(650, 568 - Math.max(6, 60 * 0.13) - 30, 60, 'wood');
      goldParts = [g1, g2];
      // Loose crates on the ground flanking the pedestal.
      parts.boxAt(360, cfg.groundY - Math.max(6, 56 * 0.13) - 28, 56, 'wood');
      parts.boxAt(940, cfg.groundY - Math.max(6, 56 * 0.13) - 28, 56, 'wood');
      // A couple of loose balls lying around for throwing.
      parts.ballAt(250, 628, 20);
      parts.ballAt(1050, 628, 20);
      bombsLeft = 3;
      ballsLeft = 5;
      budgetLeft = 0;
    }

    // -- Level 2: Jembatan --------------------------------------------------
    function buildBridge() {
      ground();
      var cfg = config();
      // Two cliffs with a chasm between x=560 and x=820.
      engine.addSegment(-200, cfg.groundY, 560, cfg.groundY, 0.7);
      engine.addSegment(820, cfg.groundY, 1480, cfg.groundY, 0.7);
      // Cliff faces down into the chasm.
      engine.addSegment(560, cfg.groundY, 560, 800, 0.7);
      engine.addSegment(820, cfg.groundY, 820, 800, 0.7);
      engine.addSegment(560, 800, 820, 800, 0.7);
      // Anchor posts on both rims so ropes have something to hold.
      parts.anchorAt(560, cfg.groundY - 6);
      parts.anchorAt(820, cfg.groundY - 6);
      // A starter plank on the left rim, hinting at the build.
      parts.plankAt(500, cfg.groundY - 8, 110, 0, 'plank');
      budgetLeft = config().bridgeBudget;
      bombsLeft = 0;
      ballsLeft = 0;
    }

    function spawnCart() {
      if (cart) return false;
      var cfg = config();
      var w1 = parts.wheelAt(250, cfg.groundY - 24, 24);
      var w2 = parts.wheelAt(330, cfg.groundY - 24, 24);
      var chassis = parts.beamBetween(250, cfg.groundY - 52, 330, cfg.groundY - 52, 'wood', 12);
      var c1 = engine.addConstraint(w1.particles[0], chassis.particles[0], { stiff: 1, breakStrain: 0.5, type: 'metal' });
      var c2 = engine.addConstraint(w2.particles[0], chassis.particles[1], { stiff: 1, breakStrain: 0.5, type: 'metal' });
      // Diagonals triangulate the frame: without them the chassis only
      // hangs from the wheels by distance and flops underneath them,
      // hidden behind the wheels instead of riding above them.
      var c3 = engine.addConstraint(w1.particles[0], chassis.particles[1], { stiff: 1, breakStrain: 0.5, type: 'metal' });
      var c4 = engine.addConstraint(w2.particles[0], chassis.particles[0], { stiff: 1, breakStrain: 0.5, type: 'metal' });
      chassis.constraints.push(c1, c2, c3, c4);
      cart = { wheels: [w1.wheel, w2.wheel], chassis: chassis, driving: true, crossed: false };
      return true;
    }

    // -- Level 3: Bebas -----------------------------------------------------
    function buildFree() {
      ground();
      var cfg = config();
      // A starter scene: a sturdy one-crate house with a pinned roof, a
      // rope swing and some balls, so free play opens on something alive
      // instead of an empty field.
      var house = parts.boxAt(300, cfg.groundY - 55, 110, 'wood');
      var roof = parts.plankAt(300, cfg.groundY - 116, 170, 0, 'plank');
      engine.addConstraint(roof.particles[0], house.particles[0], { stiff: 1, breakStrain: 0.8, type: 'wood' });
      engine.addConstraint(roof.particles[1], house.particles[1], { stiff: 1, breakStrain: 0.8, type: 'wood' });
      parts.boxAt(900, cfg.groundY - 30, 60, 'stone', { heavy: true });
      parts.ballAt(700, 568, 22);
      parts.ballAt(760, 548, 16);
      // Rope swing: rope pinned to the anchor, ball tied to its free end.
      // The swing's own ties are near-unbreakable so the prop survives
      // its own motion; a bomb will still tear it apart.
      var anchor = parts.anchorAt(620, 180);
      // Start the rope just below the anchor: a tie of zero length would
      // measure infinite strain and snap on the first step.
      var swing = parts.ropeBetween(620, 188, 620, 330, 8, { breakStrain: 0.9 });
      var swingBall = parts.ballAt(620, 352, 18);
      engine.addConstraint(anchor.particles[0], swing.particles[0], { stiff: 1, breakStrain: 1.0, type: 'metal' });
      engine.addConstraint(swing.particles[swing.particles.length - 1], swingBall.particles[0], { stiff: 1, breakStrain: 1.0, type: 'rope' });
      bombsLeft = 99;
      ballsLeft = 99;
      budgetLeft = 999;
    }

    var builders = [buildTower, buildBridge, buildFree];

    function loadLevel(i) {
      levelIndex = i % config().levels.length;
      level = config().levels[levelIndex];
      clearLevel();
      builders[levelIndex]();
      return level;
    }

    function goldList() {
      var out = [];
      for (var i = 0; i < parts.parts.length; i++) {
        if (parts.parts[i].meta && parts.parts[i].meta.gold) out.push(parts.parts[i]);
      }
      return out.length ? out : goldParts;
    }

    function rebindGold() {
      goldParts = goldList();
    }

    function goldFallen() {
      var list = goldList();
      var fallen = 0;
      for (var i = 0; i < list.length; i++) {
        var c = parts.centre(list[i]);
        if (c.y > 568 + 30 || c.x < 430 || c.x > 870) fallen++;
      }
      return fallen;
    }

    function update(dt, events) {
      elapsed += dt;
      for (var i = 0; i < events.length; i++) {
        if (events[i].type === 'break') brokenCount++;
      }
      if (won) return;
      if (level.id === 'tower') {
        var fallen = goldFallen();
        score = fallen * 100 + Math.min(50, brokenCount * 2);
        if (fallen >= goldParts.length) {
          won = true;
          winText = 'Menara runtuh! Semua balok emas jatuh — skor ' + score + '.';
        }
      } else if (level.id === 'bridge') {
        if (cart && cart.driving) {
          for (var w = 0; w < cart.wheels.length; w++) {
            var wheel = cart.wheels[w];
            // Motor: ease the wheel toward a steady rolling speed.
            var vx = wheel.p.x - wheel.p.ox;
            if (vx < 7) wheel.p.ox -= (7 - vx) * 0.5;
            wheel.data.drive = 1;
          }
          var cx = (cart.wheels[0].p.x + cart.wheels[1].p.x) / 2;
          var cy = (cart.wheels[0].p.y + cart.wheels[1].p.y) / 2;
          if (cx > 860 && cy < 745) {
            cart.crossed = true;
            cart.driving = false;
            won = true;
            score = 500 - Math.max(0, (26 - budgetLeft)) * 10;
            winText = 'Gerobak sampai di seberang! Jembatanmu kuat — skor ' + score + '.';
          }
          if (cy > 790) {
            cart.driving = false;
            winText = 'Gerobak jatuh ke jurang. Perkuat jembatan dan coba lagi.';
          }
        }
      }
    }

    function spend(kind) {
      var cost = config().costs[kind] || 1;
      if (level.id === 'bridge') {
        if (budgetLeft < cost) return false;
        budgetLeft -= cost;
      } else if (kind === 'bomb') {
        if (bombsLeft <= 0) return false;
        bombsLeft--;
      } else if (kind === 'ball') {
        if (ballsLeft <= 0) return false;
        ballsLeft--;
      }
      builtCount++;
      return true;
    }

    function status() {
      return {
        level: level,
        levelIndex: levelIndex,
        budgetLeft: budgetLeft,
        bombsLeft: bombsLeft,
        ballsLeft: ballsLeft,
        score: score,
        won: won,
        winText: winText,
        builtCount: builtCount,
        brokenCount: brokenCount,
        goldFallen: goldFallen(),
        goldTotal: goldList().length,
        cart: cart
      };
    }

    return {
      loadLevel: loadLevel,
      spawnCart: spawnCart,
      update: update,
      spend: spend,
      status: status,
      rebindGold: rebindGold,
      get goldParts() { return goldParts; }
    };
  }

  global.TumbangWorld = { makeWorld: makeWorld };
})(typeof window !== 'undefined' ? window : globalThis);
