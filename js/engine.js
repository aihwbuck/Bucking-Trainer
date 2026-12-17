/* Bucking value engine for the training mock-up.
   Positions are feet from the butt. Diameters are inches inside bark.
   Pieces are 8–16 ft (whole feet) plus 0.5 ft trim; anything else is waste.
   Volume: Doyle rule. Sweep deduction: (sweep − allowance) / SED,
   allowance 2 in for pieces up to 10 ft and 3 in for longer pieces. */
(function (root) {
  "use strict";

  var STEP = 0.5;          // cut positions snap to 0.5 ft
  var TRIM = 0.5;          // trim allowance per piece (ft)
  var FACES = ["A", "B", "C", "D"];

  function diameterAt(stem, x) {
    var t = Math.min(Math.max(x / stem.length, 0), 1);
    var d = stem.dTop + (stem.dButt - stem.dTop) * (1 - t);
    if (stem.flare) {
      var f = Math.max(0, 1 - x / stem.flare.length);
      d += stem.flare.extra * f * f;
    }
    return d;
  }

  // Centre-line offset in inches (sideways bow), for sweep.
  function offsetAt(stem, x) {
    var s = stem.sweep;
    if (s && s.points) {                       // piecewise-linear crook
      var p = s.points;
      if (x <= p[0][0]) return p[0][1];
      for (var i = 1; i < p.length; i++) {
        if (x <= p[i][0]) {
          var t = (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0]);
          return p[i - 1][1] + t * (p[i][1] - p[i - 1][1]);
        }
      }
      return p[p.length - 1][1];
    }
    if (!s || x <= s.from || x >= s.to) return 0;
    return s.amp * Math.sin(Math.PI * (x - s.from) / (s.to - s.from));
  }

  function sweepOf(stem, a, b) {
    var oa = offsetAt(stem, a), ob = offsetAt(stem, b), worst = 0;
    for (var x = a; x <= b + 1e-9; x += 0.25) {
      var chord = oa + (ob - oa) * (x - a) / (b - a);
      worst = Math.max(worst, Math.abs(offsetAt(stem, x) - chord));
    }
    return worst;
  }

  function nominalLength(len) {
    var n = len - TRIM;
    var r = Math.round(n);
    if (Math.abs(n - r) < 1e-6 && r >= 8 && r <= 16) return r;
    return null;
  }

  function defectsIn(stem, a, b) {
    return stem.defects.filter(function (d) {
      if (d.type === "rot") return d.from < b - 1e-9 && d.to > a + 1e-9;
      return d.at >= a - 1e-9 && d.at < b - 1e-9;
    });
  }

  function gradePiece(prices, sed, clear, nominal) {
    for (var i = 0; i < prices.grades.length; i++) {
      var g = prices.grades[i];
      if (sed >= g.minSED && clear >= g.minClear &&
          nominal >= (g.minLen || 8) && nominal <= (g.maxLen || 16)) return g;
    }
    return prices.pulp;
  }

  // Value one piece from a to b (feet from butt).
  function valuePiece(stem, prices, a, b) {
    var len = b - a;
    var nominal = nominalLength(len);
    var piece = { from: a, to: b, length: len, nominal: nominal,
                  defects: defectsIn(stem, a, b) };
    if (nominal === null) {
      piece.status = "waste";
      piece.grade = { id: "W", name: "Off-length", price: 0 };
      piece.sed = Math.floor(diameterAt(stem, b));
      piece.gross = piece.net = piece.value = 0;
      piece.sweep = sweepOf(stem, a, b);
      piece.clear = null;
      return piece;
    }
    piece.status = "ok";
    piece.sed = Math.floor(diameterAt(stem, b) + 1e-9);
    var faces = {};
    var rot = false;
    piece.defects.forEach(function (d) {
      if (d.type === "rot") rot = true; else if (d.face) faces[d.face] = true;
    });
    piece.clear = 4 - Object.keys(faces).length;
    piece.sweep = sweepOf(stem, a, b);
    piece.gross = Math.max(0, Math.pow(piece.sed - 4, 2) * nominal / 16);
    var allowance = nominal <= 10 ? 2 : 3;
    piece.sweepDeduction = Math.min(1, Math.max(0, (piece.sweep - allowance) / piece.sed));
    if (rot) {
      piece.grade = prices.cull;
      piece.net = 0;
      piece.value = 0;
      piece.status = "cull";
      return piece;
    }
    piece.grade = gradePiece(prices, piece.sed, piece.clear, nominal);
    piece.net = piece.gross * (1 - piece.sweepDeduction);
    piece.value = piece.net * piece.grade.price / 1000;
    return piece;
  }

  // Split the stem at the given cuts and value every piece.
  function evaluate(stem, prices, cuts) {
    var pts = [0].concat(cuts.slice().sort(function (a, b) { return a - b; }), [stem.length]);
    var pieces = [];
    for (var i = 0; i < pts.length - 1; i++) {
      if (pts[i + 1] - pts[i] < 1e-9) continue;
      pieces.push(valuePiece(stem, prices, pts[i], pts[i + 1]));
    }
    return summarise(pieces);
  }

  function summarise(pieces) {
    var total = 0, gross = 0, net = 0, used = 0;
    pieces.forEach(function (p) {
      total += p.value; gross += p.gross; net += p.net;
      if (p.status === "ok") used += p.length;
    });
    return { pieces: pieces, value: total, gross: gross, net: net, used: used };
  }

  // Best value: dynamic programming over 0.5 ft positions.
  // A segment is either a valued piece or waste of any length.
  function optimise(stem, prices) {
    var n = Math.round(stem.length / STEP);
    var best = new Array(n + 1).fill(-Infinity);
    var from = new Array(n + 1).fill(-1);
    var kind = new Array(n + 1).fill(null);
    best[0] = 0;
    for (var i = 1; i <= n; i++) {
      // waste one step
      if (best[i - 1] > best[i]) { best[i] = best[i - 1]; from[i] = i - 1; kind[i] = "waste"; }
      for (var L = 8; L <= 16; L++) {
        var j = i - Math.round((L + TRIM) / STEP);
        if (j < 0 || best[j] === -Infinity) continue;
        var p = valuePiece(stem, prices, j * STEP, i * STEP);
        var v = best[j] + p.value;
        if (v > best[i] + 1e-9) { best[i] = v; from[i] = j; kind[i] = "piece"; }
      }
    }
    // Rebuild the cut list, merging adjacent waste steps.
    var cuts = [], k = n, segs = [];
    while (k > 0) { segs.push({ to: k, from: from[k], kind: kind[k] }); k = from[k]; }
    segs.reverse();
    var merged = [];
    segs.forEach(function (s) {
      var last = merged[merged.length - 1];
      if (last && last.kind === "waste" && s.kind === "waste") last.to = s.to;
      else merged.push({ from: s.from, to: s.to, kind: s.kind });
    });
    merged.forEach(function (s, idx) { if (idx > 0) cuts.push(s.from * STEP); });
    var result = evaluate(stem, prices, cuts);
    result.cuts = cuts;
    return result;
  }

  // Fill from the butt with the longest standard length that fits (8,10,12,16 ft).
  function standardLengths(stem) {
    var lengths = [16, 12, 10, 8], x = 0, cuts = [];
    while (true) {
      var placed = false;
      for (var i = 0; i < lengths.length; i++) {
        if (x + lengths[i] + TRIM <= stem.length + 1e-9) {
          x += lengths[i] + TRIM; cuts.push(x); placed = true; break;
        }
      }
      if (!placed) break;
    }
    if (cuts.length && Math.abs(cuts[cuts.length - 1] - stem.length) < 1e-9) cuts.pop();
    return cuts;
  }

  var api = { STEP: STEP, TRIM: TRIM, FACES: FACES, diameterAt: diameterAt, offsetAt: offsetAt,
              sweepOf: sweepOf, nominalLength: nominalLength, valuePiece: valuePiece,
              evaluate: evaluate, optimise: optimise, standardLengths: standardLengths };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.BuckEngine = api;
})(this);
