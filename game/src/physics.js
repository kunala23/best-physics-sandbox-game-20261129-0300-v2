// Tumbang! Physics Sandbox — Verlet particle engine.
//
// Bodies are built from particles joined by distance constraints; boxes are
// four particles plus edges and diagonals, beams are two particles, ropes a
// chain of particles. Circles (balls, wheels, bombs) are single particles
// with a radius. Static ground and platforms are line segments. Nothing
// here is a port of another engine: the solver is a plain position-based
// loop written for this game (integrate, relax constraints, collide).
(function (global) {
  'use strict';

  var CFG = null;
  function config() {
    if (!CFG) CFG = global.TumbangConfig;
    return CFG;
  }

  function makeEngine() {
    var particles = [];
    var constraints = [];
    var segments = [];   // static {x1,y1,x2,y2,friction}
    var dynamicEdges = []; // box edges, rebuilt every step {x1,y1,x2,y2,friction,part}
    var circles = [];    // {p, r, kind, data} — particle indexes with a radius
    var events = [];     // {type:'break'|'collide'|'explode', ...} drained per step
    var nextId = 1;
    var shake = 0;

    function addParticle(x, y, opts) {
      opts = opts || {};
      var p = {
        id: nextId++,
        x: x, y: y, ox: x, oy: y,
        invMass: opts.pinned ? 0 : (opts.invMass != null ? opts.invMass : 1),
        r: opts.r || 0,
        pinned: !!opts.pinned,
        kind: opts.kind || 'dot',
        data: opts.data || null
      };
      particles.push(p);
      return p;
    }

    function addConstraint(a, b, opts) {
      opts = opts || {};
      var dx = b.x - a.x;
      var dy = b.y - a.y;
      // Never a zero rest length: strain divides by it, so a tie between
      // two coincident points would read infinite strain and snap at once.
      var c = {
        a: a, b: b,
        rest: Math.max(1, Math.sqrt(dx * dx + dy * dy)),
        stiff: opts.stiff != null ? opts.stiff : 0.9,
        breakStrain: opts.breakStrain != null ? opts.breakStrain : 0.22,
        type: opts.type || 'wood',
        strain: 0,
        dead: false
      };
      constraints.push(c);
      return c;
    }

    function addSegment(x1, y1, x2, y2, friction) {
      var s = { x1: x1, y1: y1, x2: x2, y2: y2, friction: friction != null ? friction : 0.6 };
      segments.push(s);
      return s;
    }

    // Box edges move every step, so the caller rebuilds them before each
    // step (see main.js). They are what makes crates stack: a corner
    // circle resting on another box's top edge is held up by the edge,
    // whatever the horizontal alignment — corners alone only support a
    // box whose corners happen to land on the corners below.
    function setDynamicEdges(edges) {
      dynamicEdges = edges || [];
    }

    function addCircle(p, r, kind, data) {
      var c = { p: p, r: r, kind: kind, data: data || null };
      circles.push(c);
      return c;
    }

    function removeParticle(p) {
      p.dead = true;
      for (var i = constraints.length - 1; i >= 0; i--) {
        if (constraints[i].a === p || constraints[i].b === p) constraints.splice(i, 1);
      }
      for (var j = circles.length - 1; j >= 0; j--) {
        if (circles[j].p === p) circles.splice(j, 1);
      }
      for (var k = particles.length - 1; k >= 0; k--) {
        if (particles[k] === p) { particles.splice(k, 1); break; }
      }
    }

    function integrate(dt) {
      var cfg = config();
      var g = cfg.gravity * dt * dt;
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        if (p.pinned || p.invMass === 0) continue;
        var vx = (p.x - p.ox) * cfg.damping;
        var vy = (p.y - p.oy) * cfg.damping;
        p.ox = p.x; p.oy = p.y;
        p.x += vx;
        p.y += vy + g * p.invMass;
      }
    }

    function relaxConstraints() {
      var cfg = config();
      for (var iter = 0; iter < cfg.constraintIterations; iter++) {
        for (var i = 0; i < constraints.length; i++) {
          var c = constraints[i];
          if (c.dead) continue;
          var a = c.a, b = c.b;
          var dx = b.x - a.x, dy = b.y - a.y;
          var dist = Math.sqrt(dx * dx + dy * dy) || 0.0001;
          var diff = (dist - c.rest) / dist;
          c.strain = Math.abs(dist - c.rest) / c.rest;
          var w1 = a.invMass, w2 = b.invMass, wsum = w1 + w2;
          if (wsum === 0) continue;
          var corr = diff * c.stiff;
          a.x += dx * corr * (w1 / wsum);
          a.y += dy * corr * (w1 / wsum);
          b.x -= dx * corr * (w2 / wsum);
          b.y -= dy * corr * (w2 / wsum);
        }
      }
      // Break over-strained constraints after the relaxation pass.
      for (var j = constraints.length - 1; j >= 0; j--) {
        var cc = constraints[j];
        if (cc.dead) continue;
        if (cc.strain > cc.breakStrain) {
          cc.dead = true;
          constraints.splice(j, 1);
          events.push({
            type: 'break', x: (cc.a.x + cc.b.x) / 2, y: (cc.a.y + cc.b.y) / 2,
            material: cc.type
          });
        }
      }
    }

    // Closest point on a segment to a point, clamped to the segment.
    // Returns the point and its parameter t along the segment.
    function closestOnSegment(px, py, seg) {
      var dx = seg.x2 - seg.x1, dy = seg.y2 - seg.y1;
      var len2 = dx * dx + dy * dy || 0.0001;
      var t = ((px - seg.x1) * dx + (py - seg.y1) * dy) / len2;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      return { x: seg.x1 + dx * t, y: seg.y1 + dy * t, t: t };
    }

    // One particle against one segment (static terrain or a box edge).
    // Returns nothing; pushes the particle out of the segment's radius.
    function collideParticleSegment(p, seg) {
      var r = p.r || 0;
      var closest = closestOnSegment(p.x, p.y, seg);
      var px = p.x - closest.x, py = p.y - closest.y;
      var d = Math.sqrt(px * px + py * py);
      if (d >= r) return;
      // Ejection direction: take the normal from the segment to the
      // particle's PREVIOUS position, not its current one. A particle
      // that spawns exactly on a segment (a box resting on the ground)
      // moves a fraction of a pixel below the line on its first step;
      // ejecting along the current normal would shove it DOWN through
      // the floor by its whole radius. The previous position still
      // remembers which side it came from. If it was exactly on the
      // line too, fall back to straight up.
      var nx, ny;
      var rx = p.ox - closest.x, ry = p.oy - closest.y;
      var rd = Math.sqrt(rx * rx + ry * ry);
      if (rd > 0.001) { nx = rx / rd; ny = ry / rd; }
      else { nx = 0; ny = -1; }
      var push = r - d;
      p.x += nx * push;
      p.y += ny * push;
      // Velocity-neutral correction: move the previous position by the
      // same push, so the correction itself does not become Verlet
      // velocity. Without this, a deep first contact (two crates spawned
      // 2px into each other, corner circles 13px overlapped) turns into
      // a 13px-per-step upward kick and the whole stack explodes apart.
      // Gravity still adds velocity every step, and the friction block
      // below still damps impacts — resting contact just stops gaining
      // energy from its own correction.
      p.ox += nx * push;
      p.oy += ny * push;
      // Friction: bleed off some of the tangential slide, and bounce
      // back a little of the normal velocity so impacts feel solid.
      var vx = p.x - p.ox, vy = p.y - p.oy;
      var vn = vx * nx + vy * ny;
      if (vn < 0) {
        var slide = 1 - seg.friction * 0.3;
        p.ox = p.x - (vx - vn * nx) * slide - vn * nx * 0.35;
        p.oy = p.y - (vy - vn * ny) * slide - vn * ny * 0.35;
      }
      var impact = Math.abs(vn);
      if (impact > 240) {
        events.push({ type: 'collide', x: p.x, y: p.y, strength: Math.min(1, impact / 900) });
      }
      // Momentum transfer into a box edge: a fast ball (or any fast
      // particle) hitting a crate must shove the crate, or balls could
      // never knock anything over — the edge would act like a wall.
      // Only impacts transfer (vn < -3 px/substep); resting contact has
      // vn near zero, so a crate sitting on another is never pushed down
      // by the crate above it. The transfer goes to the edge's endpoints
      // as pure position (no previous-position adjustment), so it becomes
      // velocity for the box, weighted by where along the edge the hit
      // landed. `vn` here is px per substep; 240 px/substep ≈ the
      // collide-event threshold above, so the 0.15 factor keeps the shove
      // strong without exploding the stack.
      if (seg.pa && seg.pb && vn < -3) {
        var shove = -vn * 0.15;
        var wA = 1 - closest.t, wB = closest.t;
        seg.pa.x += nx * shove * wA * 2;
        seg.pa.y += ny * shove * wA * 2;
        seg.pb.x += nx * shove * wB * 2;
        seg.pb.y += ny * shove * wB * 2;
      }
    }

    function collideSegments() {
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        if (p.pinned) continue;
        var r = p.r || 0;
        if (r <= 0) continue;
        for (var s = 0; s < segments.length; s++) {
          collideParticleSegment(p, segments[s]);
        }
        // Box edges: a particle never collides with its own box's edges.
        for (var e = 0; e < dynamicEdges.length; e++) {
          var edge = dynamicEdges[e];
          if (p.part && edge.part && p.part === edge.part) continue;
          collideParticleSegment(p, edge);
        }
      }
    }

    function collideCircles() {
      for (var i = 0; i < circles.length; i++) {
        for (var j = i + 1; j < circles.length; j++) {
          var A = circles[i], B = circles[j];
          var dx = B.p.x - A.p.x, dy = B.p.y - A.p.y;
          var dist = Math.sqrt(dx * dx + dy * dy);
          var min = A.r + B.r;
          if (dist < min && dist > 0.0001) {
            var nx = dx / dist, ny = dy / dist;
            var overlap = (min - dist) / 2;
            var w1 = A.p.invMass, w2 = B.p.invMass, wsum = w1 + w2 || 1;
            var pushA = overlap * 2 * (w1 / wsum);
            var pushB = overlap * 2 * (w2 / wsum);
            A.p.x -= nx * pushA;
            A.p.y -= ny * pushA;
            B.p.x += nx * pushB;
            B.p.y += ny * pushB;
            // Same velocity-neutral correction as segment collision:
            // separating overlapped circles must not inject velocity.
            A.p.ox -= nx * pushA;
            A.p.oy -= ny * pushA;
            B.p.ox += nx * pushB;
            B.p.oy += ny * pushB;
          }
        }
      }
    }

    function step(dt) {
      var cfg = config();
      var sub = dt / cfg.substeps;
      for (var s = 0; s < cfg.substeps; s++) {
        integrate(sub);
        relaxConstraints();
        collideSegments();
        collideCircles();
      }
      if (shake > 0) shake = Math.max(0, shake - dt * 3);
    }

    function explode(x, y, radius, power) {
      // A velocity kick, not a teleport: shifting x directly by a large
      // amount would turn into an absurd Verlet velocity and fling parts
      // off-screen. `power` is the kick in px/step at the centre.
      var hits = 0;
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        if (p.pinned || p.invMass === 0) continue;
        var dx = p.x - x, dy = p.y - y;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d < radius && d > 0.001) {
          var falloff = 1 - d / radius;
          var kick = power * falloff;
          var nx = dx / d, ny = dy / d;
          p.ox -= nx * kick;
          p.oy -= ny * kick + kick * 0.35;
          hits++;
        }
      }
      shake = Math.min(1, shake + 0.7);
      events.push({ type: 'explode', x: x, y: y, radius: radius, hits: hits });
      return hits;
    }

    function drainEvents() {
      var out = events;
      events = [];
      return out;
    }

    return {
      particles: particles,
      constraints: constraints,
      segments: segments,
      circles: circles,
      addParticle: addParticle,
      addConstraint: addConstraint,
      addSegment: addSegment,
      setDynamicEdges: setDynamicEdges,
      addCircle: addCircle,
      removeParticle: removeParticle,
      step: step,
      explode: explode,
      drainEvents: drainEvents,
      getShake: function () { return shake; },
      addShake: function (v) { shake = Math.min(1, shake + v); }
    };
  }

  global.TumbangPhysics = { makeEngine: makeEngine };
})(typeof window !== 'undefined' ? window : globalThis);
