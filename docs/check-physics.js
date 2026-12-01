// Relativity and fuel formulas against known results. Run from the repo root: node docs/check-physics.js
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
global.window = {}; eval(read('src/physics.js')); const P = window.SpaceTravel.Physics;
let n = 0, bad = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const near = (a, b, rel, m) => ok(Math.abs(a - b) <= rel * Math.max(1e-300, Math.abs(b)), `${m}: ${a} should be ${b}`);
const G = P.G_IN_NATURAL;
near(G, 9.80665 * 31557600 / 299792458, 1e-4, '1 g in ly/yr^2');
// The published 1 g table (John Baez's site, "The Relativistic Rocket", which uses 1.03 ly/yr^2):
// ship years -> Earth years, light-years, v/c, gamma
for (const [T, t, d, v, g] of [[1, 1.19, 0.56, 0.77, 1.58], [2, 3.75, 2.90, 0.97, 3.99], [5, 83.7, 82.7, 0.99993, 86.2], [8, 1840, 1839, 0.9999998, 1895], [12, 113243, 113242, 0.99999999996, 116641]]) {
  if (T <= 5) near(P.rindlerTfromTau(1.03, T), t, 0.01, 'table t ' + T), near(P.rindlerXfromTau(1.03, T), d, 0.01, 'table d ' + T), near(P.rindlerGammaFromTau(1.03, T), g, 0.01, 'table gamma ' + T);
  near(P.rindlerVfromTau(1.03, T), v, 0.01, 'table v ' + T);
}
// same page: ship years to go d light-years, turning round half way and stopping
for (const [d, T] of [[4.3, 3.6], [27, 6.6], [30000, 20], [2e6, 28]]) near(P.planNoCoastTrip(1.03, d).tauTotal, T, 0.02, 'table trip ' + d + ' ly');
// each trip against brute-force integration of du/dt = a, dx/dt = u/gamma, dtau = dt/gamma (no closed forms)
for (const [a, D, vc] of [[G, 4.25, null], [G, 4.25, 0.5], [0.3 * G, 12, 0.9], [2 * G, 100, 0.99], [G, 0.01, null]]) {
  const trip = P.planTrip(a, D, vc ? 'coast' : 'no-coast', vc);
  const N = 200000, h = trip.tTotal / N, tA = vc ? trip.tAccel : trip.t1; let x = 0, tau = 0;
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) * h, u = a * Math.min(t, tA, trip.tTotal - t), g = Math.sqrt(1 + u * u);
    x += u / g * h; tau += h / g;
    if (i % 20000 === 10000) {
      const s = P.rocketState(trip, (i + 1) * h);
      ok(Math.abs(s.x - x) < 1e-4 * D && Math.abs(s.tau - tau) < 1e-4 * trip.tauTotal, `state mid-trip D=${D}`);
      near(P.coordTimeFromProperTime(trip, s.tau), (i + 1) * h, 1e-6, 'tau -> t');
    }
  }
  near(x, D, 1e-4, 'distance covered'); near(tau, trip.tauTotal, 1e-4, 'proper time');
}
for (const v of [0.1, -0.6, 0.99]) {
  const e = P.lorentzBoost(3, 2, v), b = P.lorentzBoostInverse(e.t, e.x, v);
  near(e.t ** 2 - e.x ** 2, 5, 1e-9, 'interval'); near(b.t, 3, 1e-9, 'inverse boost');
}
near(P.gamma(0.6), 1.25, 1e-12, 'gamma(0.6)'); near(P.gamma(0.8), 5 / 3, 1e-12, 'gamma(0.8)');
// light chasing the rocket: exact solution while it accelerates, then the special cases
const far = P.planNoCoastTrip(G, 1000);
for (const te of [0.1, 0.5, 0.9]) near(P.messageArrivalRocket(far, 0, te, 0).t, te * (1 - G * te / 2) / (1 - G * te), 1e-6, 'light chase ' + te);
ok(P.messageArrivalRocket(far, 0, 0, 5) === null, 'light emitted ahead of the rocket never meets it');
near(P.messageArrivalRocket(far, 10, 2, -3).t, 5, 1e-6, 'light reaches the rocket while it waits for launch');
// rocket equation
near(P.massRatioRelativistic(0.6 * P.C_MPS, P.C_MPS), 2, 1e-12, 'photon rocket to 0.6c: mass ratio 2');
near(P.massRatioRelativistic(9400, 4400), Math.exp(9400 / 4400), 1e-6, 'low speed = Tsiolkovsky');
near(P.massRatioClassical(9400, 4400), 8.468, 1e-3, 'Tsiolkovsky');
for (const vex of [0.2, 0.5, 1]) { // burn bit by bit: each bit of mass dM adds rapidity vex*dM/M
  let M = 1; const phi = Math.atanh(0.7), k = 100000;
  for (let i = 0; i < k; i++) M *= 1 - phi / k / vex;
  near(P.massRatioRelativistic(0.7 * P.C_MPS, vex * P.C_MPS), 1 / M, 1e-3, 'integrated burn v_ex ' + vex);
}
near(P.kineticEnergy(1000, 0.6 * P.C_MPS), 0.25 * 1000 * P.C_MPS ** 2, 1e-9, 'kinetic energy');
near(P.tripMassRatio(0.6 * P.C_MPS, P.C_MPS, 4), 16, 1e-9, 'round trip'); near(P.fuelMass(10, 16), 150, 1e-12, 'fuel');
for (const prop of P.PROPULSION) for (const trip of [P.planNoCoastTrip(G, 4.25), P.planCoastTrip(G, 4.25, 0.5)]) {
  let last = 2;
  for (let i = 0; i <= 20; i++) {
    const f = P.fuelStateAt(trip, prop.v_ex, 1000, trip.tauTotal * i / 20);
    ok(f.fuelFraction >= 0 && f.fuelFraction <= last, `${prop.id} fuel gauge ${i}/20: ${f.fuelFraction}`); last = f.fuelFraction;
    ok(!Number.isNaN(f.totalMass) && !Number.isNaN(f.fuelMass), prop.id + ' masses are numbers');
    if (i === 0) near(f.fuelFraction, 1, 1e-9, prop.id + ' full at launch');
    if (i === 20) ok(f.fuelFraction < 1e-9, prop.id + ' empty on arrival');
  }
}
// days use the same Julian year as everything else
const days = new Function('P', read('src/fuel.js').match(/function formatTime[^]*?\n    }/)?.[0].concat(';return formatTime') ?? read('src/fuel.js').replace(/\r/g, '').match(/function formatTime[^]*?\n    }/)[0] + ';return formatTime')(P);
ok(days(0.5) === '182.6 days', 'half a year is 182.6 days: ' + days(0.5)); ok(days(0.99) === '361.6 days', '0.99 yr: ' + days(0.99));
console.log(`${n} checks, ${bad} failed`); process.exit(bad ? 1 : 0);
