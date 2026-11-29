// Tumbang! Physics Sandbox — game loop, HUD and canvas actions.
//
// Owns the engine, the parts, the world and the renderer; the toolbar and
// the level buttons live in index.html and call in through the hooks below.
// In `?shot=` mode the loop never runs: shots.js steps the simulation a
// fixed number of times and renders one final frame.
(function (global) {
  'use strict';

  function queryParam(name) {
    var m = new RegExp('[?&]' + name + '=([^&]*)').exec(global.location.search || '');
    return m ? decodeURIComponent(m[1]) : null;
  }

  function makeGame() {
    var cfg = global.TumbangConfig;
    var canvas = document.getElementById('game-canvas');
    var engine = global.TumbangPhysics.makeEngine();
    var parts = global.TumbangParts.makeParts(engine);
    var rng = global.TumbangRng.makeRng(20261129);
    var world = global.TumbangWorld.makeWorld(engine, parts, rng);
    var audio = global.TumbangAudio.makeAudio();
    var renderer = global.TumbangRender.makeRenderer(canvas);

    var paused = false;
    var time = 0;
    var lastTs = 0;
    var preview = null;
    var undoStack = [];
    var shotMode = queryParam('shot') !== null;
    var wonAnnounced = false;
    var armedBombs = [];

    // -- undo: snapshots are descriptor lists, rebuilt through the factories.
    function snapshot() {
      var list = [];
      for (var i = 0; i < parts.parts.length; i++) {
        var p = parts.parts[i];
        var pts = p.particles.map(function (q) { return { x: q.x, y: q.y }; });
        list.push({ kind: p.kind, material: p.material, meta: p.meta, pts: pts });
      }
      return list;
    }

    function rebuildDescriptor(d) {
      var pts = d.pts;
      if (d.kind === 'beam' && pts.length >= 2) {
        parts.beamBetween(pts[0].x, pts[0].y, pts[1].x, pts[1].y, d.material, d.meta.thick);
      } else if (d.kind === 'box' && pts.length >= 4) {
        var cx = (pts[0].x + pts[2].x) / 2, cy = (pts[0].y + pts[2].y) / 2;
        parts.boxAt(cx, cy, d.meta.size, d.material, { gold: d.meta.gold, heavy: d.meta.heavy });
      } else if (d.kind === 'ball') {
        parts.ballAt(pts[0].x, pts[0].y, d.meta.radius, { heavy: d.meta.heavy });
      } else if (d.kind === 'wheel') {
        parts.wheelAt(pts[0].x, pts[0].y, d.meta.radius);
      } else if (d.kind === 'rope' && pts.length >= 2) {
        parts.ropeBetween(pts[0].x, pts[0].y, pts[pts.length - 1].x, pts[pts.length - 1].y, d.meta.links || 6);
      } else if (d.kind === 'bomb') {
        parts.bombAt(pts[0].x, pts[0].y);
      } else if (d.kind === 'anchor') {
        parts.anchorAt(pts[0].x, pts[0].y);
      }
    }

    function restore(list) {
      // Rebuild from the snapshot only: the terrain segments stay, the
      // level's own parts are rebuilt from the snapshot like any other.
      parts.clearAll();
      armedBombs = [];
      for (var i = 0; i < list.length; i++) {
        rebuildDescriptor(list[i]);
      }
      world.rebindGold();
    }

    function pushUndo() {
      undoStack.push(snapshot());
      if (undoStack.length > 20) undoStack.shift();
    }

    function undo() {
      var prev = undoStack.pop();
      if (prev) restore(prev);
    }

    // -- bombs --------------------------------------------------------------
    function armBomb(part, fuse) {
      part.meta.fuse = fuse != null ? fuse : 0.9;
      armedBombs.push(part);
    }

    function updateBombs(dt) {
      for (var i = armedBombs.length - 1; i >= 0; i--) {
        var part = armedBombs[i];
        part.meta.fuse -= dt;
        if (part.meta.fuse <= 0) {
          armedBombs.splice(i, 1);
          var c = parts.centre(part);
          engine.explode(c.x, c.y, 300, 12);
          renderer.burstFire(c.x, c.y);
          audio.boom();
          parts.removePart(part);
        }
      }
    }

    // -- canvas actions -----------------------------------------------------
    function nearestParticle(x, y, maxDist) {
      var best = null, bestD = maxDist || 60;
      for (var i = 0; i < engine.particles.length; i++) {
        var p = engine.particles[i];
        if (p.pinned) continue;
        var d = Math.hypot(p.x - x, p.y - y);
        if (d < bestD) { bestD = d; best = p; }
      }
      return best;
    }

    function nearestPart(x, y, maxDist) {
      var best = null, bestD = maxDist || 60;
      for (var i = 0; i < parts.parts.length; i++) {
        var c = parts.centre(parts.parts[i]);
        var d = Math.hypot(c.x - x, c.y - y);
        if (d < bestD) { bestD = d; best = parts.parts[i]; }
      }
      return best;
    }

    function onCanvasAction(a) {
      if (paused) return;
      if (a.tool === 'bomb') {
        if (!world.spend('bomb')) { flashHint('Bom habis!'); return; }
        pushUndo();
        var b = parts.bombAt(a.endX, a.endY);
        armBomb(b);
        audio.click();
        return;
      }
      if (a.tool === 'ball') {
        if (!world.spend('ball')) { flashHint('Bola habis!'); return; }
        pushUndo();
        parts.ballAt(a.endX, a.endY, 20);
        audio.click();
        return;
      }
      if (a.tool === 'wheel') {
        if (!world.spend('wheel')) { flashHint('Anggaran habis!'); return; }
        pushUndo();
        parts.wheelAt(a.endX, a.endY, 24);
        audio.click();
        return;
      }
      if (a.tool === 'box') {
        if (!world.spend('box')) { flashHint('Anggaran habis!'); return; }
        pushUndo();
        parts.boxAt(a.endX, a.endY, 56, 'wood');
        audio.click();
        return;
      }
      if (a.tool === 'erase') {
        var victim = nearestPart(a.endX, a.endY, 70);
        if (victim && victim.kind !== 'anchor') {
          pushUndo();
          parts.removePart(victim);
          audio.click();
        }
        return;
      }
      if (a.tool === 'beam' || a.tool === 'plank' || a.tool === 'rope') {
        if (!a.dragged) return;
        var len = Math.hypot(a.endX - a.startX, a.endY - a.startY);
        if (len < 24) return;
        var kind = a.tool === 'rope' ? 'rope' : 'beam';
        if (!world.spend(kind)) { flashHint('Anggaran habis!'); return; }
        pushUndo();
        if (a.tool === 'rope') {
          parts.ropeBetween(a.startX, a.startY, a.endX, a.endY, Math.max(3, Math.round(len / 28)));
        } else {
          parts.beamBetween(a.startX, a.startY, a.endX, a.endY, a.tool === 'plank' ? 'plank' : 'wood', a.tool === 'plank' ? 12 : 10);
        }
        audio.click();
        return;
      }
      // Grab tool: a click on an unlit bomb lights it.
      if (a.tool === 'grab' && !a.dragged) {
        var near = nearestPart(a.endX, a.endY, 40);
        if (near && near.kind === 'bomb' && near.meta.fuse < 0) {
          armBomb(near);
          audio.click();
        }
      }
    }

    // -- HUD ------------------------------------------------------------------
    var hintTimer = null;
    function flashHint(text) {
      var el = document.getElementById('hint');
      if (!el) return;
      el.textContent = text;
      if (hintTimer) clearTimeout(hintTimer);
      hintTimer = setTimeout(function () {
        var st = world.status();
        el.textContent = st.level.hint;
      }, 2200);
    }

    function updateHud() {
      var st = world.status();
      var set = function (id, text) {
        var el = document.getElementById(id);
        if (el) el.textContent = text;
      };
      set('hud-level', st.level.name);
      set('hud-goal', st.level.goal);
      set('hud-score', 'Skor ' + st.score);
      set('hud-budget', st.level.id === 'bridge' ? ('Anggaran ' + st.budgetLeft + ' bagian') :
        st.level.id === 'tower' ? ('Emas jatuh ' + st.goldFallen + '/' + st.goldTotal + ' · Bom ' + st.bombsLeft + ' · Bola ' + st.ballsLeft) :
        ('Dibangun ' + st.builtCount + ' · Patah ' + st.brokenCount));
      var cartBtn = document.getElementById('btn-cart');
      if (cartBtn) cartBtn.style.display = st.level.id === 'bridge' ? '' : 'none';
      var winEl = document.getElementById('win-banner');
      if (winEl) {
        if (st.won) {
          winEl.style.display = '';
          winEl.textContent = '★ ' + st.winText;
          if (!wonAnnounced) { wonAnnounced = true; audio.win(); }
        } else if (st.winText) {
          winEl.style.display = '';
          winEl.textContent = st.winText;
        } else {
          winEl.style.display = 'none';
        }
      }
      var levelBtns = document.querySelectorAll('[data-level]');
      for (var i = 0; i < levelBtns.length; i++) {
        levelBtns[i].classList.toggle('active', parseInt(levelBtns[i].getAttribute('data-level'), 10) === st.levelIndex);
      }
    }

    // -- main loop ------------------------------------------------------------
    function stepOnce(dt) {
      // Rebuild the box-edge list from current positions before stepping:
      // edges move with their boxes, and crates stack on each other's
      // top edges (see physics.js setDynamicEdges).
      var edges = [];
      for (var pi = 0; pi < parts.parts.length; pi++) {
        var part = parts.parts[pi];
        if (part.kind !== 'box' || part.particles.length < 4) continue;
        var q = part.particles;
        for (var ei = 0; ei < 4; ei++) {
          var a = q[ei], b = q[(ei + 1) % 4];
          edges.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, friction: 0.6, part: part, pa: a, pb: b });
        }
      }
      engine.setDynamicEdges(edges);
      engine.step(dt);
      var events = engine.drainEvents();
      for (var i = 0; i < events.length; i++) {
        var ev = events[i];
        if (ev.type === 'break') {
          renderer.burstDust(ev.x, ev.y, 8);
          audio.snap();
          // Debug hook for the screenshot driver: last break, if any.
          global.window.__lastBreak = { x: Math.round(ev.x), y: Math.round(ev.y), material: ev.material, t: time.toFixed(2) };
        } else if (ev.type === 'collide') {
          renderer.burstDust(ev.x, ev.y, Math.round(3 + ev.strength * 8));
          audio.thud(ev.strength);
        }
      }
      updateBombs(dt);
      world.update(dt, events);
      renderer.updateFx(dt);
    }

    function renderFrame() {
      renderer.render(engine, parts, world, preview, time, paused);
    }

    function frame(ts) {
      if (shotMode) return;
      var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
      lastTs = ts;
      time += dt;
      if (!paused) {
        input.applyGrab();
        stepOnce(dt);
      }
      // Drag preview while the mouse is down with a build tool.
      var m = input.mouse;
      var t = input.tool;
      if (m.down && (t === 'beam' || t === 'plank' || t === 'rope')) {
        preview = { x1: m.startX, y1: m.startY, x2: m.x, y2: m.y, label: t === 'rope' ? 'tali' : 'balok' };
      } else {
        preview = null;
      }
      renderFrame();
      updateHud();
      requestAnimationFrame(frame);
    }

    var input = global.TumbangInput.makeInput(canvas, {
      audio: audio,
      nearestParticle: nearestParticle,
      onCanvasAction: onCanvasAction,
      onTool: function () {},
      onLevel: function (i) {
        loadLevel(i);
      },
      onCart: function () {
        if (world.spawnCart()) audio.click();
        else flashHint('Gerobak sudah meluncur!');
      },
      onClear: function () {
        pushUndo();
        loadLevel(world.status().levelIndex);
      },
      onUndo: undo,
      onPause: function () {
        paused = !paused;
        var b = document.getElementById('btn-pause');
        if (b) b.textContent = paused ? '▶ Lanjut' : '⏸ Jeda';
      },
      onSound: function () {
        audio.setMuted(!audio.isMuted());
        var b = document.getElementById('btn-sound');
        if (b) b.textContent = audio.isMuted() ? '🔇 Suara mati' : '🔊 Suara';
      }
    });

    function loadLevel(i) {
      undoStack = [];
      armedBombs = [];
      wonAnnounced = false;
      world.loadLevel(i);
      var st = world.status();
      var hint = document.getElementById('hint');
      if (hint) hint.textContent = st.level.hint;
      updateHud();
    }

    function start() {
      input.bindToolbar();
      input.setTool('grab');
      loadLevel(0);
      audio.setEnabled(!shotMode);
      if (shotMode) {
        var name = queryParam('shot') || 'collapse';
        var seed = parseInt(queryParam('seed') || '7', 10);
        global.TumbangShots.applyScene(publicGame, name, seed);
        updateHud();
        return;
      }
      requestAnimationFrame(function (ts) {
        lastTs = ts;
        requestAnimationFrame(frame);
      });
    }

    var publicGame = {
      engine: engine,
      parts: parts,
      world: world,
      audio: audio,
      loadLevel: loadLevel,
      stepOnce: stepOnce,
      renderFrame: renderFrame,
      armBomb: armBomb,
      start: start
    };
    // Debug handle for the screenshot driver (positions, breaks, state).
    global.window.__tumbang = publicGame;
    return publicGame;
  }

  document.addEventListener('DOMContentLoaded', function () {
    var game = makeGame();
    game.start();
  });

  global.TumbangMain = { makeGame: makeGame };
})(typeof window !== 'undefined' ? window : globalThis);
