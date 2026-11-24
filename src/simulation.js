function installMultinomialSimulation() {
/* Numerical MLE runs in a Blob worker. A time-sliced fallback uses this same core.
 * The bounded pattern search refines several likelihood maxima on a regular grid.
 */
(function(root) {
  "use strict";
  const M = root.Minflux || require("./model.js");

  function prepare(s) {
    M.validate(s);
    if (s.L === 0) throw new Error("No position fit at coincident probes");
    const d = M.definition(s).d,
      precise = s.quality === "precise";
    const size = d === 3 ? (precise ? 15 : 9) : (precise ? 61 : 31);
    const directions = [],
      grid = [],
      q = M.probes(2, s.K, s.geometry),
      beta = s.b / (s.L / 2) ** 2;
    if (!Number.isFinite(beta)) throw new Error(
      "Numerical dynamic range exceeded: position likelihood cannot be resolved at this diameter/background.");

    function product(axis, prefix, callback) {
      if (prefix.length === d) {
        callback(prefix);
        return;
      }
      for (const v of axis) product(axis, [...prefix, v], callback);
    }
    product([-1, 0, 1], [], u => {
      if (u.some(v => v !== 0)) directions.push(u);
    });
    const probabilities = u => {
      const mu = q.map(v => v.reduce((sum, x, a) => sum + (u[a] - x) ** 2, beta));
      const total = mu.reduce((sum, v) => sum + v, 0);
      return mu.map(v => v / total);
    };
    product(Array.from({
      length: size
    }, (_, i) => -1 + 2 * i / (size - 1)), [], u => grid.push({
      u,
      logs: probabilities(u).map(Math.log)
    }));
    // Every per-photon score is a convex combination of category log-probabilities.
    // If each category varies by no more than the tie tolerance over this grid,
    // selecting a grid point would report numerical tie-breaking as localization.
    const logRanges = Array.from({length: s.K}, (_, i) => {
      const values = grid.map(g => g.logs[i]);
      return Math.max(...values) - Math.min(...values);
    });
    if (grid.some(g => g.logs.some(Number.isNaN))) throw new Error(
      "Numerical dynamic range exceeded: undefined search probabilities.");
    if (Math.max(...logRanges) <= 1e-10) throw new Error(
      "Position likelihood is numerically unresolved at the 1e-10 per-photon search tolerance. Increase L or reduce background; no position estimates are reported.");
    return {
      grid,
      size,
      d,
      directions,
      probabilities,
      tolerance: precise ? 1e-6 : 1e-4,
      starts: precise ? 6 : 4
    };
  }

  function fit(n, s, prepared) {
    if (!Array.isArray(n) || n.length !== s.K || n.some(v => !Number.isInteger(v) || v < 0) ||
      n.reduce((a, v) => a + v, 0) !== s.N) throw new Error(
      "Counts must be K nonnegative integers summing to the configured detected N");
    const N = n.reduce((a, v) => a + v, 0);
    const active = n.map((v, i) => v > 0 ? i : -1).filter(i => i >= 0);
    const score = u => {
      const p = prepared.probabilities(u);
      return active.reduce((sum, i) => sum + n[i] / N * Math.log(p[i]), 0);
    };
    const ranked = prepared.grid.map(g => ({
      u: g.u,
      ll: active.reduce((sum, i) => sum + n[i] / N * g.logs[i], 0)
    }));
    // Floating-point ties on a symmetric likelihood plateau must seed the same
    // starts on every platform. Favor the origin, then the lower coordinates.
    const roundedScore = value => Math.round(value * 1e12);
    const radius2 = u => u.reduce((sum, v) => sum + v * v, 0);
    ranked.sort((a, b) => roundedScore(b.ll) - roundedScore(a.ll) ||
      radius2(a.u) - radius2(b.u) || a.u[0] - b.u[0] || a.u[1] - b.u[1]);
    const seeds = [];
    for (const candidate of ranked) {
      if (seeds.every(old => Math.hypot(...old.u.map((v, a) => v - candidate.u[a])) > 0.25)) seeds.push(
        candidate);
      if (seeds.length === prepared.starts) break;
    }
    const candidates = [{
      ...ranked[0],
      converged: false
    }];
    for (const seed of seeds) {
      let u = [...seed.u],
        ll = seed.ll,
        step = 2 / (prepared.size - 1),
        iteration = 0;
      while (step > prepared.tolerance && iteration++ < 1600) {
        let next = u,
          best = ll;
        for (const d of prepared.directions) {
          const v = u.map((value, a) => M.clamp(value + step * d[a], -1, 1));
          const value = score(v);
          if (value > best + 1e-15) {
            next = v;
            best = value;
          }
        }
        if (next === u) step /= 2;
        else {
          u = next;
          ll = best;
        }
      }
      candidates.push({
        u,
        ll,
        converged: step <= prepared.tolerance
      });
    }
    if (!M.definition(s).center) {
      for (const c of [...candidates]) {
        const alias = M.alias(c.u.map(v => v * s.L / 2), s.L, s.b);
        if (alias && alias.every(v => Math.abs(v) <= s.L / 2 + 1e-10)) {
          const u = alias.map(v => M.clamp(v * 2 / s.L, -1, 1));
          candidates.push({
            u,
            ll: score(u),
            converged: c.converged
          });
        }
      }
    }
    const best = Math.max(...candidates.map(c => c.ll));
    let ties = candidates.filter(c => c.ll >= best - 1e-10);
    // Resolve symmetry at the spatial resolution of the search. Tiny differences
    // in radius must not flip two equally likely, spatially separated estimates.
    for (const coordinate of [u => Math.hypot(...u), u => u[0], u => u[1]]) {
      const minimum = Math.min(...ties.map(c => coordinate(c.u)));
      ties = ties.filter(c => coordinate(c.u) <= minimum + 2 * prepared.tolerance);
    }
    ties.sort((a, b) => Number(b.converged) - Number(a.converged) ||
      radius2(a.u) - radius2(b.u) || a.u[0] - b.u[0] || a.u[1] - b.u[1]);
    const chosen = ties[0];
    return {
      position: chosen.u.map(v => v * s.L / 2),
      ll: chosen.ll,
      converged: chosen.converged,
      gridGain: chosen.ll - ranked[0].ll
    };
  }

  async function run(s, emit, cancelled = () => false, budget = 10) {
    const start = performance.now(),
      prepared = prepare(s),
      sample = M.trialSampler(s);
    const observed = [], estimates = [],
      cache = new Map();
    let limited = 0,
      lastEmit = start;
    for (let trial = 0; trial < s.trials;) {
      const sliceStart = performance.now();
      do {
        if (cancelled()) return;
        const n = sample(trial),
          key = n.join(",");
        observed.push(n);
        let result = cache.get(key);
        if (!result) {
          result = fit(n, s, prepared);
          cache.set(key, result);
        }
        if (!result.converged) limited++;
        estimates.push(result.position);
        trial++;
      } while (trial < s.trials && performance.now() - sliceStart < budget);
      const done = trial === s.trials;
      // Rebuilding large point clouds less frequently leaves room for input.
      // The first thousand fits retain the quick progress updates.
      const reportInterval = Math.min(750, 100 + Math.max(0, trial - 1000) / 10);
      if (done || performance.now() - lastEmit > reportInterval) {
        emit({
          done,
          observed: observed.slice(0, trial),
          estimates: [...estimates],
          summary: estimates.length > 1 ? M.summarize(estimates, s) : null,
          limited,
          toleranceNm: prepared.tolerance * s.L / 2
        });
        lastEmit = performance.now();
      }
      if (!done) await new Promise(resolve => setTimeout(resolve, 0));
    }
  }

  const api = {
    prepare,
    fit,
    run
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.MinfluxSimulation = api;
})(typeof globalThis !== "undefined" ? globalThis : self);
}
installMultinomialSimulation();
