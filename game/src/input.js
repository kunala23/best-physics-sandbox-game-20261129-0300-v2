// Tumbang! Physics Sandbox — mouse + keyboard input and the toolbar.
//
// The toolbar is plain DOM (buttons in index.html) so it stays crisp and
// readable in screenshots. The canvas handles the playfield: drag to build
// beams/ropes, click to drop balls, wheels and bombs, drag parts to shove
// them, and a spring that lets the player grab any particle and pull it.
(function (global) {
  'use strict';

  var TOOLS = ['grab', 'beam', 'plank', 'box', 'ball', 'wheel', 'rope', 'bomb', 'erase'];

  function makeInput(canvas, hooks) {
    var tool = 'grab';
    var mouse = { x: 0, y: 0, down: false, startX: 0, startY: 0, dragging: false };
    var grabbed = null;   // {p} mouse-spring target
    var keys = {};

    function toWorld(evt) {
      var rect = canvas.getBoundingClientRect();
      var scaleX = canvas.width / rect.width;
      var scaleY = canvas.height / rect.height;
      return {
        x: (evt.clientX - rect.left) * scaleX,
        y: (evt.clientY - rect.top) * scaleY
      };
    }

    function setTool(next) {
      if (TOOLS.indexOf(next) < 0) return;
      tool = next;
      var buttons = document.querySelectorAll('[data-tool]');
      for (var i = 0; i < buttons.length; i++) {
        buttons[i].classList.toggle('active', buttons[i].getAttribute('data-tool') === next);
      }
      if (hooks.onTool) hooks.onTool(next);
    }

    function bindToolbar() {
      var buttons = document.querySelectorAll('[data-tool]');
      for (var i = 0; i < buttons.length; i++) {
        buttons[i].addEventListener('click', function (evt) {
          setTool(evt.currentTarget.getAttribute('data-tool'));
          if (hooks.audio) hooks.audio.click();
        });
      }
      var levels = document.querySelectorAll('[data-level]');
      for (var j = 0; j < levels.length; j++) {
        levels[j].addEventListener('click', function (evt) {
          if (hooks.onLevel) hooks.onLevel(parseInt(evt.currentTarget.getAttribute('data-level'), 10));
        });
      }
      var cartBtn = document.getElementById('btn-cart');
      if (cartBtn) cartBtn.addEventListener('click', function () {
        if (hooks.onCart) hooks.onCart();
      });
      var clearBtn = document.getElementById('btn-clear');
      if (clearBtn) clearBtn.addEventListener('click', function () {
        if (hooks.onClear) hooks.onClear();
      });
      var undoBtn = document.getElementById('btn-undo');
      if (undoBtn) undoBtn.addEventListener('click', function () {
        if (hooks.onUndo) hooks.onUndo();
      });
      var pauseBtn = document.getElementById('btn-pause');
      if (pauseBtn) pauseBtn.addEventListener('click', function () {
        if (hooks.onPause) hooks.onPause();
      });
      var soundBtn = document.getElementById('btn-sound');
      if (soundBtn) soundBtn.addEventListener('click', function () {
        if (hooks.onSound) hooks.onSound();
      });
    }

    canvas.addEventListener('mousedown', function (evt) {
      if (hooks.audio) hooks.audio.unlock();
      var w = toWorld(evt);
      mouse.x = w.x; mouse.y = w.y;
      mouse.startX = w.x; mouse.startY = w.y;
      mouse.down = true; mouse.dragging = false;
      if (tool === 'grab') {
        var p = hooks.nearestParticle ? hooks.nearestParticle(w.x, w.y, 60) : null;
        if (p) grabbed = { p: p };
      }
      evt.preventDefault();
    });

    canvas.addEventListener('mousemove', function (evt) {
      var w = toWorld(evt);
      mouse.x = w.x; mouse.y = w.y;
      if (mouse.down) {
        var moved = Math.hypot(w.x - mouse.startX, w.y - mouse.startY);
        if (moved > 6) mouse.dragging = true;
      }
    });

    window.addEventListener('mouseup', function () {
      if (!mouse.down) return;
      mouse.down = false;
      if (grabbed) { grabbed = null; return; }
      if (hooks.onCanvasAction) {
        hooks.onCanvasAction({
          tool: tool,
          startX: mouse.startX, startY: mouse.startY,
          endX: mouse.x, endY: mouse.y,
          dragged: mouse.dragging
        });
      }
      mouse.dragging = false;
    });

    window.addEventListener('keydown', function (evt) {
      keys[evt.key.toLowerCase()] = true;
      var map = { 1: 'grab', 2: 'beam', 3: 'plank', 4: 'box', 5: 'ball', 6: 'wheel', 7: 'rope', 8: 'bomb', 9: 'erase' };
      if (map[evt.key]) setTool(map[evt.key]);
      if (evt.key === ' ' && hooks.onPause) { evt.preventDefault(); hooks.onPause(); }
      if ((evt.key === 'z' || evt.key === 'Z') && (evt.ctrlKey || evt.metaKey) && hooks.onUndo) hooks.onUndo();
      if (evt.key === 'Escape' && grabbed) grabbed = null;
    });
    window.addEventListener('keyup', function (evt) {
      keys[evt.key.toLowerCase()] = false;
    });

    // The grab spring: applied by the game loop each physics step.
    function applyGrab() {
      if (!grabbed) return;
      var p = grabbed.p;
      var k = 0.22;
      p.x += (mouse.x - p.x) * k;
      p.y += (mouse.y - p.y) * k;
    }

    return {
      get tool() { return tool; },
      setTool: setTool,
      bindToolbar: bindToolbar,
      mouse: mouse,
      get grabbed() { return grabbed; },
      keys: keys,
      applyGrab: applyGrab,
      TOOLS: TOOLS
    };
  }

  global.TumbangInput = { makeInput: makeInput };
})(typeof window !== 'undefined' ? window : globalThis);
