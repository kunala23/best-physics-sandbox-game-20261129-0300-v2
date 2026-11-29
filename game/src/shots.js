// Tumbang! Physics Sandbox — scripted screenshot scenes.
//
// `?shot=<name>&seed=<n>` builds a level, plays it forward a fixed number
// of physics steps from a seeded setup, and then sets window.__shotReady so
// the screenshot driver knows the frame is final. The scenes use the same
// builders and the same simulation as live play — nothing is staged with
// drawn-on extras.
(function (global) {
  'use strict';

  var SCENES = {
    // Cover: the tower mid-collapse, a bomb going off at its base.
    collapse: { level: 0, steps: 85, setup: 'collapse' },
    // A bridge half-built over the chasm, toolbar and budget visible.
    build: { level: 1, steps: 20, setup: 'build' },
    // The cart mid-crossing over the gap on a finished bridge. Fewer
    // steps than the tower scene: the cart needs to be over the gap,
    // not already parked on the far cliff.
    flight: { level: 1, steps: 34, setup: 'flight' },
    // Free play: house, swing and balls in motion.
    play: { level: 2, steps: 80, setup: 'play' }
  };

  function applyScene(game, name, seed) {
    var scene = SCENES[name] || SCENES.collapse;
    var rng = global.TumbangRng.makeRng(seed || 7);
    game.loadLevel(scene.level);
    var engine = game.engine;
    var parts = game.parts;
    var world = game.world;
    var cfg = global.TumbangConfig;

    if (scene.setup === 'collapse') {
      // A bomb on the pedestal between the gold blocks, lit to blow
      // mid-scene, and a ball already flying at the crate.
      var bomb = parts.bombAt(650, 540);
      game.armBomb(bomb, 0.35);
      var ball = parts.ballAt(300, 520, 22);
      ball.particles[0].ox = ball.particles[0].x - 11;
      ball.particles[0].oy = ball.particles[0].y + 2;
      // A beam flying off the tower for visible motion.
      parts.plankAt(770, 420, 130, 0.5, 'plank');
      void rng;
    } else if (scene.setup === 'build') {
      // Half a bridge, held while it is built: the left plank is tied to
      // the left anchor, the right plank to the right anchor, a rope sags
      // between them, and materials wait on the left rim.
      var anchors = [];
      for (var ai = 0; ai < parts.parts.length; ai++) {
        if (parts.parts[ai].kind === 'anchor') anchors.push(parts.parts[ai]);
      }
      var anchorL = anchors[0];
      var anchorR = anchors[1];
      var plankL = parts.plankAt(620, cfg.groundY - 22, 180, 0.02, 'plank');
      var plankR = parts.plankAt(770, cfg.groundY - 20, 140, -0.02, 'plank');
      if (anchorL) engine.addConstraint(anchorL.particles[0], plankL.particles[0], { stiff: 1, breakStrain: 0.6, type: 'rope' });
      if (anchorR) engine.addConstraint(anchorR.particles[0], plankR.particles[1], { stiff: 1, breakStrain: 0.6, type: 'rope' });
      var midRope = parts.ropeBetween(700, cfg.groundY - 24, 770, cfg.groundY - 40, 5);
      engine.addConstraint(plankL.particles[1], midRope.particles[0], { stiff: 1, breakStrain: 0.6, type: 'rope' });
      engine.addConstraint(midRope.particles[midRope.particles.length - 1], plankR.particles[0], { stiff: 1, breakStrain: 0.6, type: 'rope' });
      parts.boxAt(470, cfg.groundY - 28, 56, 'wood');
      parts.ballAt(400, cfg.groundY - 20, 18);
      world.spend('beam');
      world.spend('beam');
    } else if (scene.setup === 'flight') {
      // A finished bridge, then the cart launched with speed.
      parts.plankAt(600, cfg.groundY - 12, 130, 0, 'plank');
      parts.plankAt(690, cfg.groundY - 12, 130, 0, 'plank');
      parts.plankAt(780, cfg.groundY - 12, 130, 0, 'plank');
      parts.beamBetween(560, cfg.groundY - 40, 700, cfg.groundY - 14, 'wood', 10);
      parts.beamBetween(820, cfg.groundY - 40, 690, cfg.groundY - 14, 'wood', 10);
      world.spawnCart();
      var cart = world.status().cart;
      if (cart) {
        for (var w = 0; w < cart.wheels.length; w++) {
          var p = cart.wheels[w].p;
          p.ox = p.x - 6;
          p.oy = p.y - 1;
        }
      }
    } else if (scene.setup === 'play') {
      // The swing is already swinging: push the rope's ball sideways.
      for (var bi = 0; bi < parts.parts.length; bi++) {
        var bp = parts.parts[bi];
        if (bp.kind === 'ball') {
          var c = parts.centre(bp);
          if (Math.abs(c.x - 620) < 30 && Math.abs(c.y - 352) < 30) {
            bp.particles[0].ox = bp.particles[0].x - 3;
          }
        }
      }
      var b2 = parts.ballAt(820, 520, 20);
      b2.particles[0].ox = b2.particles[0].x - 8;
      b2.particles[0].oy = b2.particles[0].y + 4;
      void rng;
    }

    // Fixed-step the simulation so the frame is identical every run.
    var dt = 1 / 60;
    for (var i = 0; i < scene.steps; i++) {
      game.stepOnce(dt);
    }
    game.renderFrame();
    global.window.__shotReady = true;
    global.window.__shotScene = name;
    return scene;
  }

  global.TumbangShots = { applyScene: applyScene, SCENES: SCENES };
})(typeof window !== 'undefined' ? window : globalThis);
