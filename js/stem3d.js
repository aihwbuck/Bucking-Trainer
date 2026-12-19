/* 3D stem viewer (three.js).
   Units are feet. x runs from the butt (0) to the top; y is up; z is toward the viewer.
   Faces: A = top as the stem lies, B = side facing the viewer, C = bottom, D = back.
   The stem is generated from the same taper, sweep and defect data the value engine uses. */
(function (root) {
  "use strict";
  var T = root.THREE, E = root.BuckEngine;
  var M = 72;                                   // segments around the stem
  var TAU = Math.PI * 2;
  var FACE_ANGLE = { A: 0, B: Math.PI / 2, C: Math.PI, D: 1.5 * Math.PI };
  var FACES = ["A", "B", "C", "D"];
  var PAINT = "#1a56c4";                        // marking-paint blue for cuts
  var cache = {};

  function rng(seed) {
    var s = 0;
    for (var i = 0; i < seed.length; i++) s = (s * 31 + seed.charCodeAt(i)) | 0;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function canvas(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  function ftLabel(n) { return (n % 1 === 0 ? n.toFixed(0) : n.toFixed(1)) + " ft"; }
  function wrapAngle(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }
  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

  // ---------- procedural textures ----------
  function tex(c, repeat) {
    var t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; }
    t.anisotropy = 8;
    return t;
  }

  // Oak bark: grey-brown ridges split by long dark fissures. Tiles in both directions.
  function barkTextures() {
    if (cache.bark) return cache.bark;
    var W = 1024, H = 1024, c = canvas(W, H), b = canvas(W, H);
    var g = c.getContext("2d"), h = b.getContext("2d"), r = rng("oak-bark"), i;
    g.fillStyle = "#7a7067"; g.fillRect(0, 0, W, H);
    h.fillStyle = "#b4b4b4"; h.fillRect(0, 0, W, H);
    function wrapped(fn) { for (var ox = -W; ox <= W; ox += W) for (var oy = -H; oy <= H; oy += H) fn(ox, oy); }
    // broad mottling
    for (i = 0; i < 260; i++) {
      var mx = r() * W, my = r() * H, rx = 40 + r() * 120, ry = 10 + r() * 26, dark = r() > 0.5;
      wrapped(function (ox, oy) {
        g.fillStyle = dark ? "rgba(52,44,38,0.16)" : "rgba(168,158,146,0.16)";
        g.beginPath(); g.ellipse(mx + ox, my + oy, rx, ry, 0, 0, TAU); g.fill();
      });
    }
    // fissures: wavy dark lines running along the stem, with a lit edge beside each
    for (i = 0; i < 820; i++) {
      var x0 = r() * W, y0 = r() * H, len = 50 + r() * r() * 420, wd = 1.2 + r() * r() * 6.5;
      var amp = 2 + r() * 7, ph = r() * TAU, fr = 0.012 + r() * 0.02, drift = (r() - 0.5) * 16;
      var pts = [];
      for (var t = 0; t <= len; t += 9) pts.push([x0 + t, y0 + amp * Math.sin(ph + t * fr) + drift * t / len]);
      (function (pts, wd) {
        wrapped(function (ox, oy) {
          function path(dy) { g.beginPath(); h.beginPath(); pts.forEach(function (p, k) { var X = p[0] + ox, Y = p[1] + oy + dy; if (k) { g.lineTo(X, Y); h.lineTo(X, Y); } else { g.moveTo(X, Y); h.moveTo(X, Y); } }); }
          g.lineCap = h.lineCap = "round"; g.lineJoin = h.lineJoin = "round";
          path(wd * 0.5 + 1.2); g.strokeStyle = "rgba(176,166,152,0.30)"; g.lineWidth = Math.max(1, wd * 0.5); g.stroke();
          path(0); g.strokeStyle = "rgba(38,29,23," + (0.55 + Math.min(0.4, wd * 0.07)) + ")"; g.lineWidth = wd; g.stroke();
          h.strokeStyle = "rgba(20,20,20,0.85)"; h.lineWidth = wd + 1; h.stroke();
        });
      })(pts, wd);
    }
    for (i = 0; i < 14000; i++) {
      g.fillStyle = r() > 0.5 ? "rgba(255,250,240,0.06)" : "rgba(20,14,10,0.08)";
      g.fillRect(r() * W, r() * H, 1 + r() * 4, 1 + r() * 1.5);
    }
    for (i = 0; i < 22; i++) {                  // a little grey-green lichen
      var lx = r() * W, ly = r() * H, lr = 10 + r() * 26;
      var gr = g.createRadialGradient(lx, ly, 0, lx, ly, lr);
      gr.addColorStop(0, "rgba(152,162,140,0.25)"); gr.addColorStop(1, "rgba(152,162,140,0)");
      g.fillStyle = gr; g.fillRect(lx - lr, ly - lr, lr * 2, lr * 2);
    }
    var bump = new T.CanvasTexture(b);
    bump.wrapS = bump.wrapT = T.RepeatWrapping;
    cache.bark = { map: tex(c, true), bump: bump };
    return cache.bark;
  }

  // Sawn end: sapwood, heartwood, growth rings; optional rot and crayon face letters.
  function endTexture(rot, letters) {
    var key = "end" + (rot ? 1 : 0) + (letters ? 1 : 0);
    if (cache[key]) return cache[key];
    var S = 512, c = canvas(S, S), g = c.getContext("2d"), r = rng(key), cx = S / 2, cy = S / 2;
    g.fillStyle = "#43372e"; g.fillRect(0, 0, S, S);
    var R = S * 0.48 * 0.94;
    function wobble(rad, a, p) { return rad * (1 + 0.014 * Math.sin(3 * a + p) + 0.009 * Math.sin(5 * a + p * 2)); }
    function ring(rad, p) {
      g.beginPath();
      for (var i = 0; i <= 64; i++) {
        var a = i / 64 * TAU, rr = wobble(rad, a, p);
        if (i) g.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a)); else g.moveTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a));
      }
      g.closePath();
    }
    var gr = g.createRadialGradient(cx, cy, 0, cx, cy, R);
    gr.addColorStop(0, "#b98866"); gr.addColorStop(0.6, "#c49673"); gr.addColorStop(0.68, "#dcc49b"); gr.addColorStop(1, "#d2b88d");
    ring(R, 1.3); g.fillStyle = gr; g.fill();
    for (var i = 2; i < 36; i++) {
      ring(R * i / 36, 1.3 + i * 0.05);
      g.strokeStyle = "rgba(105,66,38," + (0.14 + r() * 0.16) + ")"; g.lineWidth = 0.8 + r() * 1.2; g.stroke();
    }
    g.save(); ring(R, 1.3); g.clip();
    g.strokeStyle = "rgba(60,40,25,0.07)"; g.lineWidth = 1;          // saw marks
    for (i = -S; i < S; i += 9) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + S * 0.35, S); g.stroke(); }
    g.restore();
    g.strokeStyle = "rgba(55,32,18,0.55)"; g.lineWidth = 1.4;        // drying checks
    for (i = 0; i < 4; i++) {
      var a = r() * TAU, l = R * (0.18 + r() * 0.3);
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + l * Math.cos(a), cy + l * Math.sin(a)); g.stroke();
    }
    if (rot) {
      var RR = R * 0.44;
      var halo = g.createRadialGradient(cx, cy, RR * 0.7, cx, cy, RR * 1.35);
      halo.addColorStop(0, "rgba(96,58,36,0.85)"); halo.addColorStop(1, "rgba(96,58,36,0)");
      ring(RR * 1.35, 4); g.fillStyle = halo; g.fill();
      g.beginPath();
      for (i = 0; i <= 48; i++) {
        a = i / 48 * TAU;
        var rr = RR * (1 + 0.16 * Math.sin(3 * a + 1) + 0.1 * Math.sin(7 * a + 2.4));
        if (i) g.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a)); else g.moveTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a));
      }
      g.closePath();
      var rg = g.createRadialGradient(cx, cy, 0, cx, cy, RR * 1.1);
      rg.addColorStop(0, "#120b07"); rg.addColorStop(0.55, "#2a1a10"); rg.addColorStop(1, "#5a3a25");
      g.fillStyle = rg; g.fill();
      for (i = 0; i < 260; i++) {
        a = r() * TAU; rr = RR * (0.5 + r() * 0.75);
        g.fillStyle = r() > 0.5 ? "rgba(20,12,8,0.6)" : "rgba(140,100,70,0.5)";
        g.fillRect(cx + rr * Math.cos(a), cy + rr * Math.sin(a), 2 + r() * 3, 2 + r() * 3);
      }
    }
    if (letters) {
      g.font = "bold 56px Arial, Helvetica, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillStyle = PAINT;
      var d = R * 0.77;
      g.fillText("A", cx, cy - d); g.fillText("B", cx + d, cy + 2); g.fillText("C", cx, cy + d); g.fillText("D", cx - d, cy + 2);
    }
    cache[key] = tex(c);
    return cache[key];
  }

  // A limbed knot: sawn branch stub with bark ridges curling round it. Transparent at the edge.
  function knotTexture() {
    if (cache.knot) return cache.knot;
    var S = 256, c = canvas(S, S), g = c.getContext("2d"), r = rng("knot"), cx = S / 2, cy = S / 2;
    for (var i = 11; i >= 1; i--) {
      var rad = 30 + i * 8.5, alpha = Math.max(0, 0.6 * (1 - i / 12));
      g.strokeStyle = "rgba(34,25,19," + alpha + ")"; g.lineWidth = 3.2;
      g.beginPath(); g.ellipse(cx, cy, rad * 1.18, rad * 0.9, 0, 0, TAU); g.stroke();
      g.strokeStyle = "rgba(150,140,128," + alpha * 0.45 + ")"; g.lineWidth = 2;
      g.beginPath(); g.ellipse(cx, cy, rad * 1.18 - 4, rad * 0.9 - 4, 0, 0, TAU); g.stroke();
    }
    var collar = g.createRadialGradient(cx, cy, 20, cx, cy, 46);
    collar.addColorStop(0, "rgba(30,21,15,1)"); collar.addColorStop(1, "rgba(30,21,15,0)");
    g.fillStyle = collar; g.beginPath(); g.arc(cx, cy, 46, 0, TAU); g.fill();
    var wood = g.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, 27);
    wood.addColorStop(0, "#b78f68"); wood.addColorStop(0.7, "#c9a67c"); wood.addColorStop(1, "#9c7650");
    g.fillStyle = wood; g.beginPath(); g.ellipse(cx, cy, 27, 24, 0, 0, TAU); g.fill();
    g.strokeStyle = "rgba(60,38,22,0.9)"; g.lineWidth = 3; g.stroke();
    for (i = 1; i < 5; i++) { g.strokeStyle = "rgba(100,66,40,0.45)"; g.lineWidth = 1; g.beginPath(); g.ellipse(cx, cy, i * 5.2, i * 4.6, 0, 0, TAU); g.stroke(); }
    g.fillStyle = "#3b2515"; g.beginPath(); g.arc(cx, cy, 2.6, 0, TAU); g.fill();
    g.strokeStyle = "rgba(50,30,18,0.8)"; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 16 + r() * 6, cy - 9); g.stroke();
    cache.knot = tex(c);
    return cache.knot;
  }

  // Logger's tape laid beside the stem, one tick per foot.
  function tapeTexture(L) {
    var ppf = Math.min(128, Math.floor(8000 / (L + 1))), W = Math.ceil((L + 1) * ppf), H = 72;
    var c = canvas(W, H), g = c.getContext("2d");
    g.fillStyle = "#f1c232"; g.fillRect(0, 0, W, H);
    g.fillStyle = "#1c1c1c"; g.strokeStyle = "#1c1c1c";
    g.font = "bold 40px Arial, Helvetica, sans-serif"; g.textBaseline = "middle"; g.textAlign = "center";
    for (var f = 0; f <= L + 1e-6; f += 0.5) {
      var x = (f + 0.5) * ppf, whole = Math.abs(f - Math.round(f)) < 1e-6;
      g.fillRect(x - (whole ? 1.5 : 1), 0, whole ? 3 : 2, whole ? 22 : 12);
      if (whole && Math.round(f) % 2 === 0 && L - f > 0.4) g.fillText(String(Math.round(f)), x, 48);
    }
    return tex(c);
  }

  // ---------- stem surface ----------
  function makeSurface(stem, seed) {
    var r = rng(seed || "stem"), p1 = r() * TAU, p2 = r() * TAU, p3 = r() * TAU;
    var knots = stem.defects.filter(function (d) { return d.type === "knot"; }).map(function (k) {
      var s = k.size || 2;
      return { x: k.at, phi: FACE_ANGLE[k.face] + (r() - 0.5) * 0.45, s: s, hs: Math.max(0.5, s * 0.22), face: k.face };
    });
    function base(x) { return E.diameterAt(stem, Math.min(Math.max(x, 0), stem.length)) / 24; }
    function off(x) {                            // smoothed sideways offset (ft)
      var sum = 0;
      for (var i = -2; i <= 2; i++) sum += E.offsetAt(stem, Math.min(Math.max(x + i * 0.4, 0), stem.length));
      return sum / 5 / 12;
    }
    function radius(x, phi) {
      var b = base(x), fl = Math.max(0, 1 - x / 4);
      var rr = b * (1 + 0.014 * Math.sin(3 * phi + p1 + x * 0.35) + 0.009 * Math.sin(5 * phi + p2 - x * 0.6) + 0.016 * fl * fl * Math.sin(5 * phi + p3));
      for (var i = 0; i < knots.length; i++) {
        var k = knots[i], dx = x - k.x;
        if (Math.abs(dx) > k.hs * 1.6) continue;
        var da = wrapAngle(phi - k.phi) * b, sig = k.hs * 0.42;
        rr += 0.085 * (k.s / 2.5) * Math.exp(-(dx * dx + da * da) / (2 * sig * sig));
      }
      return rr;
    }
    return { base: base, off: off, radius: radius, knots: knots };
  }

  function gridGeometry(nx, ny, fn) {
    var pos = new Float32Array((nx + 1) * (ny + 1) * 3), uv = new Float32Array((nx + 1) * (ny + 1) * 2), idx = [], v = [0, 0, 0, 0, 0];
    for (var i = 0; i <= nx; i++) for (var j = 0; j <= ny; j++) {
      var p = i * (ny + 1) + j;
      fn(i / nx, j / ny, v);
      pos[p * 3] = v[0]; pos[p * 3 + 1] = v[1]; pos[p * 3 + 2] = v[2]; uv[p * 2] = v[3]; uv[p * 2 + 1] = v[4];
      if (i < nx && j < ny) idx.push(p, p + 1, p + ny + 1, p + 1, p + ny + 2, p + ny + 1);
    }
    var g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(pos, 3));
    g.setAttribute("uv", new T.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  function closeSeam(g, nx, ny) {              // average normals where the tube meets itself
    var n = g.attributes.normal;
    for (var i = 0; i <= nx; i++) {
      var a = i * (ny + 1), b = a + ny;
      var x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
      n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
    }
  }

  // ---------- viewer ----------
  function create(container, opts) {
    var stem = opts.stem, L = stem.length, S = makeSurface(stem, opts.seed);
    var renderer;
    try {
      renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch (e) {
      container.innerHTML = '<p class="v3-fallback">The 3D view needs WebGL, which this browser did not provide. Use the scan map below to place cuts.</p>';
      return null;
    }
    container.classList.add("v3");
    container.innerHTML = "";
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.VSMShadowMap;
    var cv = renderer.domElement;
    cv.setAttribute("role", "img");
    cv.setAttribute("aria-label", opts.label || "3D view of the stem");
    container.appendChild(cv);
    var overlay = document.createElement("div"); overlay.className = "v3-overlay"; container.appendChild(overlay);
    var hud = document.createElement("div"); hud.className = "v3-hud"; container.appendChild(hud);

    function y0Guess() { return 1.2; }
    var scene = new T.Scene();
    var camera = new T.PerspectiveCamera(24, 2, 0.5, 400);
    scene.add(new T.HemisphereLight(0xffffff, 0x8d8679, 0.95));
    var sun = new T.DirectionalLight(0xfff4e2, 2.5);
    sun.position.set(L / 2 - 5, 24, 9); sun.target.position.set(L / 2, 0, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    var sc = sun.shadow.camera; sc.left = -L / 2 - 5; sc.right = L / 2 + 5; sc.top = 9; sc.bottom = -9; sc.near = 1; sc.far = 70;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 7; sun.shadow.blurSamples = 16;
    scene.add(sun, sun.target);
    var fill = new T.DirectionalLight(0xeaf1ff, 1.1);         // lifts the butt end and the near side
    fill.position.set(-14, 7, 12); fill.target.position.set(L * 0.3, y0Guess(), 0); scene.add(fill, fill.target);

    var x1 = L * 0.2, x2 = L * 0.8, bunkH = 0.45;
    var y0 = bunkH + S.base(x1) * 1.03;          // height of the stem axis

    var ground = new T.Mesh(new T.PlaneGeometry(600, 600), new T.ShadowMaterial({ opacity: 0.2 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    var bunkMat = new T.MeshStandardMaterial({ color: 0x8b7658, roughness: 0.95 });
    [x1, x2].forEach(function (bx) {
      var hgt = Math.max(0.2, y0 - S.base(bx) * 1.03);
      var m = new T.Mesh(new T.BoxGeometry(0.55, hgt, 5.2), bunkMat);
      m.position.set(bx, hgt / 2, -S.off(bx)); m.castShadow = m.receiveShadow = true; scene.add(m);
    });
    var zTape = S.base(0) + 0.8;
    var tape = new T.Mesh(new T.PlaneGeometry(L + 1, 0.5), new T.MeshStandardMaterial({ map: tapeTexture(L), roughness: 0.8 }));
    tape.rotation.x = -Math.PI / 2; tape.position.set(L / 2, 0.012, zTape); tape.receiveShadow = true; scene.add(tape);

    var bark = barkTextures();
    var barkMat = new T.MeshStandardMaterial({ map: bark.map, bumpMap: bark.bump, bumpScale: 1.6, roughness: 0.96, metalness: 0 });
    var ghostMat = new T.MeshStandardMaterial({ map: bark.map, color: 0xdadada, roughness: 1, transparent: true, opacity: 0.32 });
    var knotMat = new T.MeshStandardMaterial({ map: knotTexture(), transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    var paintMat = new T.MeshStandardMaterial({ color: PAINT, roughness: 0.7 });
    var discMat = new T.MeshBasicMaterial({ color: PAINT, transparent: true, opacity: 0.13, side: T.DoubleSide, depthWrite: false });
    var ghostRingMat = new T.MeshBasicMaterial({ color: PAINT, transparent: true, opacity: 0.55 });
    var capMats = {};
    function capMat(rot, letters, ghost) {
      var k = (rot ? 1 : 0) + "" + (letters ? 1 : 0) + (ghost ? 1 : 0);
      if (!capMats[k]) capMats[k] = new T.MeshStandardMaterial({ map: endTexture(rot, letters), roughness: 0.85, side: T.DoubleSide, transparent: !!ghost, opacity: ghost ? 0.4 : 1 });
      return capMats[k];
    }
    var bandMats = {};
    function bandMat(color) { if (!bandMats[color]) bandMats[color] = new T.MeshStandardMaterial({ color: color, roughness: 0.75 }); return bandMats[color]; }

    var home = opts.view || { yaw: -0.72, pitch: 0.34 }, head = opts.headroom === undefined ? 1.3 : opts.headroom;
    var st = {
      cuts: (opts.cuts || []).slice(), pieces: null, roll: 0,
      yaw: home.yaw, pitch: home.pitch, dist: 30, tx: L / 2, fitted: true, hover: null, anim: null
    };
    var dyn = new T.Group(); scene.add(dyn);
    var cutGroup = new T.Group(); scene.add(cutGroup);
    var ghost = new T.Group(); ghost.visible = false; scene.add(ghost);
    var barkMeshes = [];

    function pt(x, phi, lift, v) {
      var rr = S.radius(x, phi) + (lift || 0), a = phi + st.roll;
      v[0] = x; v[1] = y0 + rr * Math.cos(a); v[2] = rr * Math.sin(a) - S.off(x);
    }
    function tube(a, b, lift, perFt) {
      var nx = Math.max(1, Math.ceil((b - a) * (perFt || 9)));
      var g = gridGeometry(nx, M, function (u, w, v) {
        var x = a + (b - a) * u, phi = w * TAU;
        pt(x, phi, lift, v); v[3] = x / 5; v[4] = w;
      });
      closeSeam(g, nx, M);
      return g;
    }
    function cap(x, dir) {
      var pos = new Float32Array((M + 2) * 3), uv = new Float32Array((M + 2) * 2), nor = new Float32Array((M + 2) * 3), idx = [], v = [0, 0, 0];
      pos[0] = x; pos[1] = y0; pos[2] = -S.off(x); uv[0] = 0.5; uv[1] = 0.5; nor[0] = dir;
      for (var j = 0; j <= M; j++) {
        var phi = j / M * TAU, p = j + 1;
        pt(x, phi, 0, v);
        pos[p * 3] = x; pos[p * 3 + 1] = v[1]; pos[p * 3 + 2] = v[2];
        uv[p * 2] = 0.5 + 0.48 * Math.sin(phi); uv[p * 2 + 1] = 0.5 + 0.48 * Math.cos(phi);
        nor[p * 3] = dir;
        if (j < M) idx.push(0, p, p + 1);
      }
      var g = new T.BufferGeometry();
      g.setAttribute("position", new T.BufferAttribute(pos, 3));
      g.setAttribute("uv", new T.BufferAttribute(uv, 2));
      g.setAttribute("normal", new T.BufferAttribute(nor, 3));
      g.setIndex(idx);
      return g;
    }
    function knotPatch(k, a, b) {
      var bs = S.base(k.x);
      return gridGeometry(10, 10, function (u, w, v) {
        var x = Math.min(b, Math.max(a, k.x + (u * 2 - 1) * k.hs * 1.15)), phi = k.phi + (w * 2 - 1) * k.hs / bs;
        pt(x, phi, 0.012, v); v[3] = u; v[4] = w;
      });
    }
    function hasRot(x) {
      return stem.defects.some(function (d) { return d.type === "rot" && d.from <= x + 1e-6 && x < d.to - 1e-6; });
    }
    function clearGroup(grp) {
      for (var i = grp.children.length - 1; i >= 0; i--) { var m = grp.children[i]; grp.remove(m); if (m.geometry) m.geometry.dispose(); }
    }
    function addMesh(grp, geo, mat, shadow) {
      var m = new T.Mesh(geo, mat);
      if (shadow) { m.castShadow = true; m.receiveShadow = true; }
      grp.add(m); return m;
    }

    function buildStem() {
      clearGroup(dyn); barkMeshes = [];
      var segs = st.pieces ? st.pieces.map(function (p, i, all) {
        return { a: p.from + (i ? 0.07 : 0), b: p.to - (i < all.length - 1 ? 0.07 : 0), from: p.from, to: p.to, waste: p.kind === "waste", color: p.color };
      }) : [{ a: 0, b: L, from: 0, to: L }];
      segs.forEach(function (sg) {
        var m = addMesh(dyn, tube(sg.a, sg.b, 0), sg.waste ? ghostMat : barkMat, !sg.waste);
        barkMeshes.push(m);
        addMesh(dyn, cap(sg.a, -1), capMat(hasRot(sg.from), sg.from === 0, sg.waste), !sg.waste);
        addMesh(dyn, cap(sg.b, 1), capMat(false, false, sg.waste), !sg.waste);
        if (!sg.waste) S.knots.forEach(function (k) {
          if (k.x >= sg.from - 1e-6 && k.x < sg.to - 1e-6) addMesh(dyn, knotPatch(k, sg.a, sg.b), knotMat, false).receiveShadow = true;
        });
        if (st.pieces && !sg.waste && sg.color) {
          var w = Math.min(0.5, (sg.b - sg.a) * 0.12);
          addMesh(dyn, tube(sg.a + 0.3, sg.a + 0.3 + w, 0.015, 14), bandMat(sg.color), false);
          addMesh(dyn, tube(sg.b - 0.3 - w, sg.b - 0.3, 0.015, 14), bandMat(sg.color), false);
        }
      });
    }
    function ringAt(grp, x, mat, withDisc) {
      addMesh(grp, tube(x - 0.055, x + 0.055, 0.016, 20), mat, false);
      if (withDisc) {
        var d = new T.Mesh(new T.CircleGeometry(S.base(x) * 1.45, 40), discMat);
        d.rotation.y = Math.PI / 2; d.position.set(x, y0, -S.off(x)); grp.add(d);
      }
    }
    function buildCuts() {
      clearGroup(cutGroup);
      if (st.pieces) return;
      st.cuts.forEach(function (c) { ringAt(cutGroup, c, paintMat, true); });
    }
    function buildGhost() {
      clearGroup(ghost);
      ghost.visible = st.hover !== null && !st.pieces;
      container.classList.toggle("is-aim", ghost.visible);
      if (ghost.visible) ringAt(ghost, st.hover, ghostRingMat, false);
    }

    // ----- overlay labels -----
    var chips = [], pieceLabels = [], ghostLabel = document.createElement("div");
    ghostLabel.className = "v3-ghost"; ghostLabel.hidden = true; overlay.appendChild(ghostLabel);
    function topAnchor(x, extra) {
      return new T.Vector3(x, y0 + S.base(x) * 1.08 + (extra || 0), -S.off(x));
    }
    function syncChips() {
      var want = st.pieces || !opts.interactive ? 0 : st.cuts.length;
      while (chips.length > want) overlay.removeChild(chips.pop());
      while (chips.length < want) {
        var el = document.createElement("div");
        el.className = "v3-cut"; el.tabIndex = 0; el.setAttribute("role", "slider");
        el.setAttribute("aria-valuemin", "0.5"); el.setAttribute("aria-valuemax", String(L - 0.5));
        el.innerHTML = '<span class="v3-cut-t"></span><button type="button" class="v3-cut-x" tabindex="-1" aria-hidden="true">×</button>';
        overlay.appendChild(el); chips.push(el); bindChip(el);
      }
      chips.forEach(function (el, i) {
        var c = st.cuts[i];
        el.dataset.i = i;
        el.firstChild.textContent = ftLabel(c);
        el.setAttribute("aria-label", "Cut " + (i + 1));
        el.setAttribute("aria-valuenow", String(c));
        el.setAttribute("aria-valuetext", ftLabel(c) + " from the butt");
      });
    }
    function syncPieceLabels() {
      pieceLabels.forEach(function (el) { overlay.removeChild(el); });
      pieceLabels = [];
      (st.pieces || []).forEach(function (p) {
        var el = document.createElement("div");
        el.className = "v3-piece" + (p.kind === "waste" ? " is-waste" : "");
        el.innerHTML = "<b></b><span></span>";
        el.firstChild.textContent = p.label; el.lastChild.textContent = p.sub || "";
        overlay.appendChild(el); pieceLabels.push(el);
      });
    }
    var v3 = new T.Vector3();
    function place(el, world, w, h) {
      v3.copy(world).project(camera);
      if (v3.z > 1 || v3.z < -1) { el.style.visibility = "hidden"; return null; }
      var sx = (v3.x * 0.5 + 0.5) * w, sy = (-v3.y * 0.5 + 0.5) * h;
      el.style.visibility = "visible";
      el.style.transform = "translate(" + sx.toFixed(1) + "px," + sy.toFixed(1) + "px) translate(-50%,-100%)";
      return sx;
    }
    function layoutLabels() {
      var w = container.clientWidth, h = container.clientHeight;
      chips.forEach(function (el, i) { place(el, topAnchor(st.cuts[i], 0.25), w, h); });
      (st.pieces || []).forEach(function (p, i) {
        var el = pieceLabels[i];
        v3.copy(topAnchor(p.from)).project(camera); var xa = (v3.x * 0.5 + 0.5) * w;
        v3.copy(topAnchor(p.to)).project(camera); var xb = (v3.x * 0.5 + 0.5) * w;
        var span = Math.abs(xb - xa);
        if (span < (p.kind === "waste" ? 52 : 84)) { el.style.visibility = "hidden"; return; }
        place(el, topAnchor((p.from + p.to) / 2, 0.3), w, h);
      });
      if (st.hover !== null && !st.pieces) { ghostLabel.hidden = false; ghostLabel.textContent = ftLabel(st.hover); place(ghostLabel, topAnchor(st.hover, 0.25), w, h); }
      else ghostLabel.hidden = true;
      var up = FACES[((Math.round(-st.roll / (Math.PI / 2)) % 4) + 4) % 4];
      hud.textContent = "Face up: " + up;
    }

    // ----- camera -----
    var vfov = camera.fov * Math.PI / 180;
    var probe = new T.PerspectiveCamera(camera.fov, 2, 0.5, 400);
    function poseCamera(cam, d) {
      var cp = Math.cos(st.pitch), ty = y0 * 0.75;
      cam.position.set(st.tx + d * Math.sin(st.yaw) * cp, ty + d * Math.sin(st.pitch), d * Math.cos(st.yaw) * cp);
      cam.lookAt(st.tx, ty, 0);
      cam.updateMatrixWorld();
    }
    function fitDist() {                         // closest distance that keeps the whole stem in frame
      var rB = S.base(0), rT = S.base(L), oT = -S.off(L);
      var pts = [[-0.4, y0 + rB + head, 0], [-0.4, 0, zTape + 0.3], [-0.4, y0, -rB], [L + 0.4, y0 + rT + head, oT], [L + 0.4, 0, zTape + 0.3], [L + 0.4, y0, oT - rT]];
      probe.aspect = camera.aspect; probe.updateProjectionMatrix();
      var lo = 4, hi = 500, v = new T.Vector3();
      for (var i = 0; i < 24; i++) {
        var mid = (lo + hi) / 2, ok = true;
        poseCamera(probe, mid);
        for (var j = 0; j < pts.length && ok; j++) {
          v.set(pts[j][0], pts[j][1], pts[j][2]).project(probe);
          ok = Math.abs(v.x) < 0.93 && v.y < 0.8 && v.y > -0.86 && v.z < 1;
        }
        if (ok) hi = mid; else lo = mid;
      }
      return hi;
    }
    function applyCamera() { poseCamera(camera, st.dist); }
    function resize() {
      var w = container.clientWidth, h = container.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      if (st.fitted) st.dist = fitDist();
      invalidate();
    }

    var raf = 0, disposed = false;
    function invalidate() { if (!raf && !disposed) raf = requestAnimationFrame(tick); }
    function tick(now) {
      raf = 0;
      if (st.anim) {
        var a = st.anim, k = Math.min(1, (now - a.t0) / a.ms), e = ease(k);
        if (a.t0 === 0) { a.t0 = now; k = 0; e = 0; }
        for (var key in a.to) st[key] = a.from[key] + (a.to[key] - a.from[key]) * e;
        if ("roll" in a.to) { buildStem(); buildCuts(); buildGhost(); }
        if (k >= 1) { st.anim = null; if (a.done) a.done(); } else invalidate();
      }
      applyCamera();
      renderer.render(scene, camera);
      layoutLabels();
      shareCamera();
    }
    // Lets a second viewer follow this one: report the camera whenever it changes.
    var lastSig = "";
    function camSig() { return [st.yaw, st.pitch, st.dist, st.tx, st.roll].map(function (v) { return v.toFixed(4); }).join(",") + (st.fitted ? "f" : ""); }
    function shareCamera() {
      var sg = camSig();
      if (sg === lastSig) return;
      lastSig = sg;
      if (opts.onCamera) opts.onCamera({ yaw: st.yaw, pitch: st.pitch, dist: st.dist, tx: st.tx, roll: st.roll, fitted: st.fitted });
    }
    function setCamera(c) {
      var rolled = Math.abs(c.roll - st.roll) > 1e-6;
      st.anim = null;
      st.yaw = c.yaw; st.pitch = c.pitch; st.dist = c.dist; st.tx = c.tx; st.roll = c.roll; st.fitted = c.fitted;
      lastSig = camSig();
      if (rolled) { buildStem(); buildCuts(); }
      invalidate();
    }
    var reduce = root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function animate(to, ms, done) {
      var from = {};
      for (var key in to) from[key] = st[key];
      if (reduce) { for (key in to) st[key] = to[key]; if ("roll" in to) { buildStem(); buildCuts(); } if (done) done(); invalidate(); return; }
      st.anim = { from: from, to: to, ms: ms, t0: 0, done: done };
      invalidate();
    }
    function announce(name) { container.dispatchEvent(new CustomEvent("viewchange", { detail: name })); }
    function setView(name) {
      announce(name === "side" || name === "top" || name === "butt" ? name : "fit");
      var yaw = st.yaw, to;
      // keep yaw continuous so the camera takes the short way round
      function near(target) { return target + Math.round((yaw - target) / TAU) * TAU; }
      if (name === "side") to = { yaw: near(0), pitch: 0.1, tx: L / 2 };
      else if (name === "top") to = { yaw: near(0), pitch: 1.42, tx: L / 2 };
      else if (name === "butt") to = { yaw: near(-1.15), pitch: 0.2, tx: Math.min(4, L / 2), dist: 15 };
      else to = { yaw: near(home.yaw), pitch: home.pitch, tx: L / 2 };
      if (!("dist" in to)) { var keep = st.yaw; st.yaw = to.yaw; to.dist = fitDist(); st.yaw = keep; st.fitted = true; } else st.fitted = false;
      animate(to, 420);
    }
    function zoom(f, px) {
      var max = fitDist() * 1.25, d = Math.min(max, Math.max(4, st.dist * f)), real = d / st.dist;
      if (px !== undefined) st.tx = Math.min(L, Math.max(0, px + (st.tx - px) * real));
      st.dist = d; st.fitted = false; invalidate();
    }
    function roll() { animate({ roll: st.roll + Math.PI / 2 }, 520); }

    // ----- picking -----
    var ray = new T.Raycaster(), ndc = new T.Vector2(), plane = new T.Plane(), hitV = new T.Vector3();
    function setRay(ev) {
      var r = cv.getBoundingClientRect();
      ndc.set((ev.clientX - r.left) / r.width * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
    }
    function snap(f) { return Math.min(L - E.STEP, Math.max(E.STEP, Math.round(f / E.STEP) * E.STEP)); }
    function xOnStem(ev) {                       // where the pointer touches the bark, or null
      setRay(ev);
      var h = ray.intersectObjects(barkMeshes, false);
      return h.length ? h[0].point.x : null;
    }
    function xOnAxis(ev) {                       // pointer projected onto the stem axis (for dragging)
      setRay(ev);
      var n = camera.getWorldDirection(new T.Vector3()); n.x = 0;
      if (n.lengthSq() < 1e-6) n.set(0, 1, 0);
      plane.setFromNormalAndCoplanarPoint(n.normalize(), new T.Vector3(0, y0, 0));
      return ray.ray.intersectPlane(plane, hitV) ? hitV.x : null;
    }
    function taken(c, except) { return st.cuts.some(function (k, j) { return j !== except && Math.abs(k - c) < 1e-9; }); }
    function emit(final) { if (opts.onChange) opts.onChange(st.cuts.slice(), final); }
    function cutsChanged(final) { buildCuts(); syncChips(); invalidate(); emit(final); }

    function bindChip(el) {
      var dragging = false;
      el.addEventListener("pointerdown", function (ev) {
        var i = +el.dataset.i;
        if (ev.target.classList.contains("v3-cut-x")) { st.cuts.splice(i, 1); cutsChanged(true); ev.preventDefault(); return; }
        dragging = true; el.setPointerCapture(ev.pointerId); el.classList.add("is-drag"); ev.preventDefault(); el.focus();
      });
      el.addEventListener("pointermove", function (ev) {
        if (!dragging) return;
        var i = +el.dataset.i, x = xOnAxis(ev);
        if (x === null) return;
        var c = snap(x);
        if (c !== st.cuts[i] && !taken(c, i)) { st.cuts[i] = c; cutsChanged(false); }
      });
      function end() { if (dragging) { dragging = false; el.classList.remove("is-drag"); emit(true); } }
      el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
      el.addEventListener("keydown", function (ev) {
        var i = +el.dataset.i, step = ev.shiftKey ? 1 : E.STEP;
        if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
          var c = snap(st.cuts[i] + (ev.key === "ArrowLeft" ? -step : step));
          if (!taken(c, i)) { st.cuts[i] = c; cutsChanged(true); }
          ev.preventDefault();
        } else if (ev.key === "Delete" || ev.key === "Backspace") {
          st.cuts.splice(i, 1); cutsChanged(true); ev.preventDefault();
        }
      });
    }

    var ptrs = {}, down = null, pinch = null;
    function count() { return Object.keys(ptrs).length; }
    cv.addEventListener("pointerdown", function (ev) {
      ptrs[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      cv.setPointerCapture(ev.pointerId);
      if (count() === 1) down = { x: ev.clientX, y: ev.clientY, moved: false, pan: ev.shiftKey || ev.button === 1 || ev.button === 2 };
      else if (count() === 2) {
        var k = Object.keys(ptrs), a = ptrs[k[0]], b = ptrs[k[1]];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2 }; down = null;
      }
      st.hover = null; buildGhost(); invalidate();
    });
    cv.addEventListener("pointermove", function (ev) {
      var p = ptrs[ev.pointerId];
      if (p && pinch && count() === 2) {
        p.x = ev.clientX; p.y = ev.clientY;
        var k = Object.keys(ptrs), a = ptrs[k[0]], b = ptrs[k[1]], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2;
        if (pinch.d > 0) zoom(pinch.d / d);
        pan(mx - pinch.mx); pinch.d = d; pinch.mx = mx; return;
      }
      if (p && down) {
        var dx = ev.clientX - p.x, dy = ev.clientY - p.y;
        if (!down.moved && Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 4) { down.moved = true; cv.classList.add("is-orbit"); if (!down.pan) announce(null); }
        if (down.moved) {
          if (down.pan) pan(dx);
          else { st.yaw -= dx * 0.006; st.pitch = Math.min(1.5, Math.max(0.04, st.pitch + dy * 0.005)); if (st.fitted) st.dist = fitDist(); }
          st.anim = null; invalidate();
        }
        p.x = ev.clientX; p.y = ev.clientY; return;
      }
      if (!opts.interactive || st.pieces || ev.pointerType === "touch") return;
      var x = xOnStem(ev), hv = x === null ? null : snap(x);
      if (hv !== null && taken(hv)) hv = null;
      if (hv !== st.hover) { st.hover = hv; buildGhost(); invalidate(); }
    });
    function pan(dxPx) {
      var wpp = 2 * st.dist * Math.tan(vfov / 2) / container.clientHeight;
      st.tx = Math.min(L, Math.max(0, st.tx - dxPx * wpp * (Math.cos(st.yaw) >= 0 ? 1 : -1)));
      st.fitted = false; invalidate();
    }
    function up(ev) {
      var was = down;
      delete ptrs[ev.pointerId];
      if (count() < 2) pinch = null;
      cv.classList.remove("is-orbit");
      if (count() === 0) down = null;
      if (was && !was.moved && opts.interactive && !st.pieces && ev.type === "pointerup") {
        var x = xOnStem(ev);
        if (x !== null) { var c = snap(x); if (!taken(c)) { st.cuts.push(c); st.hover = null; buildGhost(); cutsChanged(true); } }
      }
    }
    cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    cv.addEventListener("pointerleave", function () { if (st.hover !== null) { st.hover = null; buildGhost(); invalidate(); } });
    cv.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });
    cv.addEventListener("wheel", function (ev) {
      if (!(ev.ctrlKey || ev.metaKey)) return;   // plain scrolling still scrolls the page
      ev.preventDefault();
      var x = xOnAxis(ev);
      zoom(Math.exp(ev.deltaY * 0.01), x === null ? undefined : Math.min(L, Math.max(0, x)));
    }, { passive: false });

    var ro = new ResizeObserver(resize); ro.observe(container);
    st.dist = fitDist();
    buildStem(); buildCuts(); syncChips();
    resize();

    return {
      setCuts: function (c) { st.cuts = c.slice(); buildCuts(); syncChips(); invalidate(); },
      setPieces: function (p) { st.pieces = p; st.hover = null; buildStem(); buildCuts(); buildGhost(); syncChips(); syncPieceLabels(); invalidate(); },
      setView: setView, roll: roll, setCamera: setCamera,
      zoomIn: function () { zoom(0.8); }, zoomOut: function () { zoom(1.25); },
      renderNow: function () { if (raf) cancelAnimationFrame(raf); raf = 0; tick(performance.now()); },
      dispose: function () {
        disposed = true; if (raf) cancelAnimationFrame(raf);
        ro.disconnect(); clearGroup(dyn); clearGroup(cutGroup); clearGroup(ghost);
        renderer.dispose(); if (renderer.forceContextLoss) renderer.forceContextLoss();
        container.innerHTML = "";
      }
    };
  }

  root.Stem3D = { create: create };
})(this);
