function installMultinomialModel() {
/* Conditional multinomial quadratic model. Coordinates/L: nm; b: nm²-equiv.
 * Background is fixed during differentiation, including nominal-SBR mode. */
(function(root) {
  "use strict";
  const G = root.MinfluxGeometry || require("./geometry.js");
  const A = root.MinfluxLinear || require("./linalg.js");
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const definition = s => G.definition(s);
  const position = s => definition(s).d === 3 ? [s.x, s.y, s.z ?? 0] : [s.x, s.y];
  const probes = G.probes;

  function validate(s) {
    const g = definition(s),
      r = position(s);
    if (g.K !== s.K || !Number.isInteger(s.N) || s.N < 1 || !Number.isInteger(s.trials) || s.trials < 2 ||
      !Number.isInteger(s.seed) || s.seed < 0 || s.seed > 0xffffffff ||
      ![s.L, s.b, ...r].every(Number.isFinite) || s.L < 0 || s.L > 300 || s.b < 0 ||
      Math.max(...r.map(Math.abs)) > s.L / 2) throw new Error(
      "Invalid settings or emitter outside search domain");
  }

  function background(s) {
    if (s.backgroundMode !== "nominal") return s.b;
    if (!(s.nominalSBR > 0) || !Number.isFinite(s.nominalSBR)) throw new Error(
      "Nominal SBR must be positive and finite");
    return probes(s.L, s.K, s.geometry).reduce((sum, q) => sum + q.reduce((a, v) => a + v * v, 0), 0) / (s
      .K * s.nominalSBR);
  }

  function probabilities(r, L, K, b, geometry) {
    const mu = probes(L, K, geometry).map(q => q.reduce((sum, v, a) => sum + (r[a] - v) ** 2, 0) + b);
    const total = mu.reduce((sum, v) => sum + v, 0);
    return mu.map(v => v / total);
  }

  function jacobian(r, L, K, b, geometry) {
    const q = probes(L, K, geometry),
      delta = q.map(v => v.map((x, a) => r[a] - x));
    const mu = delta.map(v => v.reduce((sum, x) => sum + x * x, 0) + b),
      total = mu.reduce((a, b) => a + b, 0);
    const ds = r.map((_, a) => 2 * delta.reduce((sum, v) => sum + v[a], 0));
    return delta.map((v, i) => v.map((x, a) => (2 * x - mu[i] / total * ds[a]) / total));
  }

  function information(s) {
    const r = position(s),
      d = r.length,
      p = probabilities(r, s.L, s.K, s.b, s.geometry);
    if (!p.every(Number.isFinite)) return {
      status: s.L === 0 ? "Undefined probabilities: zero total intensity" : "Numerical dynamic range exceeded: probabilities unavailable",
      F: null,
      cov: null
    };
    if (s.L === 0) return {
      status: "Coincident probes: no position information",
      F: A.identity(d).map(row => row.map(() => 0)),
      cov: null,
      eigenvalues: Array(d).fill(0)
    };
    if (p.some(v => v === 0)) return {
      status: "Exact zero probability: nonregular point",
      F: null,
      cov: null
    };
    const J = jacobian(r, s.L, s.K, s.b, s.geometry);
    const F = Array.from({
      length: d
    }, (_, a) => Array.from({
      length: d
    }, (_, b) => s.N * J.reduce((sum, row, i) => sum + row[a] * row[b] / p[i], 0)));
    if (!F.flat().every(Number.isFinite)) return {
      status: "Numerical dynamic range exceeded",
      F: null,
      cov: null
    };
    const e = A.eigen(F);
    if (e.values[0] <= e.values.at(-1) * 1e-10) return {
      status: "Rank-deficient or ill-conditioned Fisher information",
      F,
      cov: null,
      eigenvalues: e.values
    };
    if (Math.max(...r.map(Math.abs)) >= s.L / 2 - s.L * 1e-12) return {
      status: "True position on search boundary: interior CRB omitted",
      F,
      cov: null,
      eigenvalues: e.values
    };
    const cov = A.inversePositive(e);
    if (!cov.flat().every(Number.isFinite)) return {
      status: "Numerical dynamic range exceeded: inverse Fisher unavailable", F, cov: null,
      eigenvalues: e.values
    };
    return {
      status: "Regular local bound",
      F,
      cov,
      eigenvalues: e.values
    };
  }

  function alias(r, L, b) {
    const norm = r.reduce((sum, v) => sum + v * v, 0);
    return norm === 0 ? null : r.map(v => (L * L / 4 + b) * v / norm);
  }

  function logLikelihood(r, n, s) {
    const p = probabilities(r, s.L, s.K, s.b, s.geometry);
    return n.reduce((sum, v, i) => v > 0 ? sum + v * Math.log(p[i]) : sum, 0);
  }

  function random(seed, trial) {
    let state = (seed ^ Math.imul(trial + 1, 0x9e3779b1)) >>> 0;
    return function() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), state | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function samplingThresholds(s) {
    const p = probabilities(position(s), s.L, s.K, s.b, s.geometry);
    if (p.some(v => !Number.isFinite(v))) throw new Error("Cannot sample undefined probabilities");
    let total = 0;
    return p.map(value => (total += value));
  }

  function allocation(thresholds, photons, uniform) {
    const last = thresholds.length - 1, n = Array(thresholds.length).fill(0);
    for (let photon = 0; photon < photons; photon++) {
      const u = uniform(photon);
      let i = 0;
      while (i < last && u >= thresholds[i]) i++;
      n[i]++;
    }
    return n;
  }

  // A worker generates each trial when it fits it. Independent trial seeds
  // reproduce the same photon-count prefixes at every ensemble size.
  function trialSampler(s) {
    const thresholds = samplingThresholds(s);
    return trial => allocation(thresholds, s.N, random(s.seed, trial));
  }

  const previewLimit = 96;
  let previewUniforms = null;
  function counts(s, trials = s.trials) {
    if (trials > previewLimit) {
      const sample = trialSampler(s);
      return Array.from({length:trials}, (_,trial) => sample(trial));
    }
    // Reuse the small optical preview's uniform streams as the emitter moves.
    // This cache is bounded independently of the size of the requested run.
    if (!previewUniforms || previewUniforms.seed !== s.seed || previewUniforms.width < s.N)
      previewUniforms = {seed:s.seed, width:Math.max(400,s.N), rows:[]};
    const {rows, width} = previewUniforms, thresholds = samplingThresholds(s);
    while (rows.length < trials) rows.push(Float64Array.from({length:width}, random(s.seed,rows.length)));
    return Array.from({length:trials}, (_,i) => allocation(thresholds, s.N, photon => rows[i][photon]));
  }

  function linearPreview(s, observed) {
    const r = position(s),
      d = r.length,
      info = information({
        ...s,
        N: 1
      });
    if (!info.cov) return [];
    const p = probabilities(r, s.L, s.K, s.b, s.geometry),
      J = jacobian(r, s.L, s.K, s.b, s.geometry);
    return observed.map(n => {
      const score = Array.from({
        length: d
      }, (_, a) => J.reduce((sum, row, i) => sum + row[a] / p[i] * (n[i] / s.N - p[i]), 0));
      const delta = A.multiply(info.cov, score);
      return r.map((v, a) => v + delta[a]);
    });
  }

  function summarize(estimates, s) {
    const count = estimates.length,
      d = position(s).length,
      r = position(s);
    const mean = Array.from({
      length: d
    }, (_, a) => estimates.reduce((sum, e) => sum + e[a], 0) / count);
    const cov = Array.from({
      length: d
    }, (_, a) => Array.from({
      length: d
    }, (_, b) => estimates.reduce((sum, e) => sum + (e[a] - mean[a]) * (e[b] - mean[b]), 0) / (count -
      1)));
    const sd = mean.map((_, a) => Math.sqrt(cov[a][a])),
      bias = mean.map((v, a) => v - r[a]);
    return {
      mean,
      cov,
      sd,
      bias,
      meanSE: sd.map(v => v / Math.sqrt(count)),
      biasNorm: Math.hypot(...bias),
      rmse: Math.sqrt(estimates.reduce((sum, e) => sum + e.reduce((t, v, a) => t + (v - r[a]) ** 2, 0), 0) /
        count),
      boundary: estimates.filter(e => e.some(v => Math.abs(v) >= s.L / 2 - s.L * 1e-5)).length / count
    };
  }

  function covarianceMetrics(cov) {
    if (!cov) return null;
    const e = A.eigen(cov),
      principalSD = e.values.map(v => Math.sqrt(Math.max(0, v)));
    return {
      eigenvalues: e.values,
      principalSD,
      vectors: e.vectors,
      meanSD: Math.sqrt(cov.reduce((sum, row, i) => sum + row[i], 0) / cov.length),
      isotropy: principalSD.at(-1) > 0 ? principalSD[0] / principalSD.at(-1) : null
    };
  }
  const api = {
    validate,
    clamp,
    definition,
    position,
    probes,
    background,
    probabilities,
    jacobian,
    information,
    alias,
    logLikelihood,
    random,
    trialSampler,
    previewLimit,
    counts,
    linearPreview,
    summarize,
    covarianceMetrics
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.Minflux = api;
})(globalThis);
}
installMultinomialModel();
