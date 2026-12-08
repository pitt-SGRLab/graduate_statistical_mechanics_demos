# Interactive physical chemistry demos

Static site (plain HTML/JS/CSS, no build step) for GitHub Pages.

    index.html                      landing page listing the demos
    shared/base.css                 theme (light/dark), typography, cards: shared by all pages
    shared/demo.css                 layout for demo pages (toolbar, panels, sliders, stats)
    shared/harddisks.js             exact event-driven hard-disk engine (gas demos)
    shared/hd-demo.js               UI for the gas demos (<body data-hd="temperature|count">)
    demos/liquid-structure/         building g(r) for a gas, liquid and solid  (md.js, app.js)
    demos/kinetic-kick/             click an atom to add energy; trace = temperature
    demos/left-side-of-box/         all atoms start on the left; trace = atoms in the left half
    demos/time-reversal/            beam of atoms; Reverse-time button; trace = coarse-grained entropy and t (app.js)
    shared/kramers.js               numerics for the Kramers demos: nested integral, Brownian walkers, q(y,t) on an RC ladder (also runs in Node)
    shared/kramers-ui.js            plotting helpers and theme colours for the Kramers demos
    shared/kramers.css              extra styles for the Kramers demos (palette, stacked plots, MathML)
    demos/kramers-mfpt/             mean first-passage time as two nested integrals, one part at a time  (app.js)
    demos/kramers-rate/             survival probability q = p/P, net flux and the settling into an escape rate  (app.js)

## Adding a demo
1. Copy a demo folder to `demos/<name>/` and edit it (link `../../shared/base.css` and `../../shared/demo.css` for the common look).
2. Add a card (copy the `<li class="card demo">`) to the root `index.html`.

## Deploy on GitHub Pages
Push everything to a repo, then Settings -> Pages -> deploy from branch (root).
The site appears at `https://<user>.github.io/<repo>/`.
Test locally: `python3 -m http.server` in this folder, open http://localhost:8000

## Liquid-structure demo
Move the mouse over the box (or across the plot) to set the distance r from the reference particle;
click a particle to make it the reference. Deep links, e.g. for a QR code on a worksheet:
`demos/liquid-structure/index.html?preset=solid&T=0.4&view=g`
options: `preset` = gas|liquid|solid|repulsive, `rho` 0.05-1.05, `T` 0.15-2, `model` = lj|wca, `view` = count|ideal|g

## Gas demos
Deep links: `?n=20&kick=6&speed=2` (atoms 10-150, kick strength 0.5-8, playback speed 0.25-3).

## Time-reversal demo
`demos/time-reversal/index.html?n=40&digits=16&speed=2` (atoms 20-100, digits 3-16 = decimal places kept after each step, speed 0.25-4).
Reversal = flipping every velocity; the step counter k (t = k*dt) counts down while the plots' elapsed time keeps running forward.
Engine additions in `shared/harddisks.js`: `initBeam`, `reverseVelocities`, `quantize`, `saveInitial`, `rmsFromInitial`.

## Kramers demos
Both use `shared/kramers.js` (engine) and `shared/kramers-ui.js` (plots); `kramers.css` loads after `base.css` and `demo.css`.
`kramers-rate` fixes β = D = 1 (energies in k_B T, time in length²/D); `kramers-mfpt` lets you vary both.

`demos/kramers-mfpt/index.html?Eb=4&a=0&beta=1&D=1&x0=-1&xabs=1&y=0` (barrier height 0-8, tilt -1.5-1.5, beta 0.5-3, D 0.2-5, start -1.8-1.8, wall -1.4-2, probe y -2-2).

`demos/kramers-rate/index.html?Eb=4&a=0&xabs=1&y=-1&ell=0.1` (barrier 0-8, tilt -1.5-1.5, wall -0.8-1.4, start y -2-1.9, counting window ell 0.02-0.6). The time plays once from t = 0, or starts settled if the browser asks for reduced motion.

Equations: simple symbols are written as `<var>x</var><sub>0</sub>` like the other demos. Integrals and fractions are MathML (`<math>`),
which current Chrome, Firefox and Safari render with no library; the styles are in `kramers.css`.

The engine also runs in Node: `var K = require('./shared/kramers.js'); K.compute({Eb: 3, a: 0, beta: 1, D: 1, x0: -1, xabs: 1}).tau` is the mean first-passage time (8.880...).
