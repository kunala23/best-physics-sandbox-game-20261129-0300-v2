// Tumbang! Physics Sandbox — canvas renderer.
//
// Everything is drawn with plain canvas 2D paths: gradient sky, a sun,
// drifting clouds, layered hills, dirt ground with grass, wood grain on
// beams, rivets on metal, glowing strain on over-stressed constraints, and
// dust/fire particles. No images, no fonts from the network: the only
// typeface is the system sans-serif stack.
(function (global) {
  'use strict';

  var CFG = null;
  function config() {
    if (!CFG) CFG = global.TumbangConfig;
    return CFG;
  }

  function makeRenderer(canvas) {
    var ctx = canvas.getContext('2d');
    var particles = [];  // fx particles {x,y,vx,vy,life,maxLife,size,color,grav}
    var shakeX = 0, shakeY = 0;

    function addFx(x, y, opts) {
      opts = opts || {};
      particles.push({
        x: x, y: y,
        vx: opts.vx || 0, vy: opts.vy || 0,
        life: 0, maxLife: opts.life || 0.6,
        size: opts.size || 3,
        color: opts.color || '#c9b18a',
        grav: opts.grav != null ? opts.grav : 300
      });
    }

    function burstDust(x, y, n, color) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2;
        var sp = 40 + Math.random() * 160;
        addFx(x, y, {
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
          life: 0.4 + Math.random() * 0.4, size: 2 + Math.random() * 4,
          color: color || '#c9b18a', grav: 500
        });
      }
    }

    function burstFire(x, y) {
      var colors = ['#ffdd55', '#ff9933', '#ff5533', '#888888'];
      for (var i = 0; i < 42; i++) {
        var a = Math.random() * Math.PI * 2;
        var sp = 60 + Math.random() * 420;
        addFx(x, y, {
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 0.3 + Math.random() * 0.5, size: 3 + Math.random() * 6,
          color: colors[i % colors.length], grav: 60
        });
      }
    }

    function updateFx(dt) {
      for (var i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) { particles.splice(i, 1); continue; }
        p.vy += p.grav * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }

    function drawSky(time) {
      var cfg = config();
      var g = ctx.createLinearGradient(0, 0, 0, canvas.height);
      g.addColorStop(0, cfg.palette.skyTop);
      g.addColorStop(1, cfg.palette.skyBottom);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // Sun, top right.
      ctx.fillStyle = 'rgba(255, 236, 150, 0.95)';
      ctx.beginPath(); ctx.arc(1150, 90, 42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255, 236, 150, 0.35)';
      ctx.beginPath(); ctx.arc(1150, 90, 62, 0, Math.PI * 2); ctx.fill();
      // Drifting clouds.
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (var i = 0; i < 5; i++) {
        var cx = ((i * 317 + time * 12) % 1500) - 100;
        var cy = 60 + i * 42;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 70, 22, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + 44, cy + 8, 52, 18, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Hills.
      ctx.fillStyle = cfg.palette.hillFar;
      ctx.beginPath();
      ctx.moveTo(0, 700);
      for (var x = 0; x <= 1280; x += 80) {
        ctx.lineTo(x, 640 - Math.sin(x * 0.004 + 1.2) * 46);
      }
      ctx.lineTo(1280, 700);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = cfg.palette.hillNear;
      ctx.beginPath();
      ctx.moveTo(0, 720);
      for (var xx = 0; xx <= 1280; xx += 80) {
        ctx.lineTo(xx, 700 - Math.sin(xx * 0.006 + 4.0) * 30);
      }
      ctx.lineTo(1280, 720);
      ctx.closePath();
      ctx.fill();
    }

    function drawSegments(engine) {
      var cfg = config();
      for (var i = 0; i < engine.segments.length; i++) {
        var s = engine.segments[i];
        var isGround = Math.abs(s.y1 - cfg.groundY) < 2 && Math.abs(s.y2 - cfg.groundY) < 2;
        ctx.strokeStyle = isGround ? cfg.palette.dirt : cfg.palette.dirtDark;
        ctx.lineWidth = isGround ? 26 : 14;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x1, s.y1 + (isGround ? 12 : 0));
        ctx.lineTo(s.x2, s.y2 + (isGround ? 12 : 0));
        ctx.stroke();
        if (isGround) {
          ctx.strokeStyle = cfg.palette.grass;
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.moveTo(s.x1, s.y1);
          ctx.lineTo(s.x2, s.y2);
          ctx.stroke();
        }
      }
    }

    function materialOf(name) {
      return config().materials[name] || config().materials.wood;
    }

    function drawConstraint(c) {
      var m = materialOf(c.type);
      var a = c.a, b = c.b;
      var strainRatio = c.breakStrain > 0 ? c.strain / c.breakStrain : 0;
      var thick = c.type === 'rope' ? 3 : (c.type === 'metal' ? 7 : 10);
      ctx.strokeStyle = m.color;
      ctx.lineWidth = thick;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      // Wood grain: a lighter line along the beam, plus bolts at joints.
      if (c.type === 'wood' || c.type === 'plank') {
        var dx = b.x - a.x, dy = b.y - a.y;
        var len = Math.hypot(dx, dy) || 1;
        var nx = -dy / len, ny = dx / len;
        ctx.strokeStyle = m.light;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(a.x + nx * 2, a.y + ny * 2);
        ctx.lineTo(b.x + nx * 2, b.y + ny * 2);
        ctx.stroke();
        ctx.fillStyle = m.dark;
        ctx.beginPath(); ctx.arc(a.x, a.y, 3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(b.x, b.y, 3, 0, Math.PI * 2); ctx.fill();
      }
      // Strain glow: the closer to breaking, the redder the beam.
      if (strainRatio > 0.5) {
        ctx.strokeStyle = 'rgba(255,60,30,' + Math.min(0.9, (strainRatio - 0.5) * 2).toFixed(2) + ')';
        ctx.lineWidth = thick + 3;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    function drawBox(part) {
      var m = materialOf(part.material);
      var pts = part.particles;
      if (pts.length < 4) return;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (var i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.fillStyle = m.color;
      ctx.fill();
      ctx.strokeStyle = m.dark;
      ctx.lineWidth = 3;
      ctx.stroke();
      // Cross brace + shading so a box reads as a solid crate, not a quad.
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[2].x, pts[2].y);
      ctx.moveTo(pts[1].x, pts[1].y); ctx.lineTo(pts[3].x, pts[3].y);
      ctx.stroke();
      if (part.meta.gold) {
        ctx.fillStyle = '#fff6c0';
        ctx.font = 'bold 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        var c = { x: (pts[0].x + pts[2].x) / 2, y: (pts[0].y + pts[2].y) / 2 };
        ctx.fillText('★', c.x, c.y);
      }
    }

    function drawCirclePart(part) {
      var p = part.particles[0];
      var r = part.meta.radius || 18;
      if (part.kind === 'ball') {
        var g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
        g.addColorStop(0, '#ff8a7a');
        g.addColorStop(1, '#c22e2e');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#7d1a1a';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.55, Math.PI * 0.9, Math.PI * 1.6); ctx.stroke();
      } else if (part.kind === 'wheel') {
        ctx.fillStyle = '#2b2f36';
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#c3d0dc';
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.45, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#5f6d7c';
        ctx.lineWidth = 2;
        ctx.stroke();
        // Spokes rotate with travel: angle from x position.
        var ang = (p.x * 0.05) % (Math.PI * 2);
        ctx.strokeStyle = '#2b2f36';
        ctx.lineWidth = 3;
        for (var s = 0; s < 4; s++) {
          var a2 = ang + s * Math.PI / 2;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + Math.cos(a2) * r * 0.85, p.y + Math.sin(a2) * r * 0.85);
          ctx.stroke();
        }
      } else if (part.kind === 'bomb') {
        ctx.fillStyle = '#1d2126';
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#ffdd55';
        ctx.beginPath(); ctx.arc(p.x - r * 0.3, p.y - r * 0.3, 3, 0, Math.PI * 2); ctx.fill();
        // Fuse with a spark while armed.
        var fuseOn = part.meta.fuse != null && part.meta.fuse >= 0;
        ctx.strokeStyle = '#8a6b46';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - r);
        ctx.quadraticCurveTo(p.x + 8, p.y - r - 12, p.x + 14, p.y - r - 8);
        ctx.stroke();
        if (fuseOn) {
          ctx.fillStyle = Math.random() < 0.5 ? '#ffdd55' : '#ff7722';
          ctx.beginPath(); ctx.arc(p.x + 14, p.y - r - 8, 4, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    function drawAnchor(part) {
      var p = part.particles[0];
      ctx.fillStyle = '#5f6d7c';
      ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2b2f36';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill();
    }

    function drawFx() {
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        var alpha = 1 - p.life / p.maxLife;
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * alpha + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawPreview(preview) {
      if (!preview) return;
      ctx.save();
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(preview.x1, preview.y1);
      ctx.lineTo(preview.x2, preview.y2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(preview.label || '', (preview.x1 + preview.x2) / 2 + 10, (preview.y1 + preview.y2) / 2 - 10);
      ctx.restore();
    }

    function render(engine, parts, world, preview, time, paused) {
      var shakeAmt = engine.getShake();
      shakeX = shakeAmt > 0.01 ? (Math.random() - 0.5) * shakeAmt * 14 : 0;
      shakeY = shakeAmt > 0.01 ? (Math.random() - 0.5) * shakeAmt * 14 : 0;
      ctx.save();
      ctx.translate(shakeX, shakeY);
      drawSky(time);
      drawSegments(engine);
      // Constraints first (beams, ropes), then solid parts on top.
      for (var i = 0; i < engine.constraints.length; i++) {
        drawConstraint(engine.constraints[i]);
      }
      for (var j = 0; j < parts.parts.length; j++) {
        var part = parts.parts[j];
        if (part.kind === 'box') drawBox(part);
        else if (part.kind === 'ball' || part.kind === 'wheel' || part.kind === 'bomb') drawCirclePart(part);
        else if (part.kind === 'anchor') drawAnchor(part);
      }
      drawFx();
      drawPreview(preview);
      ctx.restore();
      if (paused) {
        ctx.fillStyle = 'rgba(20,30,40,0.45)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 42px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('JEDA — tekan Spasi', canvas.width / 2, canvas.height / 2);
      }
      void world;
    }

    return {
      render: render,
      addFx: addFx,
      burstDust: burstDust,
      burstFire: burstFire,
      updateFx: updateFx
    };
  }

  global.TumbangRender = { makeRenderer: makeRenderer };
})(typeof window !== 'undefined' ? window : globalThis);
