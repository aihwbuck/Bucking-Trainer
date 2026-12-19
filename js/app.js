/* Bucking Trainer: page flow.
   Routes: #home, #s/<id>, #s/<id>/result, #summary */
(function () {
  "use strict";
  var E = window.BuckEngine, P = window.BUCK_PRICES, S = window.BUCK_SCENARIOS;
  var SHORT = { "read-the-stem": "Read the stem", "volume-vs-value": "Volume or value", "butt-rot": "Rot in the butt", "heavy-sweep": "Heavy sweep" };
  var PRACTISES = { "read-the-stem": "Fitting logs to the clear wood", "volume-vs-value": "Giving up volume for grade", "butt-rot": "Dealing with rot (rare)", "heavy-sweep": "Dealing with a crook (extreme)" };
  var app = document.getElementById("app"), rail = document.getElementById("rail");
  var KEY = "bucking-trainer.v2";
  var view = null, view2 = null;          // view2 is the second 3D viewer on the result page

  S.forEach(function (s) { s.best = E.optimise(s.stem, P); });

  var store = { cuts: {}, results: {} };
  try { var raw = localStorage.getItem(KEY); if (raw) store = Object.assign(store, JSON.parse(raw)); } catch (e) { /* storage unavailable */ }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* ignore */ } }

  // ---------- helpers ----------
  function $(sel, el) { return (el || document).querySelector(sel); }
  function money(v) { return "$" + v.toFixed(2); }
  function ft(n) { return (n % 1 === 0 ? n.toFixed(0) : n.toFixed(1)) + " ft"; }
  function pct(v) { return Math.round(v * 100) + "%"; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function byId(id) { for (var i = 0; i < S.length; i++) if (S[i].id === id) return i; return -1; }
  function sorted(c) { return c.slice().sort(function (a, b) { return a - b; }); }
  function swatch(p) {
    if (p.status === "waste") return '<i class="sw sw-waste"></i>Waste';
    if (p.status === "cull") return '<i class="sw sw-cull"></i>Cull, rot';
    return '<i class="sw" style="background:' + p.grade.color + '"></i>' + esc(p.grade.name);
  }
  function tier(v) { return v >= 0.9 ? "is-good" : v >= 0.6 ? "is-mid" : "is-low"; }
  function dropView() { if (view) { view.dispose(); view = null; } if (view2) { view2.dispose(); view2 = null; } }

  // Pieces as the 3D view and the scan map want them.
  function shownPieces(r) {
    return r.pieces.map(function (p) {
      if (p.status === "waste") return { from: p.from, to: p.to, kind: "waste", label: "Waste, " + ft(p.length), short: "Waste", sub: "", tip: "Waste, " + ft(p.from) + " to " + ft(p.to) };
      var cull = p.status === "cull", name = cull ? "Cull" : p.grade.name;
      return {
        from: p.from, to: p.to, kind: cull ? "cull" : "ok", color: p.grade.color,
        label: name + ", " + p.nominal + " ft", short: name, sub: money(p.value),
        tip: name + ", " + ft(p.from) + " to " + ft(p.to) + ", " + Math.round(p.net) + " bd ft, " + money(p.value)
      };
    });
  }
  function stripPieces(r) {
    return shownPieces(r).map(function (p) { if (p.kind !== "waste") p.label = p.short + "  " + p.sub; return p; });
  }
  function playPieces(r) {
    return r.pieces.map(function (p) {
      var ok = p.status !== "waste";
      return { from: p.from, to: p.to, kind: ok ? "plain" : "waste", label: ok ? p.nominal + " ft log" : ft(p.length) + ", not a log length", short: ok ? p.nominal + " ft" : ft(p.length) };
    });
  }

  // ---------- rail ----------
  function renderRail(key) {
    var h = '<p class="rail-h">Exercises</p><ol>' +
      '<li><a class="plain" href="#home"' + (key === "home" ? ' aria-current="page"' : "") + ">Overview</a></li>";
    S.forEach(function (s, i) {
      var r = store.results[s.id];
      h += '<li><a href="#s/' + s.id + '"' + (key === s.id ? ' aria-current="page"' : "") + '><span class="n">' + (i + 1) + '</span><span>' + SHORT[s.id] + '</span><span class="r' + (r ? " " + tier(r.value / s.best.value) + '" title="Done. Share of the best value you captured' : "") + '">' + (r ? '<span class="ck" aria-hidden="true">✓</span>' + pct(r.value / s.best.value) : "") + "</span></a></li>";
    });
    h += '<li><a class="plain" href="#summary"' + (key === "summary" ? ' aria-current="page"' : "") + ">Summary</a></li></ol>" +
      '<p class="rail-foot">Stems are drawn examples. Prices are samples until the mill’s sheet is loaded.</p>';
    rail.innerHTML = h;
  }

  // ---------- 3D bench ----------
  function bench(extraHtml, short, canvasHtml) {
    return '<div class="vp-bar"><div class="vp-tools">' +
      '<div class="seg" id="views" role="group" aria-label="View"><button type="button" data-v="fit" aria-pressed="true">Whole stem</button><button type="button" data-v="side" aria-pressed="false">Side</button><button type="button" data-v="top" aria-pressed="false">Top</button><button type="button" data-v="butt" aria-pressed="false">Butt end</button></div>' +
      '<button type="button" class="tool" data-v="roll" title="Turn the log a quarter turn to see the next face"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/></svg>Roll log</button>' +
      '<div class="seg" role="group" aria-label="Zoom"><button type="button" class="sq" data-v="out" aria-label="Zoom out">−</button><button type="button" class="sq" data-v="in" aria-label="Zoom in">+</button></div></div>' +
      (extraHtml || "") + "</div>" + (canvasHtml || '<div class="vp-canvas' + (short ? " is-short" : "") + '" id="vp"></div>');
  }
  function wireBench() {
    $(".vp-tools").addEventListener("click", function (ev) {
      var b = ev.target.closest("button"); if (!b || !view) return;
      var v = b.getAttribute("data-v");
      if (v === "roll") view.roll(); else if (v === "in") view.zoomIn(); else if (v === "out") view.zoomOut(); else view.setView(v);
    });
    Array.prototype.forEach.call(document.querySelectorAll(".vp-canvas"), function (el) {
      el.addEventListener("viewchange", function (ev) {            // show which preset view is active
        Array.prototype.forEach.call($("#views").children, function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-v") === ev.detail ? "true" : "false"); });
      });
    });
  }
  var LEGEND = '<div class="legend"><span><i class="lg-knot"></i>Knot</span><span><i class="lg-rot"></i>Rot</span><span><i class="lg-cut"></i>Cut</span></div>';

  // ---------- overview ----------
  function home() {
    var nextIdx = 0;
    while (nextIdx < S.length && store.results[S[nextIdx].id]) nextIdx++;
    var started = Object.keys(store.results).length > 0, target = nextIdx < S.length ? "#s/" + S[nextIdx].id : "#summary";
    var rows = S.map(function (s, i) {
      var r = store.results[s.id];
      return "<tr><td>" + (i + 1) + '</td><td><a href="#s/' + s.id + '">' + esc(s.title) + "</a></td><td>" + PRACTISES[s.id] + "</td><td>" + esc(s.species) + ", " + ft(s.stem.length) + '</td><td class="num">' + (r ? pct(r.value / s.best.value) + " of best value" : '<span class="muted">Not done</span>') + "</td></tr>";
    }).join("");
    app.innerHTML =
      '<div class="intro"><h1>Hardwood value bucking</h1>' +
      '<p class="lede">Four exercises. In each one you inspect a stem, mark where you would buck it, and then compare your cuts with the most valuable pattern for the same stem and price sheet.</p></div>' +
      '<section class="bench">' + bench('<span class="vp-hint">Drag to look around</span>', true) + '<p class="caption">The stem from exercise 1: red oak, 34 ft, butt at the left. Face letters are marked on the butt end.</p></section>' +
      '<section class="stack"><h2>Exercises</h2><div class="tbl-wrap"><table><thead><tr><th>No.</th><th>Exercise</th><th>What it practises</th><th>Stem</th><th class="num">Your result</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
      '<div><a class="btn btn-primary" href="' + target + '">' + (nextIdx >= S.length ? "See summary" : (started ? "Continue with exercise " : "Start exercise ") + (nextIdx + 1)) + "</a></div></section>" +
      '<section class="stack"><h2>How an exercise works</h2><ol class="steps">' +
      "<li><b>Inspect the stem.</b> Turn it, roll it and zoom in. The scan map under the 3D view lists the knots and rot by face.</li>" +
      "<li><b>Mark your cuts.</b> Click the log where you would cut. Logs must be 8 to 16 ft plus half a foot of trim.</li>" +
      "<li><b>Check your cuts.</b> You see the grade and value of each log, the best pattern, and what the difference is worth.</li></ol></section>";
    view = Stem3D.create($("#vp"), { stem: S[0].stem, seed: S[0].id, interactive: false, headroom: 0.2, view: { yaw: -0.42, pitch: 0.2 }, label: "3D view of the stem from exercise 1" });
    wireBench();
  }

  // ---------- exercise ----------
  function gradeRules() {
    return '<table><thead><tr><th>Grade</th><th class="num">Small end</th><th class="num">Clear faces</th><th class="num">$ per MBF</th></tr></thead><tbody>' +
      P.grades.map(function (g) {
        return '<tr><td><i class="sw" style="background:' + g.color + '"></i>' + esc(g.name) + '</td><td class="num">' + g.minSED + ' in or more</td><td class="num">' + g.minClear + '</td><td class="num">' + g.price + "</td></tr>";
      }).join("") + "</tbody></table>" +
      '<p class="fine">#1 Prime also needs a log of 10 ft or longer. A log that meets no grade is pulp, and a log with rot is cull; both are worth $0 here. Volume is by the Doyle rule, less a deduction for sweep over 2 in (logs up to 10 ft) or 3 in (longer logs).</p>';
  }

  function exercise(s, idx) {
    var st = s.stem, cuts = sorted(store.cuts[s.id] || []);
    app.innerHTML =
      '<header class="ex-head"><div><p class="crumb">Exercise ' + (idx + 1) + " of " + S.length + "</p><h1>" + esc(s.title) + '</h1><p class="lede">' + esc(s.brief) + "</p></div>" +
      '<dl class="spec"><div><dt>Species</dt><dd>' + esc(s.species) + "</dd></div><div><dt>Length</dt><dd>" + st.length + " ft</dd></div><div><dt>Butt diameter</dt><dd>" + st.dButt + " in</dd></div><div><dt>Top diameter</dt><dd>" + st.dTop + " in</dd></div></dl></header>" +
      '<section class="bench">' + bench('<span class="vp-hint">Click the log to mark a cut. Drag to look around.</span>') +
      '<div class="map"><div class="map-head"><h3>Scan map</h3>' + LEGEND + '</div><div class="strip-wrap" id="strip"></div></div></section>' +
      '<div class="cols"><section>' +
      '<div class="sec-head"><h2>Your logs</h2><div class="row"><button class="btn btn-sm" id="add" type="button">Add a cut</button><button class="btn btn-sm" id="std" type="button" title="16, 12, 10 or 8 ft logs from the butt, the way many crews buck by default">Use standard lengths</button><button class="btn btn-sm" id="clear" type="button">Clear cuts</button></div></div>' +
      '<div class="tbl-wrap" id="logs"></div>' +
      '<div class="commit"><p id="tally" class="muted"></p><button class="btn btn-primary" id="check" type="button">Check cuts</button></div></section>' +
      '<aside class="side"><section><h2>Field notes</h2><ul class="notes">' + s.notes.map(function (n) { return "<li>" + esc(n) + "</li>"; }).join("") + "</ul>" +
      '<p class="faces-key"><span><b>A</b> top, as it lies</span><span><b>B</b> side facing you</span><span><b>C</b> bottom</span><span><b>D</b> back side</span></p></section>' +
      "<section><h2>Grade rules</h2>" + gradeRules() + "</section></aside></div>";

    view = Stem3D.create($("#vp"), {
      stem: st, seed: s.id, interactive: true, cuts: cuts, label: "3D view of the stem. Click the log to mark a cut.",
      onChange: function (c, final) { cuts = c; refresh(false); if (final) persist(); }
    });
    wireBench();

    function persist() { store.cuts[s.id] = sorted(cuts); save(); }
    function setCuts(c) { cuts = c; if (view) view.setCuts(cuts); refresh(true); persist(); }
    function refresh() {
      var order = sorted(cuts), r = E.evaluate(st, P, order), ok = r.pieces.filter(function (p) { return p.status !== "waste"; });
      Strip.render($("#strip"), st, {
        cuts: order, rows: [{ name: "Logs", pieces: playPieces(r) }],
        onAdd: function (f) { if (cuts.indexOf(f) < 0) setCuts(cuts.concat([f])); }
      });
      $("#logs").innerHTML = '<table><thead><tr><th>Log</th><th>From</th><th>Cut at</th><th class="num">Length</th><th>Sells as</th><th class="num">Small end</th><th class="num">Clear faces</th><th class="num">Sweep</th></tr></thead><tbody>' +
        r.pieces.map(function (p, i) {
          var last = i === r.pieces.length - 1, waste = p.status === "waste";
          var clear = 4 - new Set(p.defects.filter(function (d) { return d.face; }).map(function (d) { return d.face; })).size;
          var cutCell = last ? '<span class="muted">Top end, ' + ft(p.to) + "</span>" :
            '<span class="stepper"><button type="button" data-step="-1" data-c="' + p.to + '" aria-label="Move cut at ' + ft(p.to) + ' half a foot toward the butt">−</button><output>' + ft(p.to) + '</output><button type="button" data-step="1" data-c="' + p.to + '" aria-label="Move cut at ' + ft(p.to) + ' half a foot toward the top">+</button></span> <button type="button" class="linkish" data-del="' + p.to + '" aria-label="Remove cut at ' + ft(p.to) + '">Remove</button>';
          return "<tr><td>" + (i + 1) + "</td><td>" + ft(p.from) + "</td><td>" + cutCell + '</td><td class="num">' + ft(p.length) + "</td><td>" +
            (waste ? '<span class="bad-len">✕ Not a log length</span>' : '<span class="ok-len">' + p.nominal + " ft log</span>") +
            '</td><td class="num">' + p.sed + ' in</td><td class="num">' + clear + ' of 4</td><td class="num">' + p.sweep.toFixed(1) + " in</td></tr>";
        }).join("") + "</tbody></table>";
      var used = ok.reduce(function (a, p) { return a + p.length; }, 0);
      $("#tally").textContent = !order.length ? "No cuts yet. The whole stem is one piece." :
        ok.length ? ok.length + (ok.length > 1 ? " logs" : " log") + " to sell, using " + ft(used) + " of " + ft(st.length) + ". Grades and values show after you check." :
        "No piece is a log length yet. Logs are 8 to 16 ft plus 0.5 ft trim.";
      $("#check").disabled = !ok.length;
    }
    refresh();

    $("#logs").addEventListener("click", function (ev) {
      var b = ev.target.closest("button"); if (!b) return;
      if (b.hasAttribute("data-del")) { var d = +b.getAttribute("data-del"); setCuts(cuts.filter(function (c) { return c !== d; })); return; }
      if (b.hasAttribute("data-step")) {
        var c = +b.getAttribute("data-c"), n = c + (+b.getAttribute("data-step")) * E.STEP;
        if (n < E.STEP || n > st.length - E.STEP || cuts.indexOf(n) >= 0) return;
        setCuts(cuts.map(function (k) { return k === c ? n : k; }));
        var again = $('#logs [data-step="' + b.getAttribute("data-step") + '"][data-c="' + n + '"]'); if (again) again.focus();
      }
    });
    $("#add").onclick = function () {
      var pts = [0].concat(sorted(cuts), [st.length]), best = 0, at = 0;
      for (var i = 0; i < pts.length - 1; i++) if (pts[i + 1] - pts[i] > best) { best = pts[i + 1] - pts[i]; at = i; }
      var c = Math.round((pts[at] + Math.min(16.5, best / 2)) / E.STEP) * E.STEP;
      if (best >= 1 && cuts.indexOf(c) < 0) setCuts(cuts.concat([c]));
    };
    $("#std").onclick = function () { setCuts(E.standardLengths(st)); };
    $("#clear").onclick = function () { setCuts([]); };
    $("#check").onclick = function () {
      var r = E.evaluate(st, P, sorted(cuts));
      store.results[s.id] = { cuts: sorted(cuts), value: r.value, net: r.net };
      persist();
      location.hash = "#s/" + s.id + "/result";
    };
  }

  // ---------- result ----------
  function pieceTable(r) {
    return '<div class="tbl-wrap"><table><thead><tr><th>Grade</th><th>From</th><th>To</th><th class="num">Log length</th><th class="num">Small end</th><th class="num">Clear faces</th><th class="num">Sweep deduction</th><th class="num">Board feet</th><th class="num">$ per MBF</th><th class="num">Value</th></tr></thead><tbody>' +
      r.pieces.map(function (p) {
        var w = p.status === "waste", d = "<td class=\"num\">–</td>";
        return '<tr' + (w ? ' class="is-waste"' : "") + "><td>" + swatch(p) + "</td><td>" + ft(p.from) + "</td><td>" + ft(p.to) + "</td>" +
          (w ? '<td class="num">' + ft(p.length) + "</td>" + d + d + d + '<td class="num">0</td>' + d :
            '<td class="num">' + p.nominal + ' ft</td><td class="num">' + p.sed + ' in</td><td class="num">' + p.clear + ' of 4</td><td class="num">' + (p.sweepDeduction > 0 ? pct(p.sweepDeduction) : "none") + '</td><td class="num">' + Math.round(p.net) + '</td><td class="num">' + p.grade.price + "</td>") +
          '<td class="num">' + money(p.value) + "</td></tr>";
      }).join("") + '</tbody><tfoot><tr><td colspan="7">Total</td><td class="num">' + Math.round(r.net) + '</td><td></td><td class="num">' + money(r.value) + "</td></tr></tfoot></table></div>";
  }
  function verdict(you, best) {
    var cap = best.value ? you.value / best.value : 1;
    if (cap >= 0.995) return "You matched the most valuable pattern for this stem.";
    if (you.net > best.net + 1) return "You sold " + Math.round(you.net - best.net) + " more board feet than the best pattern and earned " + money(best.value - you.value) + " less. The extra wood went into lower grades.";
    if (cap >= 0.9) return "Close. Moving a cut slightly would have gained the last " + money(best.value - you.value) + ".";
    return "The best pattern earns " + money(best.value - you.value) + " more from the same stem.";
  }
  function bars(title, a, b, fmt) {
    var max = Math.max(a, b) || 1;
    return '<div><h3>' + title + '</h3>' +
      '<div class="cmp-row"><span>Yours</span><div class="cmp-track"><i class="yours" style="width:' + (a / max * 100).toFixed(1) + '%"></i></div><b>' + fmt(a) + "</b></div>" +
      '<div class="cmp-row"><span>Best</span><div class="cmp-track"><i class="best" style="width:' + (b / max * 100).toFixed(1) + '%"></i></div><b>' + fmt(b) + "</b></div></div>";
  }

  function result(s, idx) {
    var saved = store.results[s.id];
    if (!saved) { location.replace("#s/" + s.id); return false; }
    var you = E.evaluate(s.stem, P, saved.cuts), best = s.best, cap = best.value ? you.value / best.value : 1;
    var last = idx === S.length - 1, next = last ? "#summary" : "#s/" + S[idx + 1].id;
    app.innerHTML =
      '<header><p class="crumb">Exercise ' + (idx + 1) + " of " + S.length + ", result</p><h1>" + esc(s.title) + '</h1><p class="lede">' + esc(verdict(you, best)) + "</p></header>" +
      '<dl class="figs"><div><dt>Your cuts</dt><dd>' + money(you.value) + "</dd><p>" + Math.round(you.net) + " board feet</p></div>" +
      "<div><dt>Best pattern</dt><dd>" + money(best.value) + "</dd><p>" + Math.round(best.net) + " board feet</p></div>" +
      "<div><dt>Left on the landing</dt><dd class=\"" + (cap >= 0.995 ? "is-none" : "is-gap") + "\">" + money(Math.max(0, best.value - you.value)) + "</dd><p>You captured " + pct(cap) + " of the best value</p></div>" +
      '<div class="cmp">' + bars("Value", you.value, best.value, money) + bars("Volume", you.net, best.net, function (v) { return Math.round(v) + " bd ft"; }) + "</div></dl>" +
      '<section class="bench">' + bench('<span class="vp-hint">Drag either log. Both views move together.</span>', false,
        '<div class="vp-pane"><p class="vp-tag"><b>Your cuts</b> ' + money(you.value) + '</p><div class="vp-canvas is-pair" id="vp"></div></div>' +
        '<div class="vp-pane"><p class="vp-tag"><b>Best pattern</b> ' + money(best.value) + '</p><div class="vp-canvas is-pair" id="vp2"></div></div>') +
      '<div class="map"><div class="map-head"><h3>Both patterns on the scan map</h3>' + LEGEND + '</div><div class="strip-wrap" id="strip"></div></div></section>' +
      '<section class="stack"><h2>Your cuts, log by log</h2>' + pieceTable(you) + "</section>" +
      '<section class="stack"><h2>Best pattern, log by log</h2>' + pieceTable(best) + "</section>" +
      '<section class="takeaway"><h2>Takeaway</h2><p>' + esc(s.lesson) + "</p></section>" +
      '<div class="nav-row"><a class="btn" href="#s/' + s.id + '">Try this stem again</a><a class="btn btn-primary" href="' + next + '">' + (last ? "See summary" : "Next exercise") + "</a></div>";

    Strip.render($("#strip"), s.stem, { rows: [{ name: "Yours", pieces: stripPieces(you) }, { name: "Best", pieces: stripPieces(best) }], label: "Your cuts and the best pattern on the scan map" });
    // Two viewers, one above the other, sharing one camera so the cuts line up.
    view = Stem3D.create($("#vp"), { stem: s.stem, seed: s.id, interactive: false, label: "3D view of the stem bucked with your cuts", onCamera: function (c) { if (view2) view2.setCamera(c); } });
    view2 = Stem3D.create($("#vp2"), { stem: s.stem, seed: s.id, interactive: false, label: "3D view of the stem bucked with the best pattern", onCamera: function (c) { if (view) view.setCamera(c); } });
    if (view) view.setPieces(shownPieces(you));
    if (view2) view2.setPieces(shownPieces(best));
    wireBench();
  }

  // ---------- summary ----------
  function summary() {
    var tot = 0, totBest = 0, done = 0;
    var rows = S.map(function (s, i) {
      var r = store.results[s.id];
      if (r) { tot += r.value; totBest += s.best.value; done++; }
      return "<tr><td>" + (i + 1) + '</td><td><a href="#s/' + s.id + (r ? "/result" : "") + '">' + esc(s.title) + "</a></td><td>" + PRACTISES[s.id] + "</td>" +
        (r ? '<td class="num">' + money(r.value) + '</td><td class="num">' + money(s.best.value) + '</td><td class="num">' + pct(r.value / s.best.value) + "</td>" :
          '<td class="num muted">Not done</td><td class="num">' + money(s.best.value) + '</td><td class="num">–</td>') + "</tr>";
    }).join("");
    var cap = totBest ? tot / totBest : 0;
    app.innerHTML =
      '<header><h1>Summary</h1><p class="lede">' + (done === 0 ? "You have not checked any exercise yet." :
        "Across the " + (done === S.length ? "four" : done) + " stem" + (done > 1 ? "s" : "") + " you bucked, your cuts earned " + money(tot) + " of a possible " + money(totBest) + ", or " + pct(cap) + ".") + "</p>" +
      (done ? '<div class="total-bar" role="img" aria-label="' + pct(cap) + ' of the best value captured"><i style="width:' + (cap * 100).toFixed(1) + '%"></i></div>' : "") + "</header>" +
      '<div class="tbl-wrap"><table><thead><tr><th>No.</th><th>Exercise</th><th>What it practises</th><th class="num">Your value</th><th class="num">Best value</th><th class="num">Captured</th></tr></thead><tbody>' + rows + "</tbody>" +
      (done ? '<tfoot><tr><td colspan="3">Total for exercises done</td><td class="num">' + money(tot) + '</td><td class="num">' + money(totBest) + '</td><td class="num">' + pct(cap) + "</td></tr></tfoot>" : "") + "</table></div>" +
      '<section class="stack"><h2>What the four stems teach</h2><ul class="plain-list">' + S.map(function (s) { return "<li><b>" + SHORT[s.id] + ".</b> " + esc(s.lesson) + "</li>"; }).join("") + "</ul></section>" +
      '<div class="nav-row"><a class="btn" href="#home">Back to overview</a><button class="btn" id="reset" type="button">Clear my results</button></div>';
    $("#reset").onclick = function () { store = { cuts: {}, results: {} }; save(); render(); };
  }

  // ---------- price sheet dialog ----------
  var dlg = document.getElementById("prices");
  document.getElementById("open-prices").onclick = function () {
    $("#prices-body").innerHTML = gradeRules() + '<p class="fine"><b>These are sample prices.</b> Only #1 Saw and #3 Saw follow the shared price sheet; the rest are placeholders until the mill’s current sheet is loaded.</p>';
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
  };
  document.getElementById("close-prices").onclick = function () { dlg.close(); };
  dlg.addEventListener("click", function (ev) { if (ev.target === dlg) dlg.close(); });

  // ---------- router ----------
  function render() {
    dropView();
    var h = (location.hash || "#home").slice(1).split("/"), key = "home";
    if (h[0] === "s" && byId(h[1]) >= 0) {
      var i = byId(h[1]); key = S[i].id;
      if (h[2] === "result") { if (result(S[i], i) === false) return; } else exercise(S[i], i);
    } else if (h[0] === "summary") { key = "summary"; summary(); }
    else home();
    renderRail(key);
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", render);
  render();
})();
