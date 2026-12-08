/*
 * Kramers mean first-passage time demo.
 * Depends on ../../shared/kramers.js (window.Kramers: the integrals and the Brownian walkers)
 *        and ../../shared/kramers-ui.js (window.KramersUI: plotting helpers).
 *
 * tau(x0) = (1/D) int_{x0}^{xabs} dy exp(beta U(y)) int_{-2}^{y} dz exp(-beta U(z))
 *   inner integral Z(y)      Boltzmann weight behind y            (a length)
 *   outer weight r(y)        exp(beta U(y)) / D                   (resistance per length, time/length)
 *   product r(y) Z(y)        delay added by the slice at y        (time/length); its area is tau
 * Units: lengths are those of the x axis, energies enter only as beta*U.
 */
(function () {
  'use strict';

  var K = window.Kramers, UI = window.KramersUI, th = UI.theme;
  var N = K.N, xs = K.xs, XL = K.XL, idx = K.idx, fmt = UI.fmt;
  var NWALK = 60, SIM_MS = 10;                 // walkers, wall-clock milliseconds of walking per frame

  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rd(v) { return Math.round(v * 100) / 100; }
  var num = UI.params();

  /* ------------------------------------------------------------ state */
  var IDS = ['Eb', 'a', 'beta', 'D', 'x0', 'xabs', 'y'];
  var DEFAULTS = { Eb: 3, a: 0, beta: 1, D: 1, x0: -1, xabs: 1, y: 0 };
  var DECIMALS = { Eb: 1, a: 2, beta: 1, D: 1, x0: 2, xabs: 2, y: 2 };
  var P = {}, M = null, sim = null;
  var paused = false, dirty = true, frameNo = 0, mode = 'inner';
  var plots = {};                               // last Plot drawn on each canvas, for dragging
  var XT = [-2, -1, 0, 1, 2].map(function (v) { return { v: v, l: String(v) }; });

  /* ------------------------------------------------------------ controls */
  function setupControls() {
    IDS.forEach(function (id) {
      var el = $(id);
      P[id] = num(id, +el.min, +el.max, DEFAULTS[id]);
      el.addEventListener('input', function () { P[id] = +el.value; onChange(id); });
    });
  }
  function syncControls(changed) {
    // keep x0 < xabs, and y between them
    if (P.xabs < P.x0 + 0.05) { if (changed === 'x0') P.x0 = rd(P.xabs - 0.05); else P.xabs = rd(P.x0 + 0.05); }
    $('y').min = P.x0; $('y').max = P.xabs;
    P.y = rd(clamp(P.y, P.x0, P.xabs));
    IDS.forEach(function (id) {
      $(id).value = P[id];
      $(id + '-out').textContent = P[id].toFixed(DECIMALS[id]);
    });
  }
  function model() { return { Eb: P.Eb, a: P.a, beta: P.beta, D: P.D, x0: P.x0, xabs: P.xabs }; }
  function onChange(changed) {
    syncControls(changed);
    M = K.compute(model());
    if (changed !== 'y') restartWalkers();
    dirty = true;
  }
  function restartWalkers() { sim = K.makeSim(model(), NWALK); }
  function setY(x) { P.y = rd(clamp(x, P.x0, P.xabs)); syncControls('y'); dirty = true; }

  /* ------------------------------------------------------------ plots of the three parts */
  function logs(arr, i0, i1) { var o = new Float64Array(i1 - i0 + 1), i; for (i = i0; i <= i1; i++) o[i - i0] = Math.log10(arr[i]); return o; }

  // `last` = this canvas carries the x-axis title
  function marksFor(L) { UI.marks(L, { xabs: P.xabs, x0: P.x0, y: P.y }); }
  function bottom(last, compact) { return last ? 42 : (compact ? 24 : 42); }

  function drawInner(cv, compact, last) {
    var iy = idx(P.y), Zend = M.Z[M.i1], i;
    var L = UI.plot(cv, [-2, 2], [0, 1.12], { b: bottom(last, compact) }); plots[cv.id] = L; if (!L) return;
    UI.grid(L, { xticks: XT, yticks: [{ v: 0, l: '0' }, { v: 0.5, l: '0.5' }, { v: 1, l: '1' }], xlabel: last ? 'position x' : '', ylabel: 'Boltzmann weight' });
    marksFor(L);
    UI.fillUnder(L, xs.subarray(0, iy + 1), M.w.subarray(0, iy + 1), th.accent, 0.35);
    UI.line(L, xs, M.w, th.accent, 2.4);
    var cum = new Float64Array(M.i1 + 1); for (i = 0; i <= M.i1; i++) cum[i] = 1.05 * M.Z[i] / Zend;
    UI.line(L, xs.subarray(0, M.i1 + 1), cum, th.accent, 1.5, [5, 4]);
    UI.legend(L, [{ c: th.accent, w: 2.4, t: 'weight  exp(−βU(z))' }, { c: th.accent, w: 1.5, d: [5, 4], t: 'Z(y) / Z(wall)' }], 150, 0);
  }

  function drawOuter(cv, compact, last) {
    var lo = Infinity, hi = -Infinity, i, v;
    for (i = idx(-1.7); i <= idx(1.7); i++) { v = Math.log10(M.r[i]); if (v < lo) lo = v; if (v > hi) hi = v; }
    lo = Math.min(lo, Math.log10(1 / P.D)) - 0.15; hi += 0.2;
    var L = UI.plot(cv, [-2, 2], [lo, hi], { b: bottom(last, compact) }); plots[cv.id] = L; if (!L) return;
    UI.grid(L, { xticks: XT, yticks: UI.decadeTicks(lo, hi, compact ? 4 : 6), xlabel: last ? 'position x' : '', ylabel: 'resistance per length' });
    marksFor(L);
    UI.line(L, xs, logs(M.r, 0, N - 1), th.ideal, 1.5, [], 0.45);
    UI.line(L, xs.subarray(M.i0, M.i1 + 1), logs(M.r, M.i0, M.i1), th.ideal, 3.4);
    UI.dot(L, xs[idx(P.y)], Math.log10(M.r[idx(P.y)]), th.ideal, 4.5);
    UI.legend(L, [{ c: th.ideal, w: 3.4, t: 'exp(βU(y)) / D, start to wall' }], 150, 0);
  }

  function drawProd(cv, compact, last) {
    var hi = 0, i, iy = idx(P.y);
    for (i = M.i0; i <= M.i1; i++) if (M.f[i] > hi) hi = M.f[i];
    var yhi = hi * 1.2 || 1;
    var L = UI.plot(cv, [-2, 2], [0, yhi], { b: bottom(last, compact) }); plots[cv.id] = L; if (!L) return;
    UI.grid(L, { xticks: XT, yticks: UI.tickList(UI.niceTicks(0, yhi, compact ? 3 : 4)), xlabel: last ? 'position x' : '', ylabel: 'delay per length' });
    marksFor(L);
    var X = xs.subarray(M.i0, M.i1 + 1), Y = M.f.subarray(M.i0, M.i1 + 1);
    UI.fillUnder(L, X, Y, th.prod, 0.14);
    UI.fillUnder(L, xs.subarray(M.i0, iy + 1), M.f.subarray(M.i0, iy + 1), th.prod, 0.42);
    UI.line(L, X, Y, th.prod, 2.6);
    var left = new Float64Array(M.i1 - M.i0 + 1); for (i = M.i0; i <= M.i1; i++) left[i - M.i0] = (M.tau - M.cum[i]) / M.tau * yhi * 0.95;
    UI.line(L, X, left, th.ink, 1.5, [5, 4]);
    UI.legend(L, [{ c: th.prod, w: 2.6, t: 'r(y) Z(y), area = τ' }, { c: th.ink, w: 1.5, d: [5, 4], t: 'time left τ(y), scaled' }], L.X(0.5) - L.m.l - 8, 0);
  }

  /* ------------------------------------------------------------ the landscape and the walkers */
  function drawLand() {
    var cv = $('land'), lo = Infinity, hi = -Infinity, i;
    for (i = idx(-1.7); i <= idx(1.7); i++) { if (M.U[i] < lo) lo = M.U[i]; if (M.U[i] > hi) hi = M.U[i]; }
    var pad = 0.12 * (hi - lo) || 1;
    var L = UI.plot(cv, [-2, 2], [lo - pad, hi + pad]); plots.land = L; if (!L) return;
    UI.grid(L, { xticks: XT, yticks: UI.tickList(UI.niceTicks(lo - pad, hi + pad, 4)), xlabel: 'position x', ylabel: 'energy U(x)' });
    marksFor(L);
    UI.line(L, xs, M.U, th.ink, 2.4);
    var ctx = L.ctx, j, x;
    ctx.save(); ctx.beginPath(); ctx.rect(L.m.l, L.m.t, L.pw, L.ph); ctx.clip();
    ctx.fillStyle = th.accent; ctx.globalAlpha = 0.8;
    for (j = 0; j < sim.N; j++) {
      x = sim.x[j];
      ctx.beginPath(); ctx.arc(L.X(x), L.Y(K.potential(x, P)) - 5, 4.5, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------ tau against barrier height */
  function drawScan() {
    var Es = [], ex = [], kr = [], e, R, lo = Infinity, hi = -Infinity, L10 = Math.log10, i;
    for (e = 0.3; e <= 8.001; e += 0.2) {
      R = K.compute({ Eb: e, a: P.a, beta: P.beta, D: P.D, x0: P.x0, xabs: P.xabs });
      Es.push(e); ex.push(L10(R.tau)); kr.push(R.kr === null ? NaN : L10(R.kr));
    }
    for (i = 0; i < ex.length; i++) { lo = Math.min(lo, ex[i]); hi = Math.max(hi, ex[i]); }
    lo = Math.min(lo, L10(M.tau)); hi = Math.max(hi, L10(M.tau));
    var L = UI.plot($('scan'), [0.3, 8], [Math.floor(lo) - 0.1, Math.ceil(hi) + 0.1]); plots.scan = L; if (!L) return;
    UI.grid(L, { xticks: [1, 2, 3, 4, 5, 6, 7, 8].map(function (v) { return { v: v, l: String(v) }; }), yticks: UI.decadeTicks(L.yr[0], L.yr[1], 6), xlabel: 'barrier height E_b', ylabel: 'mean first-passage time τ' });
    UI.line(L, Es, kr, th.muted, 1.8, [6, 4]);
    UI.line(L, Es, ex, th.prod, 2.6);
    if (P.Eb >= 0.3) UI.dot(L, P.Eb, L10(M.tau), th.prod, 5.5);
    UI.legend(L, [{ c: th.prod, w: 2.6, t: 'exact (integrals)' }, { c: th.muted, w: 1.8, d: [6, 4], t: 'Kramers estimate' }], 0, 0);
  }

  /* ------------------------------------------------------------ histogram of the walkers' first-passage times */
  function drawHist() {
    var tmax = 4 * M.tau, nb = 40, bw = tmax / nb, cnt = new Float64Array(nb), i, b, k = sim.fp.length;
    for (i = 0; i < k; i++) { b = Math.floor(sim.fp[i] / bw); if (b < nb) cnt[b]++; }
    var dens = new Float64Array(nb), mx = 1 / M.tau;
    for (i = 0; i < nb; i++) { dens[i] = k ? cnt[i] / k / bw : 0; if (dens[i] > mx) mx = dens[i]; }
    var L = UI.plot($('hist'), [0, tmax], [0, mx * 1.15]); plots.hist = L; if (!L) return;
    UI.grid(L, { xticks: [0, 1, 2, 3, 4].map(function (v) { return { v: v * M.tau, l: v ? v + 'τ' : '0' }; }), yticks: [], xlabel: 'first-passage time', ylabel: 'probability density' });
    var ctx = L.ctx; ctx.save(); ctx.fillStyle = th.accent; ctx.globalAlpha = 0.5;
    for (i = 0; i < nb; i++) ctx.fillRect(L.X(i * bw) + 1, L.Y(dens[i]), L.X((i + 1) * bw) - L.X(i * bw) - 2, L.Y(0) - L.Y(dens[i]));
    ctx.restore();
    var X = [], Y = []; for (i = 0; i <= 200; i++) { X.push(tmax * i / 200); Y.push(Math.exp(-X[i] / M.tau) / M.tau); }
    UI.line(L, X, Y, th.prod, 2.6);
    if (sim.n > 0) { var m = sim.sum / sim.n; UI.line(L, [m, m], [0, mx * 1.15], th.ink, 1.8, [5, 4]); }
    UI.legend(L, [{ c: th.accent, w: 8, t: 'walkers' }, { c: th.prod, w: 2.6, t: 'exponential, mean from the formula' }, { c: th.ink, w: 1.8, d: [5, 4], t: 'walkers\' mean' }], 150, 0);
    if (!sim.n) { ctx.save(); ctx.fillStyle = th.muted; ctx.font = '13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('waiting for the first escape…', L.m.l + L.pw / 2, L.m.t + L.ph / 2 + 30); ctx.restore(); }
  }

  /* ------------------------------------------------------------ readouts */
  var CAPTIONS = {
    inner: 'The curve is the Boltzmann weight <var>e</var><sup>−β<var>U</var>(<var>z</var>)</sup>, large where a walker is likely to be found. The shaded area is <var>Z</var>(<var>y</var>), the weight behind <var>y</var>; the dashed line shows how it builds up as <var>y</var> moves right. It climbs through each well and stays flat across a barrier, where the weight is negligible. <var>Z</var> is a length.',
    outer: '<var>e</var><sup>β<var>U</var>(<var>y</var>)</sup>/<var>D</var> on a log axis. Multiplied by d<var>y</var> it is a resistance to probability flow (time per length): about 1/<var>D</var> at the bottom of a well, and <var>e</var><sup>β Δ<var>U</var></sup> times larger over the barrier. Only the bold stretch, from the start to the wall, enters the integral.',
    prod: 'The delay added by each slice, <var>r</var>(<var>y</var>) <var>Z</var>(<var>y</var>), in time per length; its area is <var>τ</var>. The dashed curve is the mean time still to wait, <var>τ</var>(<var>y</var>), for a walker starting at <var>y</var>. It falls from <var>τ</var> to 0, and almost all of the fall happens at the barrier top.',
    all: 'The weight behind <var>y</var> (blue) times the resistance of the slice at <var>y</var> (orange) gives the delay each slice adds (purple). The product is large only where both are: the resistance peaks at the barrier top, and the weight behind it is already that of the whole well.'
  };
  var lastReadout = '', lastCaption = '';
  function sub(s) { return '<var>' + s + '</var>'; }
  function readoutFor(m) {
    var iy = idx(P.y), done = M.cum[iy];
    var a = sub('Z') + '(' + sub('y') + ') = <b>' + fmt(M.Z[iy]) + '</b> (' + (100 * M.Z[iy] / M.Z[M.i1]).toFixed(0) + '% of the weight up to the wall)';
    var b = sub('e') + '<sup>β' + sub('U') + '(' + sub('y') + ')</sup>/' + sub('D') + ' at ' + sub('y') + ' = <b>' + fmt(M.r[iy]) + '</b>' + (M.ib > 0 ? ' · at the barrier top <b>' + fmt(M.r[M.ib]) + '</b>' : '');
    var c = 'area from start to ' + sub('y') + ' = <b>' + fmt(done) + '</b> (' + (100 * done / M.tau).toFixed(1) + '% of ' + sub('τ') + ') · time still to wait ' + sub('τ') + '(' + sub('y') + ') = <b>' + fmt(M.tau - done) + '</b>';
    return m === 'inner' ? a : m === 'outer' ? b : m === 'prod' ? c : a + '<br>' + b + '<br>' + c;
  }
  function updateReadout() {
    var html = readoutFor(mode);
    if (html !== lastReadout) { $('readout').innerHTML = html; lastReadout = html; }
    if (CAPTIONS[mode] !== lastCaption) { $('caption').innerHTML = CAPTIONS[mode]; lastCaption = CAPTIONS[mode]; }
    var n = sim.n, mean = n ? sim.sum / n : 0, se = n > 1 ? Math.sqrt(Math.max(sim.sum2 / n - mean * mean, 0) / n) : 0;
    var h = 'escapes: <b>' + n + '</b> · mean time of the walkers <b>' + (n ? fmt(mean) : '–') + (n > 1 ? ' ± ' + fmt(se) : '') + '</b> · formula ' + sub('τ') + ' = <b>' + fmt(M.tau) + '</b>';
    if (h !== $('hist-readout').getAttribute('data-h')) { $('hist-readout').innerHTML = h; $('hist-readout').setAttribute('data-h', h); }
  }
  function updateStats() {
    var n = sim.n, mean = n ? sim.sum / n : 0;
    $('st-tau').textContent = fmt(M.tau);
    $('st-kr').textContent = M.kr !== null ? fmt(M.kr) : '–';
    var ratio = M.kr !== null ? M.tau / M.kr : null;
    $('st-ratio').textContent = ratio === null ? '–' : (ratio < 100 ? ratio.toFixed(2) : fmt(ratio));
    $('st-sim').textContent = n ? fmt(mean) + '  (n = ' + n + ')' : '–';
    $('st-dU').textContent = M.dUb !== null ? (P.beta * M.dUb).toFixed(2) : '–';
  }

  /* ------------------------------------------------------------ tabs */
  function showMode(m) {
    mode = m;
    Array.prototype.forEach.call(document.querySelectorAll('.tabs button'), function (b) { b.setAttribute('aria-selected', b.getAttribute('data-mode') === m ? 'true' : 'false'); });
    var all = m === 'all';
    $('stack').className = 'plot-stack' + (all ? ' all' : '');
    $('c-inner').hidden = !(all || m === 'inner');
    $('c-outer').hidden = !(all || m === 'outer');
    $('c-prod').hidden = !(all || m === 'prod');
    dirty = true;
  }
  function drawStatic() {
    var all = mode === 'all';
    if (!$('c-inner').hidden) drawInner($('c-inner'), all, mode === 'inner');
    if (!$('c-outer').hidden) drawOuter($('c-outer'), all, mode === 'outer');
    if (!$('c-prod').hidden) drawProd($('c-prod'), all, true);
    drawScan();
  }

  /* ------------------------------------------------------------ main loop */
  function frame() {
    window.requestAnimationFrame(frame);
    if (document.hidden) return;
    frameNo++;
    if (!paused) K.simRun(sim, model(), SIM_MS);
    if (dirty) { drawStatic(); dirty = false; }
    drawLand(); drawHist(); updateReadout();
    if (frameNo % 5 === 0) updateStats();
  }

  /* ------------------------------------------------------------ start */
  UI.readTheme();
  UI.watchTheme(function () { dirty = true; });
  setupControls(); syncControls('init'); M = K.compute(model()); restartWalkers();
  Array.prototype.forEach.call(document.querySelectorAll('.tabs button'), function (b) { b.addEventListener('click', function () { showMode(b.getAttribute('data-mode')); }); });
  ['land', 'c-inner', 'c-outer', 'c-prod'].forEach(function (id) { UI.dragX($(id), function () { return plots[id === 'land' ? 'land' : id]; }, setY); });
  $('pause').addEventListener('click', function () { paused = !paused; $('pause').textContent = paused ? 'Resume' : 'Pause'; });
  $('reset').addEventListener('click', restartWalkers);
  window.addEventListener('resize', function () { dirty = true; });
  if (window.ResizeObserver) new ResizeObserver(function () { dirty = true; }).observe($('stack'));
  showMode('inner');
  window.requestAnimationFrame(frame);
})();
