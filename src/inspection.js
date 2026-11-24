/* Trial inspection uses the same count vectors and bounded searches as the ensemble. */
(function (root) {
  'use strict';
  const model = root.Minflux;
  const simulation = root.MinfluxSimulation;

  function fitTrial(settings, counts, quality) {
    const configuration = {...settings, quality};
    const prepared = simulation.prepare(configuration);
    const fit = simulation.fit(counts, configuration, prepared);
    const logLikelihood = model.logLikelihood(fit.position, counts, settings);
    return {
      quality,
      positionNm: fit.position,
      logLikelihood,
      scorePerPhoton: logLikelihood / settings.N,
      converged: fit.converged,
      gridSize: prepared.size,
      stepToleranceNm: prepared.tolerance * settings.L / 2
    };
  }

  function compareFits(settings, trial, counts) {
    const standard = fitTrial(settings, counts, 'standard');
    const refined = fitTrial(settings, counts, 'precise');
    const separationNm = Math.hypot(...standard.positionNm.map((v, i) => v - refined.positionNm[i]));
    // A diagonal move at the coarser stopping step is a comparison yardstick,
    // not a bound on distance from the unknown maximum.
    const positionToleranceNm = Math.SQRT2 * standard.stepToleranceNm;
    const scoreTolerance = 1e-10; // the solver's tie rule, in log likelihood per photon
    const scoreDifference = refined.scorePerPhoton - standard.scorePerPhoton;
    return {
      trial, counts: [...counts], standard, refined,
      logLikelihoodDifference: refined.logLikelihood - standard.logLikelihood,
      scoreDifference, scoreTolerance, separationNm, positionToleranceNm,
      scoresAgree: Math.abs(scoreDifference) <= scoreTolerance,
      positionsAgree: separationNm <= positionToleranceNm
    };
  }

  function nearestTrial(point, positions, maxDistance) {
    let selected = null;
    let best = maxDistance * maxDistance;
    positions.forEach(([x, y], i) => {
      const d = (x - point[0]) ** 2 + (y - point[1]) ** 2;
      // For coincident points, use the first trial in sampling order.
      if (d < best) { best = d; selected = i + 1; }
    });
    return selected;
  }

  function projectionLoss(probabilities, basis) {
    if (!probabilities.every(Number.isFinite)) return null;
    const centered = probabilities.map(value => value - 1 / probabilities.length);
    const coordinates = basis.map(row => row.reduce((sum, v, i) => sum + v * centered[i], 0));
    return Math.hypot(...centered.map((value, i) =>
      value - coordinates.reduce((sum, coord, axis) => sum + coord * basis[axis][i], 0)));
  }

  // For an outer-only TCP, probability contrast along a ray peaks at this
  // radius. A positive outward score at the peak distinguishes a saturated
  // observation from an interior fit that happens to lie near the circle.
  function fitLimits(settings, result) {
    const fits = result.estimates;
    const halfWidth = settings.L / 2;
    const edgeCount = result.summary ? Math.round(result.summary.boundary * fits.length) :
      fits.filter(row => row.some(v => Math.abs(v) >= halfWidth - settings.L * 1e-5)).length;
    const radius = Math.hypot(halfWidth, Math.sqrt(settings.b));
    let radialCount = 0;
    if (!model.definition(settings).center && radius <= Math.SQRT2 * halfWidth) {
      const band = Math.max(4 * result.toleranceNm, radius * 1e-8);
      for (const [i, fit] of fits.entries()) {
        const distance = Math.hypot(...fit);
        if (!distance || Math.abs(distance - radius) > band) continue;
        const onCircle = fit.map(v => v * radius / distance);
        const p = model.probabilities(onCircle, settings.L, settings.K, settings.b, settings.geometry);
        // p(t) = uniform + t * (p_fold - uniform), with t = 1 at peak contrast.
        const score = result.observed[i].reduce((sum, n, k) =>
          n ? sum + n * (p[k] - 1 / settings.K) / p[k] : sum, 0) / settings.N;
        if (score > 1e-8) radialCount++;
      }
    }
    return {edgeCount, halfWidth, radialCount, radius};
  }

  root.MinfluxInspection = {compareFits, nearestTrial, projectionLoss, fitLimits};
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MinfluxInspection;
})(globalThis);
