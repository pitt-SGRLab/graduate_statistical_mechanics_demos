/*
 * kramers-ui.js : plotting helpers shared by the Kramers escape demos. Depends on nothing; the page supplies the canvases.
 *
 * The plots follow the other demos: a full grid, muted tick labels, ink axis titles, a legend inside the plot at the
 * top left, and a heavy translucent red line for the marker you control (here the position y).
 * Colours come from the CSS variables in base.css / kramers.css, so light and dark themes both work.
 */
(function (root) {
  'use strict';

  var REF_LINE = 'rgba(220, 38, 38, 0.6)', REF_LINE_W = 5;
  var theme = {};

  function readTheme() {
    var cs = getComputedStyle(document.documentElement);
    ['ink', 'muted', 'grid', 'accent', 'canvas', 'ideal', 'line'].forEach(function (k) { theme[k] = cs.getPropertyValue('--' + k).trim(); });
    theme.q = cs.getPropertyValue('--k-q').trim();
    theme.prod = cs.getPropertyValue('--k-prod').trim();
    theme.wall = cs.getPropertyValue('--k-wall').trim();
  }

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  /** URL parameter parser, same convention as the other demos. */
  function params() {
    var q = new URLSearchParams(window.location.search);
    return function num(key, lo, hi, def) { var v = parseFloat(q.get(key)); return isFinite(v) ? clamp(v, lo, hi) : def; };
  }

  /* ------------------------------------------------------------ number formatting */
  function fmt(v) {
    if (!isFinite(v)) return '∞';
    var a = Math.abs(v);
    if (a >= 1e5 || (a < 1e-3 && a > 0)) return v.toExponential(2);
    return a >= 100 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : v.toPrecision(3);
  }
  function short(v) {
    if (v === 0) return '0';
    var a = Math.abs(v);
    if (a >= 1e4 || a < 1e-2) return v.toExponential(0).replace('e+', 'e');
    return String(+v.toPrecision(3));
  }
  var SUP = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
  function pow10(n) { return '10' + String(n).replace('-', '−').replace(/./g, function (c) { return SUP[c === '−' ? '-' : c] || c; }); }

  function niceTicks(lo, hi, n) {
    var raw = (hi - lo) / (n || 4), t = [];
    if (!(raw > 0) || !isFinite(raw)) return t;
    var mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
    var st = (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * mag;
    for (var v = Math.ceil(lo / st - 1e-9) * st, c = 0; v <= hi + 1e-9 && c < 60; v += st, c++) t.push(+v.toFixed(10));
    return t;
  }
  function tickList(vals) { return vals.map(function (v) { return { v: v, l: short(v) }; }); }
  /** ticks at whole powers of ten for an axis that holds log10 of the plotted quantity */
  function decadeTicks(lo, hi, maxn) {
    var t = [], k, step = 1;
    while ((hi - lo) / step > (maxn || 6)) step++;
    for (k = Math.ceil(lo); k <= hi; k += 1) if ((k % step) === 0) t.push({ v: k, l: pow10(k) });
    return t;
  }

  /* ------------------------------------------------------------ plot geometry */
  /** A plot on `canvas` covering xr = [x0,x1], yr = [y0,y1] (data units). Returns null while the canvas is hidden. */
  function plot(canvas, xr, yr, o) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return null;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    o = o || {};
    var m = { l: o.l || 58, r: o.r === undefined ? 14 : o.r, t: o.t === undefined ? 14 : o.t, b: o.b === undefined ? 42 : o.b };
    var pw = w - m.l - m.r, ph = h - m.t - m.b;
    return {
      ctx: ctx, w: w, h: h, m: m, pw: pw, ph: ph, xr: xr, yr: yr,
      X: function (x) { return m.l + (x - xr[0]) / (xr[1] - xr[0]) * pw; },
      Y: function (y) { return m.t + ph - (y - yr[0]) / (yr[1] - yr[0]) * ph; },
      inv: function (px) { return xr[0] + (px - m.l) / pw * (xr[1] - xr[0]); }
    };
  }

  /** Grid, tick labels and axis titles. o = {xticks, yticks (arrays of {v,l}), xlabel, ylabel} */
  function grid(P, o) {
    var ctx = P.ctx, i, t;
    ctx.save(); ctx.font = '12px system-ui, sans-serif'; ctx.lineWidth = 1;
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (i = 0; i < (o.yticks || []).length; i++) {
      t = o.yticks[i]; var yy = Math.round(P.Y(t.v)) + 0.5;
      if (yy < P.m.t - 1 || yy > P.m.t + P.ph + 1) continue;
      ctx.strokeStyle = theme.grid; ctx.beginPath(); ctx.moveTo(P.m.l, yy); ctx.lineTo(P.m.l + P.pw, yy); ctx.stroke();
      ctx.fillStyle = theme.muted; ctx.fillText(t.l, P.m.l - 6, yy);
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (i = 0; i < (o.xticks || []).length; i++) {
      t = o.xticks[i]; var xx = Math.round(P.X(t.v)) + 0.5;
      if (xx < P.m.l - 1 || xx > P.m.l + P.pw + 1) continue;
      ctx.strokeStyle = theme.grid; ctx.beginPath(); ctx.moveTo(xx, P.m.t); ctx.lineTo(xx, P.m.t + P.ph); ctx.stroke();
      ctx.fillStyle = theme.muted; ctx.fillText(t.l, xx, P.m.t + P.ph + 5);
    }
    ctx.fillStyle = theme.ink;
    if (o.xlabel) ctx.fillText(o.xlabel, P.m.l + P.pw / 2, P.h - 17);
    if (o.ylabel) {
      ctx.save(); ctx.textBaseline = 'middle'; ctx.translate(13, P.m.t + P.ph / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(o.ylabel, 0, 0); ctx.restore();
    }
    ctx.restore();
  }

  function clipTo(P) { P.ctx.beginPath(); P.ctx.rect(P.m.l, P.m.t - 2, P.pw, P.ph + 4); P.ctx.clip(); }

  /** Polyline through (X[i], Y[i]); non-finite Y values break the line. */
  function line(P, X, Y, color, lw, dash, alpha) {
    var ctx = P.ctx, first = true, i, py, px;
    ctx.save(); clipTo(P); if (alpha !== undefined) ctx.globalAlpha = alpha;
    ctx.beginPath();
    for (i = 0; i < X.length; i++) {
      py = P.Y(Y[i]); if (!isFinite(py)) { first = true; continue; }
      px = P.X(X[i]);
      if (first) { ctx.moveTo(px, py); first = false; } else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.setLineDash(dash || []); ctx.stroke(); ctx.restore();
  }
  function fillUnder(P, X, Y, color, alpha) {
    var ctx = P.ctx, base = P.Y(P.yr[0]), i;
    ctx.save(); clipTo(P); ctx.beginPath(); ctx.moveTo(P.X(X[0]), base);
    for (i = 0; i < X.length; i++) ctx.lineTo(P.X(X[i]), P.Y(Y[i]));
    ctx.lineTo(P.X(X[X.length - 1]), base); ctx.closePath();
    ctx.fillStyle = color; ctx.globalAlpha = alpha; ctx.fill(); ctx.restore();
  }
  function dot(P, x, y, color, r) {
    var ctx = P.ctx; ctx.save(); clipTo(P); ctx.fillStyle = color; ctx.beginPath(); ctx.arc(P.X(x), P.Y(y), r || 5, 0, 6.2832); ctx.fill(); ctx.restore();
  }
  /** Legend inside the plot, top left. items = [{c: colour, w: width, d: dash, t: text}] */
  function legend(P, items, dx, dy) {
    var ctx = P.ctx; ctx.save(); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = '11.5px system-ui, sans-serif';
    var wmax = 0; items.forEach(function (it) { wmax = Math.max(wmax, ctx.measureText(it.t).width); });
    var lx = Math.max(P.m.l + 8, Math.min(P.m.l + 8 + (dx || 0), P.m.l + P.pw - 8 - 26 - wmax));   // stay inside the plot on narrow screens
    items.forEach(function (it, n) {
      var ly = P.m.t + 11 + (dy || 0) + n * 15;
      ctx.strokeStyle = it.c; ctx.lineWidth = it.w || 2; ctx.setLineDash(it.d || []);
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 20, ly); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = theme.muted; ctx.fillText(it.t, lx + 26, ly);
    });
    ctx.restore();
  }

  /**
   * Vertical markers shared by the position plots: the absorbing wall (solid, with a tinted region behind it), the start x0
   * (dashed) and the probe y (the heavy red line used for the user-controlled marker in the other demos).
   */
  function marks(P, o) {
    var ctx = P.ctx, xa = P.X(o.xabs), top = P.m.t, bot = P.m.t + P.ph;
    ctx.save(); clipTo(P);
    ctx.fillStyle = theme.wall; ctx.fillRect(xa, top - 2, P.m.l + P.pw - xa + 2, P.ph + 4);
    ctx.restore();
    ctx.save(); ctx.font = '11.5px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillStyle = theme.muted;
    ctx.strokeStyle = theme.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(xa, top); ctx.lineTo(xa, bot); ctx.stroke();
    ctx.fillText('wall', xa, top - 1);
    if (o.x0 !== undefined) {
      var x0 = P.X(o.x0);
      ctx.strokeStyle = theme.muted; ctx.lineWidth = 1.5; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(x0, top); ctx.lineTo(x0, bot); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillText('start', x0, top - 1);
    }
    if (o.y !== undefined) {
      var yy = P.X(o.y);
      ctx.strokeStyle = REF_LINE; ctx.lineWidth = REF_LINE_W; ctx.beginPath(); ctx.moveTo(yy, top); ctx.lineTo(yy, bot); ctx.stroke();
      ctx.fillStyle = theme.ink; ctx.fillText('y', yy, top - 1);
    }
    ctx.restore();
  }

  /** Drag (or tap) on a canvas to set x; calls cb(x). `get` returns the Plot most recently drawn on that canvas. */
  function dragX(canvas, get, cb) {
    var down = false;
    function set(e) { var P = get(); if (!P) return; cb(P.inv(e.clientX - canvas.getBoundingClientRect().left)); }
    canvas.addEventListener('pointerdown', function (e) { down = true; canvas.setPointerCapture(e.pointerId); set(e); });
    canvas.addEventListener('pointermove', function (e) { if (down) set(e); });
    canvas.addEventListener('pointerup', function () { down = false; });
    canvas.addEventListener('pointercancel', function () { down = false; });
  }

  function watchTheme(cb) {
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) mq.addEventListener('change', function () { readTheme(); cb(); });
    }
  }

  root.KramersUI = {
    theme: theme, readTheme: readTheme, watchTheme: watchTheme, params: params, clamp: clamp,
    fmt: fmt, short: short, pow10: pow10, niceTicks: niceTicks, tickList: tickList, decadeTicks: decadeTicks,
    plot: plot, grid: grid, line: line, fillUnder: fillUnder, dot: dot, legend: legend, marks: marks, dragX: dragX,
    REF_LINE: REF_LINE, REF_LINE_W: REF_LINE_W
  };
})(window);
