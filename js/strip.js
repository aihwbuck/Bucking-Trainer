/* Scan map: a to-scale strip of the stem showing defects by face, the ruler, cuts and logs.
   It is the 2D companion to the 3D view and works as a fallback for placing cuts. */
(function (root) {
  "use strict";
  var E = root.BuckEngine;
  var W = 1000, GL = 84, GR = 16, uid = 0;
  var FACE_NAME = { A: "top", B: "side", C: "bottom", D: "back" };

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function ft(n) { return (n % 1 === 0 ? n.toFixed(0) : n.toFixed(1)) + " ft"; }
  function isDark(hex) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) < 140;
  }

  /* opts: { cuts: [ft], rows: [{ name, pieces: [{from,to,kind,color,label,short,tip}] }], onAdd(ft) } */
  function render(container, stem, opts) {
    var id = ++uid, L = stem.length, X = function (f) { return GL + f * (W - GL - GR) / L; };
    var out = [], y = 6, rows = opts.rows || [];
    out.push('<defs><pattern id="hx' + id + '" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#f3e4df"/><rect width="2.4" height="6" fill="#8b3a2b"/></pattern></defs>');

    rows.forEach(function (row) {
      var h = 30;
      out.push('<text x="' + (GL - 10) + '" y="' + (y + h / 2 + 4) + '" text-anchor="end" class="s-row">' + esc(row.name) + "</text>");
      row.pieces.forEach(function (p) {
        var xa = X(p.from) + 1, w = Math.max(1, X(p.to) - X(p.from) - 2), fill, stroke = "", dark = false;
        if (p.kind === "waste") { fill = "#f1f3f4"; stroke = ' stroke="#aab1b8" stroke-dasharray="3 3"'; }
        else if (p.kind === "cull") { fill = "url(#hx" + id + ")"; }
        else if (p.kind === "plain") { fill = "#e6eaed"; }
        else { fill = p.color; dark = isDark(p.color); }
        out.push('<rect x="' + xa.toFixed(1) + '" y="' + y + '" width="' + w.toFixed(1) + '" height="' + h + '" rx="3" fill="' + fill + '"' + stroke + (p.tip ? ' data-tip="' + esc(p.tip) + '"' : "") + "/>");
        var label = w > 118 ? p.label : (w > 52 ? p.short : "");
        if (label) {
          if (p.kind === "cull") out.push('<rect x="' + (xa + w / 2 - label.length * 3.6 - 6).toFixed(1) + '" y="' + (y + 6) + '" width="' + (label.length * 7.2 + 12).toFixed(1) + '" height="18" rx="2" fill="#fff" pointer-events="none"/>');
          out.push('<text x="' + (xa + w / 2).toFixed(1) + '" y="' + (y + h / 2 + 4.5) + '" text-anchor="middle" class="s-piece" fill="' + (dark ? "#fff" : "#1d2328") + '" pointer-events="none">' + esc(label) + "</text>");
        }
      });
      y += h + 8;
    });

    var facesTop = y + 2, rh = 17;
    ["A", "B", "C", "D"].forEach(function (f, i) {
      var yy = facesTop + i * rh;
      out.push('<rect x="' + X(0) + '" y="' + (yy + 3) + '" width="' + (X(L) - X(0)) + '" height="' + (rh - 6) + '" rx="2" fill="#f1f3f4"/>');
      out.push('<text x="' + (GL - 10) + '" y="' + (yy + rh / 2 + 4) + '" text-anchor="end" class="s-face">' + f + " " + FACE_NAME[f] + "</text>");
    });
    stem.defects.forEach(function (d) {
      if (d.type === "rot") {
        out.push('<rect x="' + X(d.from) + '" y="' + (facesTop + 2) + '" width="' + (X(d.to) - X(d.from)) + '" height="' + (rh * 4 - 4) + '" rx="2" fill="url(#hx' + id + ')" data-tip="Rot, ' + ft(d.from) + " to " + ft(d.to) + '"/>');
        out.push('<text x="' + (X(d.to) + 6) + '" y="' + (facesTop + rh * 2 + 4) + '" class="s-face">rot</text>');
      } else {
        var cy = facesTop + "ABCD".indexOf(d.face) * rh + rh / 2;
        out.push('<circle cx="' + X(d.at).toFixed(1) + '" cy="' + cy + '" r="4.6" fill="#4a3423" stroke="#fff" stroke-width="1.5" data-tip="Knot at ' + (Math.round(d.at * 10) / 10) + " ft, face " + d.face + " (" + FACE_NAME[d.face] + ')"/>');
      }
    });
    var ry = facesTop + rh * 4 + 8, every = L > 40 ? 4 : 2;
    out.push('<line x1="' + X(0) + '" x2="' + X(L) + '" y1="' + ry + '" y2="' + ry + '" class="s-axis"/>');
    for (var t = 0; t <= Math.floor(L); t++) {
      var big = t % every === 0;
      out.push('<line x1="' + X(t) + '" x2="' + X(t) + '" y1="' + ry + '" y2="' + (ry + (big ? 7 : 4)) + '" class="s-axis"/>');
      if (big && L - t > 1.2) out.push('<text x="' + X(t) + '" y="' + (ry + 20) + '" text-anchor="middle" class="s-tick">' + t + "</text>");
    }
    out.push('<line x1="' + X(L) + '" x2="' + X(L) + '" y1="' + ry + '" y2="' + (ry + 7) + '" class="s-axis"/>');
    out.push('<text x="' + X(L) + '" y="' + (ry + 20) + '" text-anchor="middle" class="s-tick">' + (Math.round(L * 10) / 10) + "</text>");
    out.push('<text x="' + (GL - 10) + '" y="' + (ry + 20) + '" text-anchor="end" class="s-face">ft from butt</text>');
    var H = ry + 28;
    (opts.cuts || []).forEach(function (c) {
      out.push('<line x1="' + X(c) + '" x2="' + X(c) + '" y1="2" y2="' + (ry + 2) + '" stroke="#fff" stroke-width="4"/><line x1="' + X(c) + '" x2="' + X(c) + '" y1="2" y2="' + (ry + 2) + '" stroke="#1a56c4" stroke-width="2"/>');
    });

    container.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" class="strip' + (opts.onAdd ? " can-add" : "") + '" role="img" aria-label="' + esc(opts.label || "Scan map of the stem") + '">' + out.join("") + '</svg><div class="strip-tip" hidden></div>';
    var svg = container.firstChild, tip = container.lastChild;
    svg.addEventListener("pointermove", function (ev) {
      var t = ev.target.getAttribute && ev.target.getAttribute("data-tip");
      if (!t) { tip.hidden = true; return; }
      var r = container.getBoundingClientRect();
      tip.textContent = t; tip.hidden = false;
      tip.style.left = Math.min(r.width - 12, Math.max(12, ev.clientX - r.left)) + "px"; tip.style.top = (ev.clientY - r.top) + "px";
    });
    svg.addEventListener("pointerleave", function () { tip.hidden = true; });
    if (opts.onAdd) svg.addEventListener("click", function (ev) {
      var p = svg.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY;
      var q = p.matrixTransform(svg.getScreenCTM().inverse()), f = (q.x - GL) * L / (W - GL - GR);
      if (f <= 0 || f >= L) return;
      opts.onAdd(Math.min(L - E.STEP, Math.max(E.STEP, Math.round(f / E.STEP) * E.STEP)));
    });
  }

  root.Strip = { render: render, ft: ft };
})(this);
