/* Local readouts for the Multinomial Explorer. */
window.MinfluxResultTips = [
  ["#calculation-value, #fit-stage-label, #status", "While fitting, the fraction counts processed trials out of those requested. The plots can show a linear preview before the first numerical fits arrive."],
  ["#warning-count", "Counts active messages about the settings, model or fits. Read them to see which precision estimates you can interpret."],
  ["#other-warning-count", "The number counts additional messages below the ones already shown. Expand to read them."],
  ["#position-value strong, [data-mf-result=\"setting-x\"], [data-mf-result=\"setting-y\"]", "Signed distance from the TCP origin along this axis, in nm. Every trial draws photons at this stationary position."],
  ["#crb td", "Lower limit on the coordinate SD of a locally unbiased position estimator, in nm. The app omits it when a regular bound is unavailable."],
  ["#empirical td", "Spread of the fitted coordinates around their own mean, in nm. The sample variance uses one fewer degree of freedom than the number of fits shown."],
  ["#bias td", "Mean fitted coordinate minus the true coordinate, in nm. A positive value places the average fit farther along the positive axis."],
  ["#crb-state, [data-mf-result=\"bound-status\"]", "Indicates whether the Fisher matrix gives a valid local bound here. A second position can still produce the same photon fractions."],
  ["[data-mf-result=\"fit-count\"]", "Counts trials that already have a numerical position estimate. The current spread and bias use these fits, including any flagged refinements."],
  ["[data-mf-result=\"radial-rmse\"]", "Square root of the average squared distance between a fit and the true emitter, in nm. Both systematic displacement and random scatter contribute."],
  ["[data-mf-result=\"mean-se\"]", "For x and y, the fitted spread divided by the square root of the number of fits gives the sampling uncertainty of each mean, in nm."],
  ["[data-mf-result=\"allocation-probability\"]", "Chance that a detected photon belongs to this exposure at the true emitter position. It includes background and sums to one across exposures."],
  ["[data-mf-result=\"expected-count\"]", "Multiply the fixed photon total N by this exposure’s probability. This average across repeated trials can be fractional."],
  ["[data-mf-result=\"allocation-trial\"]", "Identifies the count vector used in these rows. Selecting a trial links it to the plots. Clearing the selection shows trial 1 here."],
  ["[data-mf-result=\"observed-count\"]", "Photons assigned to this exposure in the displayed trial. Adding the counts over all exposures recovers the fixed total N."],
  ["[data-mf-result=\"observed-fraction\"]", "This exposure’s count divided by N for the displayed trial. It fluctuates around the model probability as photons are sampled."],
  ["[data-mf-result=\"allocation-undefined\"]", "A zero sum of intensities leaves no denominator for normalization. The model therefore cannot allocate a positive photon total to the exposures."],
  ["[data-mf-result=\"rms-bound\"]", "Square root of the average of the x and y variance bounds, in nm. This gives one length scale for the local precision ellipse."],
  ["[data-mf-result=\"principal-bounds\"]", "Lengths of the local precision ellipse’s short and long semi-axes at one standard deviation, in nm. Their directions may differ from x and y."],
  ["[data-mf-result=\"isotropy\"]", "Short principal SD divided by long principal SD. A value of one gives a circular ellipse. Smaller values indicate stronger directional dependence."],
  ["[data-mf-result=\"fit-mean\"]", "Average fitted x and y positions, in nm, across the trials processed so far. Compare this point with the true emitter to see the shift of the cloud."],
  ["[data-mf-result=\"fit-covariance\"]", "Diagonal entries give the fitted x and y variances in nm². The off-diagonal entries show how the two fitted coordinates vary together across trials."],
  ["[data-mf-result=\"radial-mse\"]", "Add the squared x and y errors for each fit, then average across the fitted trials. The result is in nm²."],
  ["[data-mf-result=\"diagnostic-p\"]", "Entries give the predicted photon fractions in exposure order and sum to one when defined. A null entry marks an undefined probability."],
  ["[data-mf-result=\"diagnostic-J\"]", "Each row gives one exposure’s probability derivatives with respect to x and y, in nm⁻¹. Background is held fixed at the true position."],
  ["[data-mf-result=\"diagnostic-F\"]", "Local position information from N photons, in nm⁻². Rows and columns correspond to x and y. Eigenvalues give the information along each principal direction."],
  ["[data-mf-result=\"diagnostic-cov\"]", "Local covariance bound for a locally unbiased estimate, in nm². Square roots of the diagonal entries give the x and y precision bounds above."],
  ["[data-mf-result=\"diagnostic-eigenvalues\"]", "Information along the two principal directions, ordered from smaller to larger, in nm⁻². A zero value leaves an undetermined local direction."],
  ["[data-mf-result=\"setting-geometry\"]", "Identifies the arrangement of excitation minima. Its exposure order is used for photon probabilities, counts and rows of the Jacobian."],
  ["[data-mf-result=\"setting-K\"]", "Counts excitation positions in the pattern, including the center when present. Each position is a separate category for the detected photons."],
  ["[data-mf-result=\"setting-N\"]", "Every trial distributes exactly this many detected photons over the exposures. The counts for that trial add up to this number."],
  ["[data-mf-result=\"setting-L\"]", "Twice the distance from the TCP origin to an outer minimum, in nm. Half this value sets the search limit on each coordinate."],
  ["[data-mf-result=\"setting-b\"]", "Amount added to each exposure’s quadratic signal, in nm²-equivalent intensity. It stays fixed during differentiation and position fitting."],
  ["[data-mf-result=\"setting-backgroundMode\"]", "With fixed mode, b comes from the entered intensity. Nominal mode sets b from the signal-to-background ratio at the TCP origin."],
  ["[data-mf-result=\"setting-nominalSBR\"]", "Target ratio of total signal to total background at the TCP origin. It determines b only when the background convention is nominal."],
  ["[data-mf-result=\"setting-z\"]", "The physical model and position fit use x and y. This stored third coordinate is zero even when photon fractions are displayed in 3D."],
  ["[data-mf-result=\"setting-seed\"]", "Initializes a separate pseudorandom photon stream for each trial. Reusing the seed and experiment settings reproduces its count vector."],
  ["[data-mf-result=\"setting-trials\"]", "Number of independent count vectors requested for the ensemble. Each supplies one bounded position fit when the model permits localization."],
  ["[data-mf-result=\"setting-quality\"]", "Selects the grid, number of starting points and stopping tolerance for the likelihood search. Changing it can change the fit to the same counts."],
  ["[data-mf-result=\"edge-count\"]", "Counts fits with x or y at a search limit within numerical tolerance. A cluster there can make the imposed boundary visible in the fitted cloud."],
  ["[data-mf-result=\"edge-percent\"]", "Percentage of processed fits that reach a coordinate limit within numerical tolerance. It indicates how often the search boundary is active."],
  ["[data-mf-result=\"search-half-width\"]", "Distance in nm from the TCP origin to each side of the search square. Both fitted coordinates are restricted to the interval from −L/2 to +L/2."],
  ["[data-mf-result=\"fold-count\"]", "Counts fits close to the maximum-contrast ring whose photon allocation would favor still greater contrast. Proximity to the ring alone is insufficient."],
  ["[data-mf-result=\"fold-radius\"]", "For an outer-only TCP, this radius in nm gives the greatest photon-fraction contrast. A small radial shift here has no first-order effect on the fractions."],
  ["[data-mf-result=\"alias-position\"]", "Another position inside the search square predicts exactly the same photon fractions. Counts alone cannot distinguish it from the true emitter."],
  ["[data-mf-result=\"limited-fits\"]", "For these trials, the selected position lacked a converged local refinement. Their estimates still contribute to the displayed spread, bias and error."],
  ["[data-mf-result=\"run-sbr\"]", "Summed signal divided by summed background, evaluated at the TCP center and at the emitter. Positive signal with zero background gives ∞."],
  ["[data-mf-result=\"trial-fit-position\"]", "The x and y coordinates, in nm, that this search selected for the trial’s count vector within the allowed square."],
  ["[data-mf-result=\"trial-log-likelihood\"]", "Sum of count × log(predicted fraction) across exposures at the fitted position. A higher value fits these same counts better."],
  ["[data-mf-result=\"trial-stop-step\"]", "Spatial step threshold, in nm, used to stop local refinement of the likelihood. It describes the numerical search resolution."],
  ["[data-mf-result=\"trial-converged\"]", "Yes means a refinement at the selected candidate met its stopping criterion. Other positions can still fit the photons equally well."],
  ["[data-mf-result=\"trial-score-difference\"]", "Refined log likelihood minus standard log likelihood for the same photon counts. A positive difference favors the refined candidate."],
  ["[data-mf-result=\"trial-position-separation\"]", "Euclidean distance in nm between the two fitted positions for this trial. Nearby scores can still occur at widely separated positions."],
  ["[data-mf-result=\"trial-projection-loss\"]", "Length of the probability contrasts omitted by the plotted basis before camera projection. The likelihood fit still uses every exposure."]
];

