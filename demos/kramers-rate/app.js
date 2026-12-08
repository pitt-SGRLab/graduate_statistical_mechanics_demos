/*
 * "From equilibrium to a rate": the survival probability q(y,t) = p/P after an absorbing wall is switched on.
 * Depends on ../../shared/kramers.js (window.Kramers: the nested integral and the RC-ladder solution of q)
 *        and ../../shared/kramers-ui.js (window.KramersUI: plotting helpers).
 *
 *   p = P q          P(y) = exp(-beta U)/Ztot is the equilibrium density, q(y,0) = 1, q(xabs,t) = 0
 *   q(y,t) = S(y,t)  survival probability of a walker that starts at y (detailed balance)
 *   J = -D P dq/dy   net flux; k = J_wall / N is the instantaneous escape rate; tau(y) = int_0^inf S dt
 * Time is on a logarithmic grid of NS+1 snapshots (slider index k = 0..NS, t = 0 at k = 0).
 * Units: beta = D = 1, so energies are in kB T and time in length^2 / D.
 */
(function () {
  'use strict';

  var K = window.Kramers, UI = window.KramersUI, th = UI.theme;
  var N = K.N, xs = K.xs, XL = K.XL, NS = K.NS, idx = K.idx, lin = K.lin, fmt = UI.fmt;
  var INT_T = '<math><msubsup><mo largeop="true" movablelimits="false">∫</mo><mn>0</mn><mi>t</mi></msubsup><mi>S</mi><mrow><mo lspace="0" rspace="0" stretchy="false">(</mo><mi>y</mi><mo>,</mo><mi>t</mi><mo>′</mo><mo lspace="0" rspace="0" stretchy="false">)</mo></mrow><mspace width="0.17em"></mspace><mi mathvariant="normal">d</mi><mi>t</mi><mo>′</mo></math>', INT_INF = '<math><msubsup><mo largeop="true" movablelimits="false">∫</mo><mn>0</mn><mi mathvariant="normal">∞</mi></msubsup><mi>S</mi><mrow><mo lspace="0" rspace="0" stretchy="false">(</mo><mi>y</mi><mo>,</mo><mi>t</mi><mo lspace="0" rspace="0" stretchy="false">)</mo></mrow><mspace width="0.17em"></mspace><mi mathvariant="normal">d</mi><mi>t</mi></math>';        // MathML for the readouts of plot "Survival probability"

  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rd(v) { return Math.round(v * 100) / 100; }
  function v_(s) { return '<var>' + s + '</var>'; }
  var num = UI.params();

  /* ------------------------------------------------------------ state */
  var IDS = ['Eb', 'a', 'xabs', 'y', 'ell'];
  var DEFAULTS = { Eb: 4, a: 0, xabs: 1, y: -1, ell: 0.1 };
  var DECIMALS = { Eb: 1, a: 2, xabs: 2, y: 2, ell: 2 };
  var P = {}, M, R, SOL, tauAll, tauW, xref, iref, phi, rate, Xe, Sy, areaCum, areaTot, tauY;
  var kf = 0, playing = true, dirty = true, plots = {};
  var XT = [-2, -1, 0, 1, 2].map(function (v) { return { v: v, l: String(v) }; });

  function model() { return { Eb: P.Eb, a: P.a, beta: 1, D: 1, x0: XL, xabs: P.xabs }; }
  function ext(arr, l, r) { var o = new Float64Array(arr.length + 2); o[0] = l; o.set(arr, 1); o[arr.length + 1] = r; return o; }
  function curK() { return clamp(Math.round(kf), 0, NS); }

  /* ------------------------------------------------------------ solving */
  function solveAll() {
    var i, k, n;
    M = K.compute(model());
    R = K.buildR(model(), M);
    SOL = K.march(R, M.tau, P.Eb);
    tauAll = new Float64Array(N); for (i = 0; i <= M.i1; i++) tauAll[i] = M.tau - M.cum[i];
    xref = M.im > 0 ? xs[M.im] : XL;                      // bottom of the starting well (left edge if there is no barrier)
    tauW = lin(tauAll, xref);
    n = R.NC;
    iref = clamp(Math.round((xref - XL) / R.h - 0.5), 0, n - 1);
    phi = new Float64Array(n); for (i = 0; i < n; i++) phi[i] = lin(tauAll, R.xc[i]) / tauW;
    rate = new Float64Array(NS + 1); for (k = 1; k <= NS; k++) rate[k] = SOL.Jw[k] / SOL.Nv[k];
    Xe = ext(R.xc, XL, R.xa);
  }
  function deriveY() {
    var k;
    Sy = new Float64Array(NS + 1); areaCum = new Float64Array(NS + 1);
    for (k = 0; k <= NS; k++) Sy[k] = K.qAt(R, SOL.Q, k, P.y);
    for (k = 1; k <= NS; k++) areaCum[k] = areaCum[k - 1] + 0.5 * (Sy[k] + Sy[k - 1]) * (SOL.ts[k] - SOL.ts[k - 1]);
    areaTot = areaCum[NS] + Sy[NS] / SOL.lam; tauY = lin(tauAll, P.y);
  }
  function kAtTime(t) { var k = 0; while (k < NS && SOL.ts[k] < t) k++; return k; }

  /* ------------------------------------------------------------ controls */
  function setupControls() {
    IDS.forEach(function (id) {
      var el = $(id);
      P[id] = num(id, +el.min, +el.max, DEFAULTS[id]);
      el.addEventListener('input', function () { P[id] = +el.value; onChange(id); });
    });
  }
  function syncControls() {
    P.y = rd(clamp(P.y, XL + 0.02, P.xabs - 0.03));
    $('y').max = rd(P.xabs - 0.03);
    IDS.forEach(function (id) { $(id).value = P[id]; $(id + '-out').textContent = P[id].toFixed(DECIMALS[id]); });
  }
  function onChange(id) {
    syncControls();
    if (id !== 'y' && id !== 'ell') { solveAll(); }
    if (id !== 'ell') deriveY();
    dirty = true;
  }
  function setY(x) { P.y = rd(clamp(x, XL + 0.02, P.xabs - 0.03)); syncControls(); deriveY(); dirty = true; }

  /* ------------------------------------------------------------ density p and P */
  function drawDensity(k) {
    var n = R.NC, off = k * n, Pc = new Float64Array(n), pq = new Float64Array(n), Pmax = 0, i, j;
    for (i = 0; i < n; i++) { Pc[i] = R.cap[i] / (R.h * R.Ctot); pq[i] = Pc[i] * SOL.Q[off + i]; if (Pc[i] > Pmax) Pmax = Pc[i]; }
    var L = UI.plot($('c-p'), [-2, 2], [0, 1.25 * Pmax]); plots['c-p'] = L; if (!L) return;
    UI.grid(L, { xticks: XT, yticks: UI.tickList(UI.niceTicks(0, 1.25 * Pmax, 4)), xlabel: 'position x', ylabel: 'probability density' });
    UI.marks(L, { xabs: P.xabs, y: P.y });
    // the energy landscape, scaled to the plot
    var umin = Infinity, umax = -Infinity, Ux = [], Uy = [], x;
    for (i = idx(-1.7); i <= idx(Math.min(R.xa, 1.7)); i++) { if (M.U[i] < umin) umin = M.U[i]; if (M.U[i] > umax) umax = M.U[i]; }
    for (x = XL; x <= R.xa; x += 0.01) { Ux.push(x); Uy.push(1.1 * Pmax * (lin(M.U, x) - umin) / Math.max(umax - umin, 1e-9)); }
    UI.line(L, Ux, Uy, th.muted, 2.2, [], 0.35);
    var pe = ext(pq, pq[0], 0);
    UI.fillUnder(L, Xe, pe, th.accent, 0.4);
    UI.line(L, Xe, ext(Pc, Pc[0], Pc[n - 1]), th.muted, 1.8, [6, 4]);
    UI.line(L, Xe, pe, th.accent, 2.4);
    UI.legend(L, [{ c: th.muted, w: 1.8, d: [6, 4], t: 'equilibrium P(y)' }, { c: th.accent, w: 2.4, t: 'p(y,t) = P q' }, { c: th.muted, w: 2.2, t: 'U(x), scaled' }], 1e4, 0);
    $('ro-p').innerHTML = v_('N') + '(' + v_('t') + ') = <b>' + SOL.Nv[k].toFixed(4) + '</b> of the ensemble remains · ' + v_('p') + ' at ' + v_('y') + ' = <b>' + fmt(K.qAt(R, SOL.Q, k, P.y) * K.lin(M.w, P.y) / R.Ctot) + '</b>, ' + v_('P') + '(' + v_('y') + ') = <b>' + fmt(K.lin(M.w, P.y) / R.Ctot) + '</b>';
  }

  /* ------------------------------------------------------------ q */
  function drawQ(k) {
    var n = R.NC, off = k * n, norm = $('norm').checked, qr = Math.max(SOL.Q[off + iref], 1e-300), s = norm ? 1 / qr : 1, i, f, hi = 1.08;
    if (norm) { hi = 1.15; for (i = 0; i < n; i++) if (phi[i] > hi) hi = phi[i] * 1.05; }
    var L = UI.plot($('c-q'), [-2, 2], [0, hi]); plots['c-q'] = L; if (!L) return;
    UI.grid(L, { xticks: XT, yticks: UI.tickList(UI.niceTicks(0, hi, 4)), xlabel: 'position x', ylabel: norm ? 'q / q(well bottom)' : 'q = p / P' });
    UI.marks(L, { xabs: P.xabs, y: P.y });
    var lr = Math.log(SOL.tend / SOL.tmin) / (NS - 1), kk, o, so, a = new Float64Array(n), fades = [16, 8, 4, 2];
    for (f = 0; f < fades.length; f++) {                                  // earlier times, fainter
      kk = k + Math.round(-Math.log(fades[f]) / lr);
      if (kk >= 1 && kk < k) {
        o = kk * n; so = norm ? 1 / Math.max(SOL.Q[o + iref], 1e-300) : 1;
        for (i = 0; i < n; i++) a[i] = SOL.Q[o + i] * so;
        UI.line(L, Xe, ext(a, a[0], 0), th.q, 1.6, [], 0.18 + 0.12 * Math.log(16 / fades[f]) / Math.LN2);
      }
    }
    for (i = 0; i < n; i++) a[i] = SOL.Q[off + i] * s;
    UI.line(L, Xe, ext(a, a[0], 0), th.q, 2.8);
    var b = new Float64Array(n); for (i = 0; i < n; i++) b[i] = phi[i] * qr * s;
    UI.line(L, Xe, ext(b, b[0], 0), th.ink, 1.5, [5, 4]);
    UI.legend(L, [{ c: th.q, w: 2.8, t: 'q(y,t)' }, { c: th.ink, w: 1.5, d: [5, 4], t: 'settled shape' }], 0, L.ph - 38);
    var err = 0; for (i = 0; i < n; i++) err = Math.max(err, Math.abs(SOL.Q[off + i] / qr - phi[i]));
    $('ro-q').innerHTML = v_('q') + ' at the well bottom: <b>' + fmt(qr) + '</b> · ' + v_('q') + ' at ' + v_('y') + ': <b>' + fmt(K.qAt(R, SOL.Q, k, P.y)) + '</b> · largest deviation of the shape from the settled one: <b>' + (err < 0.0005 ? '< 0.001' : err.toFixed(3)) + '</b>';
  }

  /* ------------------------------------------------------------ net flux and its two factors */
  function faces(k) {
    var n = R.NC, o = k * n, xf = new Float64Array(n + 1), Jf = new Float64Array(n + 1), nb = new Float64Array(n + 1),
        Pf = new Float64Array(n), gq = new Float64Array(n), xm = new Float64Array(n), f, q0, q1, dx, acc = 0;
    for (f = 0; f <= n; f++) xf[f] = XL + f * R.h;
    for (f = 1; f <= n; f++) {
      q0 = SOL.Q[o + f - 1]; q1 = f < n ? SOL.Q[o + f] : 0; dx = f < n ? R.h : R.h / 2;
      Jf[f] = (q0 - q1) / (R.Rf[f] * R.Ctot);
      acc += R.cap[f - 1] * SOL.Q[o + f - 1] / R.Ctot; nb[f] = acc;
      xm[f - 1] = f < n ? XL + f * R.h : R.xa; gq[f - 1] = (q0 - q1) / dx; Pf[f - 1] = dx / (R.Rf[f] * R.Ctot);
    }
    return { xf: xf, Jf: Jf, nb: nb, xm: xm, gq: gq, Pf: Pf };
  }
  function drawFlux(k) {
    var F = faces(k), mx = 0, i, kk = k >= 1 ? rate[k] : 0, nbk = new Float64Array(F.nb.length);
    for (i = 0; i < F.Jf.length; i++) if (F.Jf[i] > mx) mx = F.Jf[i];
    for (i = 0; i < nbk.length; i++) nbk[i] = F.nb[i] * kk;
    var L = UI.plot($('c-j'), [-2, 2], [0, mx * 1.15 || 1]); plots['c-j'] = L; if (!L) return;
    UI.grid(L, { xticks: XT, yticks: UI.tickList(UI.niceTicks(0, mx * 1.15, 4)), xlabel: 'position x', ylabel: 'net flux J (per unit time)' });
    UI.marks(L, { xabs: P.xabs, y: P.y });
    UI.line(L, F.xf, F.Jf, th.ideal, 2.8);
    UI.line(L, F.xf, nbk, th.ink, 1.6, [5, 4]);
    UI.legend(L, [{ c: th.ideal, w: 2.8, t: 'net flux J' }, { c: th.ink, w: 1.6, d: [5, 4], t: 'k × population behind y' }], 0, 0);
    var iy = clamp(Math.round((P.y - XL) / R.h), 1, R.NC);
    $('ro-j').innerHTML = v_('J') + '(' + v_('y') + ') = <b>' + fmt(F.Jf[iy]) + '</b> · into the wall, ' + v_('J') + '<sub>wall</sub> = <b>' + fmt(SOL.Jw[k]) + '</b> · (axis maximum ' + fmt(mx * 1.15) + ')';
    // the two factors
    var lg = $('log3').checked;
    miniPlot('c-fa', F.xm, F.Pf, th.muted, 'P(y)', lg, false);
    miniPlot('c-fb', F.xm, F.gq, th.q, '−∂q/∂y', lg, false);
    var Jm = new Float64Array(F.Pf.length); for (i = 0; i < Jm.length; i++) Jm[i] = F.Pf[i] * F.gq[i];
    miniPlot('c-fc', F.xm, Jm, th.ideal, 'J = D · P · (−∂q/∂y)', lg, true);
    var j = clamp(Math.round((P.y - XL) / R.h) - 1, 0, R.NC - 1);
    $('ro-f').innerHTML = 'at ' + v_('y') + ': ' + v_('P') + ' = <b>' + fmt(F.Pf[j]) + '</b> · −∂<sub>' + v_('y') + '</sub>' + v_('q') + ' = <b>' + fmt(F.gq[j]) + '</b> · product ' + v_('J') + ' = <b>' + fmt(Jm[j]) + '</b>';
  }
  function miniPlot(id, xf, vals, color, label, logm, last) {
    var Y = vals, yr, ticks, i, mx = 0, hi = -Infinity;
    if (logm) {
      Y = new Float64Array(vals.length);
      for (i = 0; i < vals.length; i++) { Y[i] = vals[i] > 0 ? Math.log10(vals[i]) : -Infinity; if (isFinite(Y[i]) && Y[i] > hi) hi = Y[i]; }
      yr = [hi - 6, hi + 0.5]; ticks = UI.decadeTicks(yr[0], yr[1], 3);
    } else {
      for (i = 0; i < vals.length; i++) if (vals[i] > mx) mx = vals[i];
      yr = [0, (mx || 1) * 1.2]; ticks = UI.tickList(UI.niceTicks(yr[0], yr[1], 3));
    }
    var L = UI.plot($(id), [-2, 2], yr, { t: 16, b: last ? 42 : 22 }); plots[id] = L; if (!L) return;
    UI.grid(L, { xticks: XT, yticks: ticks, xlabel: last ? 'position x' : '' });
    UI.marks(L, { xabs: P.xabs, y: P.y });
    UI.line(L, xf, Y, color, 2.4);
    var ctx = L.ctx; ctx.save(); ctx.fillStyle = color; ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(label, L.m.l + 8, L.m.t + 4); ctx.restore();
  }

  /* ------------------------------------------------------------ one-way fluxes */
  function drawOneWay(k) {
    var ell = P.ell, ys = [], fw = [], rv = [], nt = [], hiL = -Infinity, j, y, Phi, a, b;
    var y0 = XL + ell / 2, y1 = R.xa - ell / 2;
    for (j = 0; j <= 240; j++) {
      y = y0 + (y1 - y0) * j / 240; Phi = 1 / (R.Ctot * K.integ(M.r, y - ell / 2, y + ell / 2));
      a = Phi * K.qAt(R, SOL.Q, k, y - ell / 2); b = Phi * K.qAt(R, SOL.Q, k, y + ell / 2);
      ys.push(y); fw.push(Math.log10(a)); rv.push(Math.log10(b)); nt.push(Math.log10(Math.max(a - b, 1e-300)));
      if (isFinite(fw[j]) && fw[j] > hiL) hiL = fw[j];
    }
    var lo = Math.log10(Math.max(SOL.Jw[k], 1e-300)) - 2.2, hi = hiL + 0.3;
    var L = UI.plot($('c-ow'), [-2, 2], [lo, hi]); plots['c-ow'] = L; if (!L) return;
    UI.grid(L, { xticks: XT, yticks: UI.decadeTicks(lo, hi, 7), xlabel: 'position x', ylabel: 'one-way flux (per unit time)' });
    UI.marks(L, { xabs: P.xabs, y: P.y });
    UI.line(L, ys, fw, th.accent, 2.2);
    UI.line(L, ys, rv, th.q, 2.2, [6, 4]);
    UI.line(L, ys, nt, th.ideal, 2.8);
    UI.legend(L, [{ c: th.accent, w: 2.2, t: 'rightward  Φ q(y−ℓ/2)' }, { c: th.q, w: 2.2, d: [6, 4], t: 'leftward  Φ q(y+ℓ/2)' }, { c: th.ideal, w: 2.8, t: 'net = difference' }], 1e4, 0);
    var yy = clamp(P.y, y0, y1); Phi = 1 / (R.Ctot * K.integ(M.r, yy - ell / 2, yy + ell / 2));
    a = Phi * K.qAt(R, SOL.Q, k, yy - ell / 2); b = Phi * K.qAt(R, SOL.Q, k, yy + ell / 2);
    $('ro-ow').innerHTML = 'at ' + v_('y') + ': rightward <b>' + fmt(a) + '</b> · leftward <b>' + fmt(b) + '</b> · net <b>' + fmt(a - b) + '</b> · leftward / rightward = <b>' + (a > 0 ? (b / a).toFixed(4) : '–') + '</b>';
  }

  /* ------------------------------------------------------------ rate, survival, check */
  function timeMark(L, x) {   // the heavy red line: the time you have chosen
    var ctx = L.ctx; ctx.save(); ctx.beginPath(); ctx.rect(L.m.l, L.m.t - 2, L.pw, L.ph + 4); ctx.clip();
    ctx.strokeStyle = UI.REF_LINE; ctx.lineWidth = UI.REF_LINE_W; ctx.beginPath(); ctx.moveTo(L.X(x), L.m.t); ctx.lineTo(L.X(x), L.m.t + L.ph); ctx.stroke(); ctx.restore();
  }
  function drawRate(k) {
    var lt = [], lr = [], j, hi, lo, lw = Math.log10(1 / tauW);
    for (j = 1; j <= NS; j++) { lt.push(Math.log10(SOL.ts[j])); lr.push(Math.log10(rate[j])); }
    hi = Math.max.apply(null, lr) + 0.1; lo = Math.min(lw - 0.8, Math.min.apply(null, lr) - 0.1);
    var L = UI.plot($('c-rate'), [lt[0], lt[lt.length - 1]], [lo, hi]); plots['c-rate'] = L; if (!L) return;
    UI.grid(L, { xticks: UI.decadeTicks(lt[0], lt[lt.length - 1], 7), yticks: UI.decadeTicks(lo, hi, 6), xlabel: 'time t', ylabel: 'rate k = J_wall / N' });
    if (k >= 1) timeMark(L, lt[k - 1]);
    UI.line(L, [lt[0], lt[lt.length - 1]], [lw, lw], th.muted, 1.5, [5, 4]);
    UI.line(L, lt, lr, th.prod, 2.6);
    if (k >= 1) UI.dot(L, lt[k - 1], lr[k - 1], th.prod, 5);
    UI.legend(L, [{ c: th.prod, w: 2.6, t: 'rate k(t)' }, { c: th.muted, w: 1.5, d: [5, 4], t: '1/τ at the well bottom' }], 1e4, 0);
    $('ro-rate').innerHTML = v_('k') + '(' + v_('t') + ') = <b>' + (k >= 1 ? fmt(rate[k]) : '–') + '</b> · 1/' + v_('τ') + '(well) = <b>' + fmt(1 / tauW) + '</b> · ratio <b>' + (k >= 1 ? (rate[k] * tauW).toFixed(3) : '–') + '</b>';
  }
  function drawSurvival(k) {
    var ts = SOL.ts, tplot = Math.min(SOL.tend, Math.max(5 * tauY, 30 * SOL.tmin)), T = [], Sv = [], Nv = [], j, kc;
    for (j = 0; j <= NS; j++) {
      if (ts[j] > tplot) { T.push(tplot); Sv.push(Sy[j]); Nv.push(SOL.Nv[j]); break; }
      T.push(ts[j]); Sv.push(Sy[j]); Nv.push(SOL.Nv[j]);
    }
    var L = UI.plot($('c-s'), [0, tplot], [0, 1.08]); plots['c-s'] = L; if (!L) return;
    UI.grid(L, { xticks: UI.tickList(UI.niceTicks(0, tplot, 5)), yticks: [{ v: 0, l: '0' }, { v: 0.5, l: '0.5' }, { v: 1, l: '1' }], xlabel: 'time t', ylabel: 'survival probability' });
    if (ts[k] <= tplot) {
      kc = Math.min(k, T.length - 1);
      UI.fillUnder(L, T.slice(0, kc + 1), Sv.slice(0, kc + 1), th.prod, 0.35);
      timeMark(L, ts[k]);
    }
    UI.line(L, T, Nv, th.muted, 1.6, [5, 4]);
    UI.line(L, T, Sv, th.prod, 2.6);
    UI.legend(L, [{ c: th.prod, w: 2.6, t: 'S(y,t), start at y' }, { c: th.muted, w: 1.6, d: [5, 4], t: 'N(t), whole ensemble' }], 1e4, 0);
    $('ro-s').innerHTML = 'start ' + v_('y') + ' = <b>' + P.y.toFixed(2) + '</b> · ' + INT_T + ' = <b>' + fmt(areaCum[k]) + '</b> · ' + INT_INF + ' = <b>' + fmt(areaTot) + '</b> · nested integral ' + v_('τ') + '(' + v_('y') + ') = <b>' + fmt(tauY) + '</b>';
  }
  function drawCheck() {
    var n = R.NC, ex = new Float64Array(n), hi = 0, i, me = 0;
    for (i = 0; i < n; i++) { ex[i] = lin(tauAll, R.xc[i]); hi = Math.max(hi, ex[i], SOL.tauNum[i]); }
    var L = UI.plot($('c-check'), [-2, 2], [0, hi * 1.12]); plots['c-check'] = L; if (!L) return;
    UI.grid(L, { xticks: XT, yticks: UI.tickList(UI.niceTicks(0, hi * 1.12, 4)), xlabel: 'start position y', ylabel: 'mean first-passage time τ(y)' });
    UI.marks(L, { xabs: P.xabs, y: P.y });
    UI.line(L, R.xc, ex, th.prod, 2.6);
    var ctx = L.ctx; ctx.save(); ctx.beginPath(); ctx.rect(L.m.l, L.m.t, L.pw, L.ph); ctx.clip(); ctx.fillStyle = th.ink;
    for (i = 0; i < n; i += 8) { ctx.beginPath(); ctx.arc(L.X(R.xc[i]), L.Y(SOL.tauNum[i]), 2.8, 0, 6.2832); ctx.fill(); }
    ctx.restore();
    UI.legend(L, [{ c: th.prod, w: 2.6, t: 'nested integral' }, { c: th.ink, w: 5, t: 'time integral of q (dots)' }], 1e4, 0);
    for (i = 0; i < n; i++) if (ex[i] > 1e-3 * hi) me = Math.max(me, Math.abs(SOL.tauNum[i] - ex[i]) / ex[i]);
    $('ro-check').innerHTML = 'largest relative difference (where ' + v_('τ') + ' &gt; 0.1% of its maximum): <b>' + (100 * me).toFixed(2) + '%</b>';
  }

  /* ------------------------------------------------------------ stats and frame */
  function updateTime(k) {
    var t = SOL.ts[k];
    $('t-out').textContent = k ? fmt(t) + '  (' + (t / tauW).toPrecision(2) + ' τ)' : '0';
    $('tk').value = k;
    $('st-t').textContent = k ? fmt(t) : '0';
    $('st-tt').textContent = k ? fmt(t / tauW) : '0';
    $('st-N').textContent = SOL.Nv[k].toFixed(3);
    $('st-k').textContent = k ? (rate[k] * tauW).toFixed(3) : '–';
    $('st-tau').textContent = fmt(tauW);
  }
  function drawAll() {
    var k = curK();
    drawDensity(k); drawQ(k); drawFlux(k); drawOneWay(k); drawRate(k); drawSurvival(k); drawCheck(); updateTime(k);
  }
  var last = performance.now();
  function frame(now) {
    window.requestAnimationFrame(frame);
    var ms = Math.min(now - last, 50); last = now;
    if (document.hidden) return;
    if (playing) {
      kf = Math.min(NS, kf + 27 * ms / 1000);                 // the whole run takes about 12 seconds
      if (kf >= NS) { playing = false; $('play').textContent = 'Play'; }
      dirty = true;
    }
    if (dirty) { drawAll(); dirty = false; }
  }

  /* ------------------------------------------------------------ start */
  UI.readTheme();
  UI.watchTheme(function () { dirty = true; });
  setupControls(); syncControls(); solveAll(); deriveY();
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still) { playing = false; kf = kAtTime(0.3 * tauW); $('play').textContent = 'Play'; }
  $('tk').addEventListener('input', function () { playing = false; $('play').textContent = 'Play'; kf = +$('tk').value; dirty = true; });
  $('play').addEventListener('click', function () {
    if (!playing && kf >= NS) kf = 0;
    playing = !playing; $('play').textContent = playing ? 'Pause' : 'Play';
  });
  $('replay').addEventListener('click', function () { kf = 0; playing = true; $('play').textContent = 'Pause'; });
  $('norm').addEventListener('change', function () { dirty = true; });
  $('log3').addEventListener('change', function () { dirty = true; });
  ['c-p', 'c-q', 'c-j', 'c-fa', 'c-fb', 'c-fc', 'c-ow', 'c-check'].forEach(function (id) { UI.dragX($(id), function () { return plots[id]; }, setY); });
  window.addEventListener('resize', function () { dirty = true; });
  if (window.ResizeObserver) new ResizeObserver(function () { dirty = true; }).observe(document.querySelector('.stage'));
  window.requestAnimationFrame(frame);
})();
