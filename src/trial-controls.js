/* Presentation state for the two linked trial clouds and their optional diagnostics. */
(function (root) {
  'use strict';
  const inspect = root.MinfluxInspection;
  const number = value => Number.isFinite(value) ? Number(value.toPrecision(6)).toString() : '-';
  const coordinate = point => point ? `(${point.map(number).join(', ')})` : '-';
  function attach(document, changed) {
    const get = id => document.getElementById(id);
    let context = null;
    let selected = null;
    let comparison = null, displayedComparison = null;
    let compareWhenReady = false;
    let comparisonError = '';

    function select(trial) {
      if (trial !== null && (!Number.isInteger(trial) || trial < 1 || trial > (context?.settings.trials || 0))) return;
      if (trial === selected) return;
      selected = trial;
      get('trial-number').value = selected ?? '';
      get('trial-number').setCustomValidity('');
      comparison = null;
      comparisonError = '';
      compareWhenReady = false;
      changed();
    }
    function invalidate(total) {
      context = null;
      if (selected > total) selected = null;
      comparison = null;
      comparisonError = '';
      compareWhenReady = false;
    }
    function restore(trial, compare) {
      selected = trial;
      get('trial-number').value = selected ?? '';
      get('trial-number').setCustomValidity('');
      comparison = null;
      comparisonError = '';
      compareWhenReady = Boolean(compare && trial);
    }
    function runComparison() {
      const counts = context?.observed[(selected || 1) - 1];
      if (!counts || !context.settings.L || context.error) return;
      if (!selected) select(1);
      try {
        comparison = inspect.compareFits(context.settings, selected, counts);
        comparisonError = '';
      } catch (error) { comparisonError = error.message; }
      compareWhenReady = false;
    }
    function renderComparison(counts) {
      get('compare-fits').disabled = !counts || !context.settings.L || Boolean(context.error);
      get('comparison-results').hidden = !comparison;
      get('comparison-status').textContent = comparisonError || (get('compare-fits').disabled ?
        context.error || (!context.settings.L ? 'Coincident probes provide no position fit.' : 'Waiting for a count vector.') : '');
      if (!comparison) return;
      const c = comparison;
      get('fit-caption').textContent = `Two searches for trial ${selected} using the same ${context.settings.N} detected photons`;
      if (displayedComparison !== c) {
        get('comparison-rows').innerHTML = [c.standard, c.refined].map(f =>
          `<tr><th scope="row" data-mf-result="setting-quality">${f.quality === 'standard' ? 'Standard' : 'Refined'} <small>${f.gridSize} × ${f.gridSize}</small></th><td data-mf-result="trial-fit-position">${coordinate(f.positionNm)}</td><td data-mf-result="trial-log-likelihood">${f.logLikelihood.toFixed(9)}</td><td data-mf-result="trial-stop-step">${number(f.stepToleranceNm)}</td><td data-mf-result="trial-converged">${f.converged ? 'Yes' : 'No'}</td></tr>`).join('');
        displayedComparison = c;
      }
      const readout = root.MinfluxResultReadout;
      readout.write(get('comparison-difference'), readout.name('trial-score-difference', 'Refined minus standard Δℓ'), ' = ',
        readout.value('trial-score-difference', number(c.logLikelihoodDifference)), '. ',
        readout.name('trial-position-separation', 'Position separation'), ' ',
        readout.value('trial-position-separation', number(c.separationNm) + ' nm'), '.');
      get('comparison-interpretation').textContent = `The per-photon scores ${c.scoresAgree ? 'agree within' : 'differ by more than'} the ${c.scoreTolerance} tie tolerance. The positions ${c.positionsAgree ? 'agree within' : 'differ by more than'} one diagonal standard stopping step (${number(c.positionToleranceNm)} nm). Each search gives a bounded numerical candidate.`;
    }
    function renderTable(id, counts) {
      const {settings, probabilities} = context;
      const basis = root.MinfluxRender.contrasts(settings.K, settings.geometry);
      const dimensions = settings.K - 1;
      const omitted = dimensions - basis.length;
      let projection;
      if (settings.K === 3) projection = 'The triangle shows both independent probability contrasts.';
      else if (omitted === 0) projection = 'The tetrahedron retains all three probability contrasts before projection onto the screen. Drag to rotate.';
      else projection = `The 3D view omits ${omitted} of ${dimensions} independent probability contrasts. The fit uses all ${settings.K} probabilities. Drag to rotate.`;
      get('projection-note').textContent = projection + ' Click a trial to link it to panel C.';
      get('full-vector-caption').textContent = `Model and trial ${id} · ${settings.N} photons`;
      const table = get('full-vector-rows');
      if (table.rows.length !== probabilities.length) {
        table.innerHTML = probabilities.map(() =>
          '<tr><th scope="row" data-mf-result-name="setting-geometry"></th><td data-mf-result="allocation-probability"></td><td data-mf-result="observed-count"></td><td data-mf-result="observed-fraction"></td></tr>'
        ).join('');
      }
      probabilities.forEach((p, i) => {
        const center = context.geometry.center && i === settings.K - 1, n = counts?.[i];
        const row = table.rows[i];
        [`q${i + 1}${center ? ' · center' : ''}`, Number.isFinite(p) ? p.toFixed(5) : '-', n ?? '-', n === undefined ? '-' : (n / settings.N).toFixed(5)]
          .forEach((value, column) => {
            const text = String(value);
            if (row.cells[column].textContent !== text) row.cells[column].textContent = text;
          });
      });
      function omittedLength(values) {
        if (!values || !values.every(Number.isFinite)) return '-';
        if (omitted === 0) return '0';
        const norm = inspect.projectionLoss(values, basis);
        return norm < 1e-13 ? '< 10⁻¹³' : number(norm);
      }
      get('projection-residual').textContent = `Omitted component length (probability units) · model ${omittedLength(probabilities)} · trial ${omittedLength(counts?.map(n => n / settings.N))}.`;
    }
    function render(next) {
      context = next;
      const id = selected || 1;
      const counts = next.observed[id - 1];
      const position = next.estimates[id - 1];
      const total = next.settings.trials;
      get('trial-number').max = total;
      if (document.activeElement !== get('trial-number')) get('trial-number').value = selected ?? '';
      get('trial-total').textContent = `of ${total}`;
      get('trial-prev').disabled = !selected || selected === 1;
      get('trial-next').disabled = selected === total;
      get('trial-clear').disabled = !selected;
      get('selected-legend').hidden = !(selected && counts);
      let description = 'Select a dot in B or C, or enter a trial number to follow the same observation in both panels.';
      if (selected && !counts) description = next.probabilities.every(Number.isFinite) ?
        `Trial ${id} is waiting for its count vector.` : `Trial ${id} is unavailable because the model probabilities are undefined.`;
      if (selected && counts) {
        const fit = position ? `${next.numerical ? 'Numerical estimate' : 'Local linear preview'} ${coordinate(position)} nm.` :
          'Position estimate unavailable.';
        description = `Trial ${id} · counts (${counts.join(', ')}). ${fit}`;
      }
      if (get('trial-summary').textContent !== description) get('trial-summary').textContent = description;
      renderTable(id, counts);
      if (compareWhenReady && counts) runComparison();
      renderComparison(counts);
    }

    const field = get('trial-number');
    function updateField(reportInvalid) {
      const trial = field.value === '' ? null : Number(field.value);
      if (trial === null || (Number.isInteger(trial) && trial >= 1 && trial <= context?.settings.trials)) {
        field.setCustomValidity(''); select(trial);
      } else {
        field.setCustomValidity(`Choose a trial between 1 and ${context?.settings.trials}.`);
        if (reportInvalid) field.reportValidity?.();
      }
    }
    field.addEventListener('input', () => updateField(false));
    field.addEventListener('change', () => updateField(true));
    get('trial-prev').addEventListener('click', () => select(selected - 1));
    get('trial-next').addEventListener('click', () => select((selected || 0) + 1));
    get('trial-clear').addEventListener('click', () => {select(null); get('trial-number').value = ''; get('trial-number').setCustomValidity('');});
    get('compare-fits').addEventListener('click', () => {runComparison(); changed();});
    return {select, invalidate, restore, render, get selected() {return selected;}, get comparison() {return comparison;}};
  }
  root.MinfluxTrialControls = {attach};
})(globalThis);
