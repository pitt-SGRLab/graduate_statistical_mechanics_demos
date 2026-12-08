/*
 * kramers.js : numerics for the Kramers escape demos (overdamped diffusion in a 1D double well).
 *
 * Dynamics:  dx = -beta D U'(x) dt + sqrt(2 D dt) xi,   U(x) = Eb (x^2 - 1)^2 + a x,   reflecting wall at x = -2.
 * Two ways to the mean first-passage time to an absorbing wall at x = xabs:
 *   compute()   the nested integral  tau(x0) = (1/D) int_{x0}^{xabs} exp(beta U(y)) [ int_{-2}^{y} exp(-beta U(z)) dz ] dy
 *   makeSim()   direct Brownian dynamics, restarted at x0 whenever a walker reaches the wall
 * and a time-dependent solution of the same problem (survival probability q(y,t) = p/P) on an RC ladder:
 *   buildR(), march(), qAt()
 *
 * All energies enter as beta*U, so beta = D = 1 (energies in kB T, time in length^2 / D) loses nothing.
 * Works in the browser (window.Kramers) and in Node (module.exports).
 */
(function (root) {
  'use strict';

  var N = 4001, XL = -2, XR = 2, DX = (XR - XL) / (N - 1);   // fine grid for the integrals
  var xs = new Float64Array(N);
  for (var g = 0; g < N; g++) xs[g] = XL + g * DX;

  function idx(x) { return Math.max(0, Math.min(N - 1, Math.round((x - XL) / DX))); }
  function potential(x, p) { var u = x * x - 1; return p.Eb * u * u + p.a * x; }

  /* ------------------------------------------------------------ the nested integral */
  /*
   * p = {Eb, a, beta, D, x0, xabs}. Returns arrays on the fine grid (U measured from its minimum U0, so nothing overflows):
   *   w = exp(-beta (U-U0))                   Boltzmann weight
   *   Z = int_{-2}^{x} w dz                   inner integral (a length)
   *   r = exp(+beta (U-U0)) / D               resistance per unit length (time/length)
   *   f = r Z                                 integrand of the outer integral (time per length)
   *   cum[i] = int_{x0}^{x_i} f               running outer integral; tau = cum[i1]
   * plus the Kramers estimate kr when the potential has a barrier between x0 and the wall.
   */
  function compute(p) {
    var U = new Float64Array(N), w = new Float64Array(N), r = new Float64Array(N),
        Z = new Float64Array(N), f = new Float64Array(N), cum = new Float64Array(N), i, U0 = Infinity;
    for (i = 0; i < N; i++) { U[i] = potential(xs[i], p); if (U[i] < U0) U0 = U[i]; }
    for (i = 0; i < N; i++) {
      w[i] = Math.exp(-p.beta * (U[i] - U0));
      r[i] = Math.exp(p.beta * (U[i] - U0)) / p.D;
    }
    for (i = 1; i < N; i++) Z[i] = Z[i - 1] + 0.5 * (w[i] + w[i - 1]) * DX;
    for (i = 0; i < N; i++) f[i] = r[i] * Z[i];
    var i0 = idx(p.x0), i1 = idx(p.xabs);
    for (i = i0 + 1; i <= i1; i++) cum[i] = cum[i - 1] + 0.5 * (f[i] + f[i - 1]) * DX;
    var tau = cum[i1];
    // Kramers (steepest-descents) estimate: highest interior local maximum between x0 and the wall, deepest minimum behind it
    var ib = -1, im = -1, kr = null, dUb = null;
    for (i = Math.max(i0, 1); i <= Math.min(i1, N - 2); i++) {
      if (U[i] >= U[i - 1] && U[i] > U[i + 1] && (ib < 0 || U[i] > U[ib])) ib = i;
    }
    if (ib > 0) {
      im = 0;
      for (i = 1; i <= ib; i++) if (U[i] < U[im]) im = i;
      var Um = p.Eb * (12 * xs[im] * xs[im] - 4), Ub = p.Eb * (12 * xs[ib] * xs[ib] - 4);
      if (im > 0 && Um > 0 && Ub < 0) {
        dUb = U[ib] - U[im];
        kr = 2 * Math.PI * Math.exp(p.beta * dUb) / (p.D * p.beta * Math.sqrt(Um * -Ub));
      }
    }
    return { U: U, w: w, r: r, Z: Z, f: f, cum: cum, i0: i0, i1: i1, tau: tau, kr: kr, dUb: dUb, ib: ib, im: im, U0: U0 };
  }

  /* ------------------------------------------------------------ Brownian dynamics */
  var spare = null;
  function gauss() {
    if (spare !== null) { var s = spare; spare = null; return s; }
    var u = 0; while (u === 0) u = Math.random();
    var v = Math.random(), m = Math.sqrt(-2 * Math.log(u)), a = 2 * Math.PI * v;
    spare = m * Math.sin(a); return m * Math.cos(a);
  }

  /** np walkers, all at x0. Time step set by the stiffest curvature the walkers can reach. */
  function makeSim(p, np) {
    var m = 0, i, c;
    for (i = idx(-1.6); i <= Math.max(idx(p.xabs), idx(-1.6)); i += 5) {
      c = Math.abs(p.Eb * (12 * xs[i] * xs[i] - 4)); if (c > m) m = c;
    }
    var dt = Math.min(0.08 / (p.beta * p.D * m), 0.002 / p.D);
    var x = new Float64Array(np); for (i = 0; i < np; i++) x[i] = p.x0;
    return { N: np, x: x, t: new Float64Array(np), dt: dt, sq: Math.sqrt(2 * p.D * dt), fp: [], sum: 0, sum2: 0, n: 0 };
  }

  /** Advance every walker for about `ms` milliseconds of wall-clock time. Escapes are recorded in S.fp, S.sum, S.sum2, S.n. */
  function simRun(S, p, ms) {
    var t0 = performance.now(), dt = S.dt, sq = S.sq, b = p.beta * p.D, E4 = 4 * p.Eb, a = p.a, xa = p.xabs, x0 = p.x0, j, k, x, t;
    while (performance.now() - t0 < ms) {
      for (j = 0; j < S.N; j++) {
        x = S.x[j]; t = S.t[j];
        for (k = 0; k < 64; k++) {
          x += -b * (E4 * x * (x * x - 1) + a) * dt + sq * gauss(); t += dt;
          if (x < XL) x = 2 * XL - x;
          if (x >= xa) { if (S.fp.length < 20000) S.fp.push(t); S.sum += t; S.sum2 += t * t; S.n++; x = x0; t = 0; }
        }
        S.x[j] = x; S.t[j] = t;
      }
    }
  }

  /* ------------------------------------------------------------ survival probability q(y,t) on an RC ladder */
  var NC = 400, NS = 320;      // cells, snapshots (log-spaced in time)

  function lin(arr, x) {
    var t = (x - XL) / DX; if (t <= 0) return arr[0]; if (t >= N - 1) return arr[N - 1];
    var i = Math.floor(t), f = t - i; return arr[i] * (1 - f) + arr[i + 1] * f;
  }
  function thomas(lo, di, up, rhs, out) {
    var n = di.length, c = new Float64Array(n), d = new Float64Array(n), i, m;
    c[0] = up[0] / di[0]; d[0] = rhs[0] / di[0];
    for (i = 1; i < n; i++) { m = di[i] - lo[i] * c[i - 1]; c[i] = up[i] / m; d[i] = (rhs[i] - lo[i] * d[i - 1]) / m; }
    out[n - 1] = d[n - 1]; for (i = n - 2; i >= 0; i--) out[i] = d[i] - c[i] * out[i + 1];
  }
  /** Trapezoid integral of arr over [a,b] on the fine grid. (Differencing a cumulative sum would lose all precision where exp(beta U) spans many decades.) */
  function integ(arr, a, b) {
    if (b <= a) return 0;
    var ia = Math.ceil((a - XL) / DX - 1e-9), ib = Math.floor((b - XL) / DX + 1e-9), i;
    if (ib < ia) return 0.5 * (lin(arr, a) + lin(arr, b)) * (b - a);
    var s = 0, xa0 = XL + ia * DX, xb0 = XL + ib * DX;
    s += 0.5 * (lin(arr, a) + arr[ia]) * (xa0 - a) + 0.5 * (arr[ib] + lin(arr, b)) * (b - xb0);
    for (i = ia; i < ib; i++) s += 0.5 * (arr[i] + arr[i + 1]) * DX;
    return s;
  }

  /**
   * Capacities c_i = int_cell exp(-beta U) (the Boltzmann weight of each cell) and resistances Rf[k] = int exp(beta U)/D between
   * neighbouring cell centres; Rf[NC] runs from the last centre to the absorbing wall. q obeys  c_i dq_i/dt = (q_{i+1}-q_i)/Rf[i+1] - (q_i-q_{i-1})/Rf[i].
   */
  function buildR(p, M) {
    var xa = p.xabs, h = (xa - XL) / NC, i, k;
    var xc = new Float64Array(NC), cap = new Float64Array(NC), g = new Float64Array(NC + 1), Rf = new Float64Array(NC + 1);
    for (i = 0; i < NC; i++) { xc[i] = XL + (i + 0.5) * h; cap[i] = integ(M.w, XL + i * h, XL + (i + 1) * h); }
    for (k = 1; k < NC; k++) Rf[k] = integ(M.r, xc[k - 1], xc[k]);
    Rf[NC] = integ(M.r, xc[NC - 1], xa);
    for (k = 1; k <= NC; k++) g[k] = 1 / Rf[k];
    var Ctot = 0; for (i = 0; i < NC; i++) Ctot += cap[i];
    return { NC: NC, h: h, xa: xa, xc: xc, cap: cap, g: g, Rf: Rf, Ctot: Ctot };
  }

  /**
   * March q from q = 1 (equilibrium, wall just switched on) with variable-step BDF2 on NS+1 log-spaced snapshot times.
   * Returns ts, Q (row k = snapshot k), N(t) = fraction still unabsorbed, wall flux Jw, decay rate lam, and tauNum_i = int_0^inf q_i dt.
   */
  function march(R, tauRef, Eb) {
    var cap = R.cap, g = R.g, n = R.NC, i, k;
    var tmin = Math.min(1e-3 / Math.max(8 * Eb, 1), 1e-4 * tauRef), tend = 6 * tauRef;
    var rho = Math.pow(tend / tmin, 1 / (NS - 1));
    var ts = new Float64Array(NS + 1); for (k = 1; k <= NS; k++) ts[k] = tmin * Math.pow(rho, k - 1);
    var Q = new Float64Array((NS + 1) * n); for (i = 0; i < n; i++) Q[i] = 1;
    var lo = new Float64Array(n), di = new Float64Array(n), up = new Float64Array(n), rhs = new Float64Array(n);
    function step(dt, a0, c1, c2, uC, uP, out) {
      for (var j = 0; j < n; j++) {
        di[j] = a0 * cap[j] + dt * (g[j] + g[j + 1]); lo[j] = -dt * g[j]; up[j] = (j < n - 1) ? -dt * g[j + 1] : 0;
        rhs[j] = cap[j] * (c1 * uC[j] - c2 * uP[j]);
      }
      thomas(lo, di, up, rhs, out);
    }
    var u0 = new Float64Array(n); for (i = 0; i < n; i++) u0[i] = 1;
    var u1 = new Float64Array(n), u2 = new Float64Array(n);
    step(tmin / 2, 1, 1, 0, u0, u0, u1);                  // backward Euler to tmin/2
    step(tmin / 2, 1.5, 2, 0.5, u1, u0, u2);              // BDF2 (equal steps) to tmin
    Q.set(u2, n);
    var uP = u1, uC = u2, uN = new Float64Array(n), dtP = tmin / 2, dt, om, tmp;
    for (k = 1; k < NS; k++) {
      dt = ts[k + 1] - ts[k]; om = dt / dtP;
      step(dt, (1 + 2 * om) / (1 + om), 1 + om, om * om / (1 + om), uC, uP, uN);
      Q.set(uN, (k + 1) * n);
      tmp = uP; uP = uC; uC = uN; uN = tmp; dtP = dt;
    }
    var Nv = new Float64Array(NS + 1), Jw = new Float64Array(NS + 1), s;
    for (k = 0; k <= NS; k++) {
      s = 0; for (i = 0; i < n; i++) s += cap[i] * Q[k * n + i];
      Nv[k] = s / R.Ctot; Jw[k] = Q[k * n + n - 1] * g[n] / R.Ctot;
    }
    var k0 = NS - 20, lam = Math.log(Nv[k0] / Nv[NS]) / (ts[NS] - ts[k0]);
    if (!(isFinite(lam) && lam > 0)) lam = 1 / tauRef;
    var tauNum = new Float64Array(n);
    for (i = 0; i < n; i++) {
      s = 0; for (k = 0; k < NS; k++) s += 0.5 * (Q[k * n + i] + Q[(k + 1) * n + i]) * (ts[k + 1] - ts[k]);
      tauNum[i] = s + Q[NS * n + i] / lam;               // plus the exponential tail beyond the last snapshot
    }
    return { ts: ts, Q: Q, Nv: Nv, Jw: Jw, lam: lam, tauNum: tauNum, tmin: tmin, tend: tend };
  }

  /** q at an arbitrary position y in snapshot k (linear interpolation between cell centres, 0 at the wall). */
  function qAt(R, Q, k, y) {
    var n = R.NC, off = k * n; if (y >= R.xa) return 0;
    var f = (y - R.xc[0]) / R.h;
    if (f <= 0) return Q[off];
    if (f >= n - 1) { var fr = (y - R.xc[n - 1]) / (R.xa - R.xc[n - 1]); return Q[off + n - 1] * (1 - fr); }
    var i = Math.floor(f), t = f - i; return Q[off + i] * (1 - t) + Q[off + i + 1] * t;
  }

  var api = {
    N: N, XL: XL, XR: XR, DX: DX, xs: xs, NC: NC, NS: NS,
    idx: idx, potential: potential, compute: compute, makeSim: makeSim, simRun: simRun,
    lin: lin, integ: integ, buildR: buildR, march: march, qAt: qAt
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Kramers = api;
})(typeof window !== 'undefined' ? window : this);