// Update the individual values in place. A running fit can refresh the readouts
// while a pointer, keyboard focus or assistive technology is on one of them.
window.MinfluxResultReadout = (() => {
  'use strict';
  const value = (key, text) => ({key, text: String(text)});
  const name = (key, text) => ({key, text, isName: true});
  const textOf = items => items.map(item => typeof item === 'string' ? item : item.text).join('');

  function write(node, ...items) {
    let current = node.firstChild;
    for (const item of items) {
      const plain = typeof item === 'string';
      const attribute = item.isName ? 'mfResultName' : 'mfResult';
      const rightKind = plain ? current?.nodeType === 3 : current?.dataset?.[attribute] === item.key;
      if (!rightKind) {
        const fresh = plain ? document.createTextNode('') : document.createElement('span');
        if (!plain) fresh.dataset[attribute] = item.key;
        if (current) current.replaceWith(fresh); else node.append(fresh);
        current = fresh;
      }
      const text = plain ? item : item.text;
      if (current.textContent !== text) current.textContent = text;
      current = current.nextSibling;
    }
    while (current) {
      const next = current.nextSibling;
      current.remove();
      current = next;
    }
  }

  function coordinates(node, values, prefix, missing, format) {
    if (!values) { write(node, missing); return; }
    if (node.childElementCount !== values.length) {
      node.replaceChildren(...values.map((_, i) => {
        const tile = document.createElement('div');
        const label = document.createElement('span');
        label.textContent = prefix + ['x', 'y', 'z'][i] + ' (nm)';
        label.dataset.mfResultName = '#position-value strong';
        tile.append(label, document.createElement('strong'));
        return tile;
      }));
    }
    values.forEach((v, i) => {
      const field = node.children[i].lastElementChild, text = format(v);
      if (field.textContent !== text) field.textContent = text;
    });
  }

  function measure(row, values, missing, format) {
    const available = Boolean(values);
    const n = available ? values.length : 1;
    if (row.cells.length !== n + 1 || (!available && row.cells[1].colSpan !== 2)) {
      while (row.cells.length > 1) row.deleteCell(-1);
      for (let i = 0; i < n; i++) row.insertCell();
      if (!available) {
        row.cells[1].colSpan = 2;
        row.cells[1].className = 'measure-missing';
      }
    }
    for (let i = 0; i < n; i++) {
      const text = available ? format(values[i]) : missing;
      if (row.cells[i + 1].textContent !== text) row.cells[i + 1].textContent = text;
    }
  }

  function allocations(node, probabilities, total, trial, counts, format) {
    if (!probabilities) {
      write(node, value('allocation-undefined', 'Undefined: all model intensities vanish.'));
      return;
    }
    if (node.childElementCount !== probabilities.length) {
      node.replaceChildren(...probabilities.map((_, i) => {
        const row = document.createElement('div');
        row.className = 'prob-row';
        // Only a one-based exposure index is interpolated. Model values are text nodes.
        row.innerHTML = `<span data-mf-result-name="allocation-probability">Exposure ${i+1}</span><b data-mf-result="allocation-probability"></b><div class="bar"><i></i></div><small></small><small></small>`;
        return row;
      }));
    }
    probabilities.forEach((p, i) => {
      const row = node.children[i];
      const [, label, bar, expectation, observation] = row.children;
      const number = p.toFixed(5);
      if (label.textContent !== number) label.textContent = number;
      bar.firstElementChild.style.width = (p * 100) + '%';
      write(expectation, name('expected-count', 'E[n]'), ' = ', value('expected-count', format(total * p)));
      write(observation, name('allocation-trial', 'Trial'), ' ', value('allocation-trial', trial),
        ' ', name('observed-count', 'nᵢ'), ' = ', value('observed-count', counts?.[i] ?? '-'),
        ' · ', name('observed-fraction', 'nᵢ/N'), ' = ', value('observed-fraction', counts ? format(counts[i] / total) : '-'));
    });
  }

  function diagnosticRecord(node, record) {
    const parts = [];
    function fields(object, level, settings = false) {
      const indent = '  '.repeat(level);
      const entries = Object.entries(object).filter(([, v]) => v !== undefined);
      parts.push('{\n');
      entries.forEach(([key, v], i) => {
        if (key === 'settings' && !settings) {
          parts.push(indent + JSON.stringify(key) + ': ');
          fields(v, level + 1, true);
        } else {
          const kind = settings ? 'setting-' + key : key === 'status' ? 'bound-status' : 'diagnostic-' + key;
          const json = JSON.stringify(v, null, 2).replaceAll('\n', '\n' + indent);
          parts.push(indent, name(kind, JSON.stringify(key)), ': ', value(kind, json));
        }
        parts.push(i === entries.length - 1 ? '\n' : ',\n');
      });
      parts.push('  '.repeat(level - 1) + '}');
    }
    fields(record, 1);
    write(node, ...parts);
  }
  return {value, name, textOf, write, coordinates, measure, allocations, diagnosticRecord};
})();
