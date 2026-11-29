/*!
 * StormBackground: WebGL storm clouds + canvas lightning + rain.
 * No dependencies. Include with <script src="storm-background.js"></script>, then:
 *   const storm = StormBackground.init();                 // full-page background
 *   const storm = StormBackground.init({ container: el }); // inside one element
 *   storm.strike(x, y); storm.sheet(); storm.pause(); storm.resume(); storm.destroy();
 */
(function (global) {
  'use strict';

  var CONFIG = {
    cloudScale: 0.5,                 // cloud shader renders at half CSS resolution
    maxDpr: 2,
    boltDepth: 7,                    // midpoint displacement levels (2^7 = 128 segments)
    roughness: 0.42,
    passes: [                        // drawn in this order with additive blending
      { width: 16,  color: 'rgb(165,30,45)',   alpha: 0.34, haze: true },
      { width: 5,   color: 'rgb(235,175,180)', alpha: 0.48 },
      { width: 1.8, color: 'rgb(245,240,238)', alpha: 0.92 }
    ],
    // [seconds, brightness]: three return-stroke pulses before 0.30 s
    pulses: [[0, 1], [0.035, 1], [0.07, 0.12], [0.095, 0.88], [0.13, 0.85],
             [0.17, 0.10], [0.20, 1], [0.24, 0.95], [0.30, 0.55]],
    pulseEnd: 0.30,
    fade: 0.45,
    rainDesktop: 170,
    rainMobile: 80,
    mobileQuery: '(max-width: 767px), (pointer: coarse) and (max-width: 1024px)',
    idleMs: 2500,
    autoMinMs: 1800,
    autoMaxMs: 4400,
    sheetChance: 0.55,
    // Flash safety: at most one flash event per this window (max 3 pulses per second).
    minFlashGapMs: 1050
  };

  var VERT = 'attribute vec2 a_pos; void main(){ gl_Position = vec4(a_pos, 0.0, 1.0); }';

  var FRAG = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'uniform vec2 u_res;',
    'uniform float u_time;',
    'uniform vec4 u_flash[4];', // x (aspect units), y (0..1, up), intensity, radius
    'const vec3 BASE = vec3(0.0196, 0.0196, 0.0196);',   // #050505
    'const vec3 INDIGO = vec3(0.2200, 0.0350, 0.0600);', // dark crimson #38090f (replaces cool indigo)
    'float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
    'float noise(vec2 p){',
    '  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);',
    '  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);',
    '}',
    'const mat2 ROT = mat2(1.6, 1.2, -1.2, 1.6);',
    'float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ v+=a*noise(p); p=ROT*p; a*=0.5; } return v; }',
    'float fbm3(vec2 p){ float v=0.0, a=0.55; for(int i=0;i<3;i++){ v+=a*noise(p); p=ROT*p; a*=0.5; } return v; }',
    'float billow(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<4;i++){ v+=a*abs(noise(p)*2.0-1.0); p=ROT*p; a*=0.5; } return v; }',
    'void main(){',
    '  vec2 uv = gl_FragCoord.xy / u_res;',
    '  vec2 p = vec2(uv.x * u_res.x / u_res.y, uv.y);',
    '  float t = u_time;',
    '  vec2 q = vec2(fbm3(p*1.7 + vec2(t*0.014, 0.0)), fbm3(p*1.7 + vec2(5.2, 1.3 - t*0.011)));',
    // three cloud layers: distant mass, billowing mid layer, dark foreground scud
    '  float far = fbm(p*vec2(1.2, 2.1) + q*1.3 + vec2(t*0.009, 0.0));',
    '  vec2 mp = p*vec2(2.1, 2.7) + q*1.8 + vec2(t*0.024, t*0.004);',
    '  float mid = fbm(mp);',
    '  float puff = billow(p*3.4 + q*1.5 + vec2(t*0.031, 0.0));',
    '  float near = fbm(p*vec2(1.3, 1.9) - q*1.1 + vec2(t*0.040 + 9.0, 3.0));',
    '  float d1 = smoothstep(0.30, 0.72, far);',
    '  float d2 = smoothstep(0.38, 0.74, mid*0.75 + puff*0.35);',
    '  float d3 = smoothstep(0.47, 0.72, near);',
    '  float gx = fbm(mp + vec2(0.14, 0.0)) - mid;',
    '  float gy = fbm(mp + vec2(0.0, 0.14)) - mid;',
    '  vec3 col = mix(BASE, INDIGO*0.98, d1);',
    '  col = mix(col, INDIGO*1.42, d2*0.72);',
    '  col += INDIGO * clamp(-gy*4.0, 0.0, 1.0) * d2 * 0.75;',
    '  col = mix(col, BASE, d3*0.82);',
    // lightning-driven internal illumination
    '  float body = d2*d2*0.85 + d1*0.22 + puff*d1*0.35;',
    '  for(int i=0;i<4;i++){',
    '    vec4 f = u_flash[i];',
    '    if(f.z > 0.001){',
    '      vec2 d = p - f.xy;',
    '      float fall = exp(-dot(d*vec2(1.0,1.3), d*vec2(1.0,1.3)) / (f.w*f.w));',
    '      vec2 toL = -d / (length(d) + 0.001);',
    '      float rim = clamp(-dot(vec2(gx, gy), toL)*5.0, 0.0, 1.0);',
    '      float lit = (body + rim*d1*0.8) * (1.0 - d3*0.78);',
    '      vec3 tint = mix(vec3(0.48,0.08,0.13), vec3(0.92,0.78,0.78), fall);',
    '      col += tint * f.z * fall * (lit*0.65 + 0.04);',
    '    }',
    '  }',
    '  vec2 v = uv - vec2(0.5, 0.55);',
    '  col *= 1.0 - dot(v, v)*0.75;',
    '  col *= mix(0.72, 1.0, smoothstep(0.0, 0.55, uv.y));',
    '  col += (hash(gl_FragCoord.xy + fract(t)) - 0.5) / 255.0;',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* Brightness of a return stroke at t seconds after it starts. */
  function strikeEnvelope(t) {
    var k = CONFIG.pulses, i, u;
    if (t < 0) return 0;
    if (t <= CONFIG.pulseEnd) {
      for (i = 1; i < k.length; i++) {
        if (t <= k[i][0]) {
          u = (t - k[i - 1][0]) / (k[i][0] - k[i - 1][0]);
          return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * u;
        }
      }
    }
    u = (t - CONFIG.pulseEnd) / CONFIG.fade;
    return u >= 1 ? 0 : k[k.length - 1][1] * (1 - u) * (1 - u);
  }

  /* Midpoint displacement. Endpoints never move, so a bolt lands exactly on target. */
  function displace(a, b) {
    var pts = [a, b], level, i, next, p, q, dx, dy, len, off;
    for (level = 0; level < CONFIG.boltDepth; level++) {
      next = [pts[0]];
      for (i = 0; i < pts.length - 1; i++) {
        p = pts[i]; q = pts[i + 1];
        dx = q.x - p.x; dy = q.y - p.y;
        len = Math.hypot(dx, dy) || 1;
        off = (Math.random() - 0.5) * len * CONFIG.roughness;
        next.push({ x: (p.x + q.x) / 2 - dy / len * off, y: (p.y + q.y) / 2 + dx / len * off }, q);
      }
      pts = next;
    }
    return pts;
  }

  function fork(path, index, length, spreadMin, spreadMax) {
    var s = path[index], ahead = path[Math.min(index + 10, path.length - 1)];
    var back = path[Math.max(index - 10, 0)];
    var angle = Math.atan2(ahead.y - back.y, ahead.x - back.x) +
                (Math.random() < 0.5 ? -1 : 1) * rand(spreadMin, spreadMax);
    var dy = Math.sin(angle);
    if (dy < -0.15) dy = -dy * 0.5; // lightning branches mostly head downward
    return displace(s, { x: s.x + Math.cos(angle) * length, y: s.y + dy * length });
  }

  function buildBolt(tx, ty, w, h) {
    var start = {
      x: tx + rand(-0.22, 0.22) * w,
      y: Math.min(-30, ty - h * 0.4)
    };
    var trunk = displace(start, { x: tx, y: ty });
    var span = Math.hypot(tx - start.x, ty - start.y);
    var branches = [], twigs = [], i, j, n, at, br;
    n = Math.round(rand(5, 9));
    for (i = 0; i < n; i++) {
      at = Math.floor(rand(18, 112));
      br = fork(trunk, at, span * rand(0.12, 0.34) * (1 - at / 220), 0.45, 1.1);
      branches.push(br);
      for (j = Math.round(rand(1, 3)); j > 0; j--) {
        twigs.push(fork(br, Math.floor(rand(20, 105)), span * rand(0.035, 0.11), 0.4, 1.2));
      }
    }
    for (i = Math.round(rand(3, 6)); i > 0; i--) {
      twigs.push(fork(trunk, Math.floor(rand(25, 120)), span * rand(0.025, 0.08), 0.6, 1.3));
    }
    function toPath(list) {
      var path = new Path2D();
      list.forEach(function (pts) {
        path.moveTo(pts[0].x, pts[0].y);
        for (var k = 1; k < pts.length; k++) path.lineTo(pts[k].x, pts[k].y);
      });
      return path;
    }
    return {
      trunk: trunk,
      target: { x: tx, y: ty },
      segments: (1 + branches.length + twigs.length) * (trunk.length - 1),
      tiers: [ // trunk uses the exact pass widths; branches and twigs are scaled down
        { path: toPath([trunk]), scale: 1,    alpha: 1 },
        { path: toPath(branches), scale: 0.55, alpha: 0.62 },
        { path: toPath(twigs),    scale: 0.34, alpha: 0.4 }
      ]
    };
  }

  function glowSprite(rgb) {
    var c = document.createElement('canvas');
    c.width = c.height = 256;
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, 'rgba(' + rgb + ',1)');
    grad.addColorStop(0.25, 'rgba(' + rgb + ',0.45)');
    grad.addColorStop(0.6, 'rgba(' + rgb + ',0.1)');
    grad.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    return c;
  }

  function init(options) {
    options = options || {};
    var doc = global.document;
    var host = options.container || null;
    var fullPage = !host;
    var auto = options.autoStrikes !== false;
    var idleMs = options.idleMs != null ? options.idleMs : CONFIG.idleMs;
    var autoMinMs = options.autoMinMs != null ? options.autoMinMs : CONFIG.autoMinMs;
    var autoMaxMs = options.autoMaxMs != null ? options.autoMaxMs : CONFIG.autoMaxMs;
    var interactive = options.interactive !== false;
    var rainDesktopCount = options.rainDesktop != null ? options.rainDesktop : CONFIG.rainDesktop;
    var rainMobileCount = options.rainMobile != null ? options.rainMobile : CONFIG.rainMobile;

    var root = doc.createElement('div');
    root.setAttribute('aria-hidden', 'true');
    root.className = 'storm-bg';
    root.style.cssText = 'position:' + (fullPage ? 'fixed' : 'absolute') +
      ';inset:0;overflow:hidden;pointer-events:none;isolation:isolate;z-index:' +
      (options.zIndex != null ? options.zIndex : (fullPage ? -1 : 0)) +
      ';background:radial-gradient(ellipse at 50% 45%,#30080F 0%,#0A0507 55%,#050505 85%);';
    var cloudCanvas = doc.createElement('canvas');
    var fxCanvas = doc.createElement('canvas');
    cloudCanvas.style.cssText = fxCanvas.style.cssText =
      'position:absolute;left:0;top:0;width:100%;height:100%;display:block;';
    fxCanvas.style.mixBlendMode = 'screen';
    root.appendChild(cloudCanvas);
    root.appendChild(fxCanvas);

    var restore = [];
    if (fullPage) {
      doc.body.appendChild(root);
    } else {
      if (global.getComputedStyle(host).position === 'static') {
        host.style.position = 'relative'; restore.push(['position']);
      }
      host.style.isolation = 'isolate'; restore.push(['isolation']);
      host.insertBefore(root, host.firstChild);
    }

    var ctx = fxCanvas.getContext('2d');
    var haze = doc.createElement('canvas');
    var hctx = haze.getContext('2d');
    var HAZE_SCALE = 0.25; // low-res then upscaled = soft edges without costly blur filters
    var scatterSprite = glowSprite('165,32,48');
    var impactSprite = glowSprite('235,195,198');

    /* ---------- WebGL clouds ---------- */
    var gl = null, uni = null;
    var flashData = new Float32Array(16);

    function setupGL() {
      gl = cloudCanvas.getContext('webgl', { alpha: false, antialias: false, depth: false,
                                             powerPreference: 'low-power' });
      if (!gl) return false;
      function compile(type, src) {
        var s = gl.createShader(type);
        gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
          console.warn('StormBackground shader:', gl.getShaderInfoLog(s));
          return null;
        }
        return s;
      }
      var vs = compile(gl.VERTEX_SHADER, VERT), fs = compile(gl.FRAGMENT_SHADER, FRAG);
      if (!vs || !fs) return false;
      var prog = gl.createProgram();
      gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      var loc = gl.getAttribLocation(prog, 'a_pos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      uni = {
        res: gl.getUniformLocation(prog, 'u_res'),
        time: gl.getUniformLocation(prog, 'u_time'),
        flash: gl.getUniformLocation(prog, 'u_flash[0]')
      };
      return true;
    }
    var glOk = setupGL();
    if (!glOk) cloudCanvas.style.display = 'none'; // CSS gradient remains as fallback

    /* ---------- state ---------- */
    var W = 1, H = 1, dpr = 1;
    var bolts = [], sheets = [], rain = [];
    var raf = 0, running = false, userPaused = false, onScreen = true, destroyed = false;
    var clock = 12, last = 0, cloudAcc = 1, wasLit = false;
    var lastActivity = 0, lastFlashAt = -1e9, nextAutoAt = null, sheetAt = null;
    var pending = null, aim = null, down = null;
    var motionQuery = global.matchMedia('(prefers-reduced-motion: reduce)');
    var mobileQuery = global.matchMedia(CONFIG.mobileQuery);
    var reduced = motionQuery.matches;

    function makeDrop(anywhere) {
      var depth = Math.random();
      return {
        x: rand(-0.25, 1.05) * W,
        y: anywhere ? rand(-0.1, 1) * H : rand(-0.25, -0.02) * H,
        len: 10 + depth * 22 + rand(0, 6),
        speed: 520 + depth * 620 + rand(0, 120),
        slant: rand(0.18, 0.30),
        layer: depth < 0.5 ? 0 : (depth < 0.82 ? 1 : 2)
      };
    }
    function seedRain() {
      var n = mobileQuery.matches ? rainMobileCount : rainDesktopCount;
      rain = [];
      for (var i = 0; i < n; i++) rain.push(makeDrop(true));
    }

    function resize() {
      var r = root.getBoundingClientRect();
      var w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
      var d = Math.min(global.devicePixelRatio || 1, CONFIG.maxDpr);
      if (w === W && h === H && d === dpr) return;
      var reseed = Math.abs(w - W) > 40; // ignore mobile toolbar height changes
      W = w; H = h; dpr = d;
      fxCanvas.width = Math.round(W * dpr); fxCanvas.height = Math.round(H * dpr);
      haze.width = Math.ceil(W * HAZE_SCALE); haze.height = Math.ceil(H * HAZE_SCALE);
      cloudCanvas.width = Math.max(1, Math.round(W * CONFIG.cloudScale));
      cloudCanvas.height = Math.max(1, Math.round(H * CONFIG.cloudScale));
      if (reseed) seedRain();
      if (running) cloudAcc = 1; else drawStatic();
    }

    /* ---------- events: strikes and sheets ---------- */
    function fireStrike(x, y, now) {
      bolts.push({ start: now, geo: buildBolt(x, y, W, H) });
      lastFlashAt = now;
    }
    function strike(x, y) {
      if (destroyed || reduced || !running) return false;
      if (x == null) x = rand(0.1, 0.9) * W;
      if (y == null) y = rand(0.55, 0.92) * H;
      var now = performance.now();
      if (now - lastFlashAt >= CONFIG.minFlashGapMs) fireStrike(x, y, now);
      else pending = { x: x, y: y }; // latest request wins; fires when the gap has passed
      return true;
    }
    function sheet() {
      if (destroyed || reduced || !running) return false;
      var now = performance.now();
      if (now - lastFlashAt < CONFIG.minFlashGapMs) return false;
      sheets.push({ start: now, dur: rand(700, 1100), x: rand(0.1, 0.9), y: rand(0.55, 0.95),
                    radius: rand(0.45, 0.8), power: rand(0.45, 0.7) });
      lastFlashAt = now;
      return true;
    }

    function schedule(now) {
      if (pending && now - lastFlashAt >= CONFIG.minFlashGapMs) {
        fireStrike(pending.x, pending.y, now); pending = null;
      }
      if (!auto || now - lastActivity < idleMs) return;
      if (sheetAt !== null && now >= sheetAt) { sheet(); sheetAt = null; }
      var first = nextAutoAt === null;
      if (!first && now < nextAutoAt) return;
      if (now - lastFlashAt < CONFIG.minFlashGapMs) return;
      if (first && aim) fireStrike(aim.x, aim.y, now); // first idle strike lands on the pointer
      else fireStrike(rand(0.08, 0.92) * W, rand(0.5, 0.94) * H, now);
      aim = null;
      var gap = rand(autoMinMs, autoMaxMs);
      nextAutoAt = now + gap;
      var room = gap - 2 * CONFIG.minFlashGapMs;
      sheetAt = room > 0 && Math.random() < CONFIG.sheetChance
        ? now + CONFIG.minFlashGapMs + Math.random() * room : null;
    }

    /* ---------- drawing ---------- */
    function renderClouds(lights) {
      if (!glOk || gl.isContextLost()) return;
      flashData.fill(0);
      lights.sort(function (a, b) { return b[2] - a[2]; });
      for (var i = 0; i < Math.min(4, lights.length); i++) flashData.set(lights[i], i * 4);
      gl.viewport(0, 0, cloudCanvas.width, cloudCanvas.height);
      gl.uniform2f(uni.res, cloudCanvas.width, cloudCanvas.height);
      gl.uniform1f(uni.time, clock);
      gl.uniform4fv(uni.flash, flashData);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function drawRain(dt, glow) {
      var styles = [[0.7, 0.09], [1.0, 0.14], [1.3, 0.19]];
      var paths = [new Path2D(), new Path2D(), new Path2D()];
      for (var i = 0; i < rain.length; i++) {
        var d = rain[i];
        d.y += d.speed * dt; d.x += d.speed * d.slant * dt;
        if (d.y > H + d.len || d.x > W * 1.1) d = rain[i] = makeDrop(false);
        paths[d.layer].moveTo(d.x, d.y);
        paths[d.layer].lineTo(d.x - d.len * d.slant, d.y - d.len);
      }
      ctx.strokeStyle = 'rgb(218,210,210)';
      for (var j = 0; j < 3; j++) {
        ctx.lineWidth = styles[j][0];
        ctx.globalAlpha = styles[j][1] * (1 + glow * 0.8);
        ctx.stroke(paths[j]);
      }
    }

    function drawBolts(live) {
      if (!live.length) return;
      var size = Math.min(W, H);
      ctx.globalCompositeOperation = 'lighter';
      // atmospheric scattering around the channel and at the impact point
      live.forEach(function (l) {
        [30, 62, 94, 128].forEach(function (idx) {
          var p = l.geo.trunk[idx], r = size * 0.3;
          ctx.globalAlpha = 0.14 * l.b;
          ctx.drawImage(scatterSprite, p.x - r, p.y - r, r * 2, r * 2);
        });
        var t = l.geo.target, rr = clamp(size * 0.12, 50, 130);
        ctx.globalAlpha = 0.55 * l.b;
        ctx.drawImage(impactSprite, t.x - rr, t.y - rr, rr * 2, rr * 2);
      });

      CONFIG.passes.forEach(function (pass) {
        var c = ctx;
        if (pass.haze) {
          c = hctx;
          c.setTransform(1, 0, 0, 1, 0, 0);
          c.clearRect(0, 0, haze.width, haze.height);
          c.setTransform(HAZE_SCALE, 0, 0, HAZE_SCALE, 0, 0);
          c.globalCompositeOperation = 'lighter';
        }
        c.strokeStyle = pass.color;
        c.lineCap = 'round'; c.lineJoin = 'round';
        live.forEach(function (l) {
          l.geo.tiers.forEach(function (tier) {
            c.lineWidth = pass.width * tier.scale;
            c.globalAlpha = pass.alpha * tier.alpha * l.b;
            c.stroke(tier.path);
          });
        });
        if (pass.haze) {
          ctx.globalAlpha = 1;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(haze, 0, 0, haze.width / HAZE_SCALE, haze.height / HAZE_SCALE);
        }
      });
      ctx.globalCompositeOperation = 'source-over';
    }

    function frame(now) {
      if (!running) return;
      raf = global.requestAnimationFrame(frame);
      var dt = clamp((now - last) / 1000, 0, 0.05);
      last = now; clock += dt;
      now = performance.now();
      schedule(now);

      var aspect = W / H, lights = [], live = [], glow = 0;
      bolts = bolts.filter(function (bolt) {
        var t = (now - bolt.start) / 1000;
        if (t >= CONFIG.pulseEnd + CONFIG.fade) return false;
        var b = strikeEnvelope(t), g = bolt.geo, mid = g.trunk[48];
        live.push({ geo: g, b: b });
        lights.push([mid.x / W * aspect, 1 - clamp(mid.y / H, 0, 1), b, 0.55]);
        lights.push([g.target.x / W * aspect, 1 - g.target.y / H, b * 0.45, 0.28]);
        glow = Math.max(glow, b);
        return true;
      });
      sheets = sheets.filter(function (s) {
        var u = (now - s.start) / s.dur;
        if (u >= 1) return false;
        // one soft swell with a faint internal shimmer
        var b = s.power * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.6)), 2) *
                (0.94 + 0.06 * Math.sin(u * 38));
        lights.push([s.x * aspect, s.y, b, s.radius]);
        glow = Math.max(glow, b * 0.5);
        return true;
      });

      // clouds: 30 fps while calm, full rate while lit
      cloudAcc += dt;
      var lit = lights.length > 0;
      if (lit || wasLit || cloudAcc >= 1 / 31) { renderClouds(lights); cloudAcc = 0; }
      wasLit = lit;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.lineCap = 'round';
      drawRain(dt, glow);
      drawBolts(live);
      ctx.globalAlpha = 1;
    }

    /* Still cloud frame for reduced motion and pause. No flashes, rain or timers. */
    function drawStatic() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
      renderClouds([[0.62 * W / H, 0.72, 0.16, 0.6]]);
    }

    function sync() {
      var should = !destroyed && !userPaused && !reduced && !doc.hidden && onScreen;
      if (should && !running) {
        running = true;
        last = lastActivity = performance.now();
        nextAutoAt = sheetAt = null;
        raf = global.requestAnimationFrame(frame);
      } else if (!should && running) {
        running = false;
        global.cancelAnimationFrame(raf);
        bolts = []; sheets = []; pending = null;
        if (!destroyed) drawStatic(); // never leave a bolt frozen on screen
      }
    }

    /* ---------- input ---------- */
    function local(e) {
      var r = root.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      return x >= 0 && y >= 0 && x <= r.width && y <= r.height ? { x: x, y: y } : null;
    }
    function activity() { lastActivity = performance.now(); nextAutoAt = sheetAt = null; }
    function onMove(e) { activity(); aim = local(e); }
    function onDown(e) {
      activity();
      down = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null;
    }
    function onUp(e) {
      activity();
      if (!interactive || !down || e.pointerId !== down.id) return;
      var moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > 12) return; // a drag or scroll, not a tap
      if (options.ignoreSelector && e.target.closest && e.target.closest(options.ignoreSelector)) return;
      var p = local(e);
      if (p) { aim = null; strike(p.x, p.y); }
    }
    function onCancel() { down = null; activity(); }
    function onMotionChange() {
      reduced = motionQuery.matches;
      sync();
    }
    function onMobileChange() { seedRain(); }
    function onLost(e) { e.preventDefault(); }
    function onRestored() { glOk = setupGL(); cloudAcc = 1; if (!running) drawStatic(); }

    var listeners = [
      [global, 'pointermove', onMove], [global, 'pointerdown', onDown],
      [global, 'pointerup', onUp], [global, 'pointercancel', onCancel],
      [global, 'resize', resize], [doc, 'visibilitychange', sync],
      [motionQuery, 'change', onMotionChange], [mobileQuery, 'change', onMobileChange],
      [cloudCanvas, 'webglcontextlost', onLost], [cloudCanvas, 'webglcontextrestored', onRestored]
    ];
    listeners.forEach(function (l) { l[0].addEventListener(l[1], l[2], { passive: l[1] !== 'webglcontextlost' }); });

    var ro = global.ResizeObserver ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(root);
    var io = global.IntersectionObserver ? new IntersectionObserver(function (entries) {
      onScreen = entries[entries.length - 1].isIntersecting; sync();
    }) : null;
    if (io) io.observe(root);

    W = 0; resize(); seedRain(); sync();

    return {
      strike: strike,
      sheet: sheet,
      pause: function () { userPaused = true; sync(); },
      resume: function () { userPaused = false; sync(); },
      stats: function () {
        return {
          running: running, reducedMotion: reduced, webgl: glOk, rain: rain.length,
          width: W, height: H, cloudWidth: cloudCanvas.width, cloudHeight: cloudCanvas.height,
          bolts: bolts.map(function (b) {
            return { startedAt: b.start, target: b.geo.target, end: b.geo.trunk[b.geo.trunk.length - 1],
                     trunkSegments: b.geo.trunk.length - 1, totalSegments: b.geo.segments };
          }),
          sheets: sheets.length, lastFlashAt: lastFlashAt
        };
      },
      destroy: function () {
        if (destroyed) return;
        destroyed = true; sync();
        listeners.forEach(function (l) { l[0].removeEventListener(l[1], l[2]); });
        if (ro) ro.disconnect();
        if (io) io.disconnect();
        if (gl) { var ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); }
        root.remove();
        restore.forEach(function (r) { host.style[r[0]] = ''; });
      }
    };
  }

  global.StormBackground = { init: init, config: CONFIG, strikeEnvelope: strikeEnvelope };
})(typeof window !== 'undefined' ? window : globalThis);
