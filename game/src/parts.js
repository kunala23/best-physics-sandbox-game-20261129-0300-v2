// Tumbang! Physics Sandbox — part factories.
//
// A "part" is a small assembly of engine particles + constraints plus the
// rendering facts (material, thickness, radius). Every part the player
// builds is described by a plain descriptor {kind, ...} so undo is just
// "rebuild from the descriptor list", and the scripted screenshot scenes
// reuse the same builders as the player does.
(function (global) {
  'use strict';

  var CFG = null;
  function config() {
    if (!CFG) CFG = global.TumbangConfig;
    return CFG;
  }

  function makeParts(engine) {
    var parts = [];   // {id, kind, material, particles, constraints, circles, meta}

    function register(kind, material, plist, clist, circles, meta) {
      var part = {
        id: parts.length + 1,
        kind: kind,
        material: material,
        particles: plist,
        constraints: clist,
        circles: circles || [],
        meta: meta || {}
      };
      // Tag every particle with its part so the engine can skip a box's
      // own edges when it collides its corners against box edges.
      for (var i = 0; i < plist.length; i++) plist[i].part = part;
      parts.push(part);
      return part;
    }

    function mat(name) {
      return config().materials[name] || config().materials.wood;
    }

    function beamBetween(x1, y1, x2, y2, materialName, thick) {
      var m = mat(materialName);
      // Endpoints carry a small collision radius so beams rest on the
      // ground instead of sinking through it.
      var a = engine.addParticle(x1, y1, { invMass: 1, r: 5 });
      var b = engine.addParticle(x2, y2, { invMass: 1, r: 5 });
      var c = engine.addConstraint(a, b, { stiff: m.stiff, breakStrain: m.breakStrain, type: materialName });
      return register('beam', materialName, [a, b], [c], [], {
        thick: thick || 10,
        length: Math.hypot(x2 - x1, y2 - y1)
      });
    }

    function plankAt(x, y, len, angle, materialName) {
      var dx = Math.cos(angle) * len / 2, dy = Math.sin(angle) * len / 2;
      return beamBetween(x - dx, y - dy, x + dx, y + dy, materialName || 'plank', 12);
    }

    function boxAt(x, y, size, materialName, opts) {
      opts = opts || {};
      var m = mat(materialName);
      var h = size / 2;
      var inv = opts.heavy ? 0.5 : 1;
      // Corners are small circles: that is what lets boxes rest on the
      // ground and stack on each other. They are NOT registered in the
      // engine's circle list: a corner's collision radius is used by the
      // segment/edge pass (ground, pedestal, and other boxes' top edges),
      // and registering them as circles too would double-support every
      // stack — edge pushes and circle pushes fighting each other, which
      // pumps energy into the stack and walks it apart. One support
      // mechanism per contact: edges.
      var cr = Math.max(6, size * 0.13);
      var p1 = engine.addParticle(x - h, y - h, { invMass: inv, r: cr });
      var p2 = engine.addParticle(x + h, y - h, { invMass: inv, r: cr });
      var p3 = engine.addParticle(x + h, y + h, { invMass: inv, r: cr });
      var p4 = engine.addParticle(x - h, y + h, { invMass: inv, r: cr });
      var cornerCircles = [];
      var cs = [
        engine.addConstraint(p1, p2, { stiff: m.stiff, breakStrain: m.breakStrain, type: materialName }),
        engine.addConstraint(p2, p3, { stiff: m.stiff, breakStrain: m.breakStrain, type: materialName }),
        engine.addConstraint(p3, p4, { stiff: m.stiff, breakStrain: m.breakStrain, type: materialName }),
        engine.addConstraint(p4, p1, { stiff: m.stiff, breakStrain: m.breakStrain, type: materialName }),
        engine.addConstraint(p1, p3, { stiff: m.stiff, breakStrain: m.breakStrain, type: materialName }),
        engine.addConstraint(p2, p4, { stiff: m.stiff, breakStrain: m.breakStrain, type: materialName })
      ];
      // An invisible hub particle in the middle, tied to two opposite
      // corners, keeps the box from shearing into a flat diamond.
      var hub = engine.addParticle(x, y, { invMass: inv, r: 0 });
      var hubCs = [
        engine.addConstraint(hub, p1, { stiff: 1, breakStrain: 0.5, type: materialName }),
        engine.addConstraint(hub, p3, { stiff: 1, breakStrain: 0.5, type: materialName })
      ];
      var part = register('box', materialName, [p1, p2, p3, p4, hub], cs.concat(hubCs), cornerCircles, {
        size: size, gold: !!opts.gold, heavy: !!opts.heavy
      });
      part.hub = hub;
      return part;
    }

    function ballAt(x, y, r, opts) {
      opts = opts || {};
      var p = engine.addParticle(x, y, { invMass: opts.heavy ? 0.4 : 0.8, r: r });
      p.kind = 'ball';
      var c = engine.addCircle(p, r, 'ball', { bouncy: true });
      return register('ball', 'stone', [p], [], [c], { radius: r, heavy: !!opts.heavy });
    }

    function wheelAt(x, y, r) {
      var p = engine.addParticle(x, y, { invMass: 0.7, r: r });
      p.kind = 'wheel';
      var c = engine.addCircle(p, r, 'wheel', { drive: 0 });
      var part = register('wheel', 'metal', [p], [], [c], { radius: r });
      part.wheel = c;
      return part;
    }

    function ropeBetween(x1, y1, x2, y2, links, opts) {
      opts = opts || {};
      var m = mat('rope');
      var pts = [];
      var cs = [];
      var prev = null;
      for (var i = 0; i <= links; i++) {
        var t = i / links;
        var p = engine.addParticle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, { invMass: 1, r: 3 });
        p.kind = 'rope';
        pts.push(p);
        if (prev) {
          cs.push(engine.addConstraint(prev, p, { stiff: m.stiff, breakStrain: opts.breakStrain != null ? opts.breakStrain : m.breakStrain, type: 'rope' }));
        }
        prev = p;
      }
      return register('rope', 'rope', pts, cs, [], { links: links });
    }

    function bombAt(x, y) {
      var p = engine.addParticle(x, y, { invMass: 0.9, r: 16 });
      p.kind = 'bomb';
      var c = engine.addCircle(p, 16, 'bomb', { fuse: -1 });
      var part = register('bomb', 'stone', [p], [], [c], { radius: 16, fuse: -1 });
      part.bomb = c;
      return part;
    }

    function anchorAt(x, y) {
      var p = engine.addParticle(x, y, { pinned: true, r: 6 });
      p.kind = 'anchor';
      return register('anchor', 'metal', [p], [], [], { radius: 6 });
    }

    function removePart(part) {
      for (var i = 0; i < part.constraints.length; i++) {
        var c = part.constraints[i];
        var idx = engine.constraints.indexOf(c);
        if (idx >= 0) engine.constraints.splice(idx, 1);
      }
      for (var j = 0; j < part.particles.length; j++) {
        var p = part.particles[j];
        var ci = engine.circles.findIndex(function (cc) { return cc.p === p; });
        if (ci >= 0) engine.circles.splice(ci, 1);
        var pi = engine.particles.indexOf(p);
        if (pi >= 0) engine.particles.splice(pi, 1);
      }
      var k = parts.indexOf(part);
      if (k >= 0) parts.splice(k, 1);
    }

    function clearAll() {
      while (parts.length) removePart(parts[parts.length - 1]);
    }

    function centre(part) {
      var sx = 0, sy = 0;
      for (var i = 0; i < part.particles.length; i++) {
        sx += part.particles[i].x; sy += part.particles[i].y;
      }
      var n = Math.max(1, part.particles.length);
      return { x: sx / n, y: sy / n };
    }

    return {
      parts: parts,
      beamBetween: beamBetween,
      plankAt: plankAt,
      boxAt: boxAt,
      ballAt: ballAt,
      wheelAt: wheelAt,
      ropeBetween: ropeBetween,
      bombAt: bombAt,
      anchorAt: anchorAt,
      removePart: removePart,
      clearAll: clearAll,
      centre: centre
    };
  }

  global.TumbangParts = { makeParts: makeParts };
})(typeof window !== 'undefined' ? window : globalThis);
