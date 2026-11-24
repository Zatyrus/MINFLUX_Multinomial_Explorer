/* Application state, asynchronous fits and pointer controls. */
(function() {
  "use strict";
  const M = Minflux,
    G = MinfluxGeometry,
    R = MinfluxRender,
    D = MinfluxDisplay,
    E = MinfluxExport;
  const $ = id => document.getElementById(id);
  // Install faces once, never during slider input.
  $('live-fonts').textContent = Object.keys(D.fonts).map(D.fontCSS).join('');
  const reader = MinfluxReading.attach(document);
  document.body.dataset.view = 'home';
  const defaults = MinfluxSnapshot.defaults;
  let preferenceStorage;
  try { preferenceStorage = window.localStorage; } catch (_) { /* File and private modes may block storage. */ }
  const sections = MinfluxSections.attach(document, preferenceStorage);
  const trials = MinfluxTrialControls.attach(document, schedule);
  let state = {
      ...defaults
    },
    display = D.normalize(),
    exportOptions = {
      ...E.defaults
    };
  let experimentId = 0,
    result = null,
    fitLimits = null,
    frame = null,
    timer = null,
    worker = null,
    workerUrl = null,
    runningExperiment = null;
  let preview = null,
    previewExperiment = -1,
    workerUnavailable = false,
    drag = null,
    orbit = null,
    tab = "home",
    mode = "basic",
    pendingRestore = null,
    frozen = null;
  let warnings = [],
    calculationError = null;
  const rejectedFields = new Map();
  const format = x => !Number.isFinite(x) ? '-' : x !== 0 && (Math.abs(x) < .01 || Math.abs(x) >= 1e5) ? x
    .toExponential(3) : String(+x.toPrecision(5));
  const pair = v => v.map(format).join(' / ') + ' nm';

  const readout = window.MinfluxResultReadout;
  const resultValue = readout.value;
  const resultName = readout.name;
  // A warning remains plain text in exported records. Mark its numerical values
  // in the live message without parsing or rewriting the human-readable copy.
  const warningValues = new Map();
  function numericalWarning(...items) {
    const text = readout.textOf(items);
    warningValues.set(text, items);
    return text;
  }
  function showCoordinates(id, values, prefix, missing = 'Computing…') {
    readout.coordinates($(id), values, prefix, missing, format);
  }
  function showMeasure(id, values, missing = 'Computing…') {
    readout.measure($(id), values, missing, format);
  }

  function showWarnings(messages, primaryCount, errorCount, checking) {
    const level = errorCount ? 'error' : messages.length ? 'warning' : checking ? 'pending' : 'clear';
    const section = $('model-check');
    $('model-warnings').dataset.level = level;
    section.setAttribute('data-level', level === 'clear' ? 'ok' : level);
    const fitUnavailable = Boolean(calculationError) || state.L === 0;
    const calc = $('calculation-check');
    const calcLevel = calculationError ? 'error' : fitUnavailable ? 'warning' : checking ? 'pending' : 'ok';
    const calcLabel = fitUnavailable ? 'Fit unavailable' : !result ? 'Pending' :
      result.done ? 'Complete' : 'Fitting ' + result.estimates.length + '/' + state.trials;
    calc.dataset.level = calcLevel;
    $('calculation-value').textContent = calcLabel;
    const label = errorCount ? (messages.length > errorCount ? 'Error + warnings' : errorCount === 1 ? 'Error' : errorCount + ' errors') :
      messages.length ? messages.length + (messages.length === 1 ? ' warning' : ' warnings') :
      checking ? 'Checking' : 'Clear';
    $('warning-count').textContent = label;
    const main = messages[0] || (checking ? 'Checking numerical fits…' : 'No active warnings or errors.');
    readout.write($('warning'), ...(warningValues.get(main) || [main]));
    const second = primaryCount > 1 ? messages[1] : '';
    $('warning-secondary').hidden = !second;
    readout.write($('warning-secondary'), ...(warningValues.get(second) || [second]));
    const more = messages.slice(Math.max(1, primaryCount));
    $('other-warnings').hidden = more.length === 0;
    $('other-warning-count').textContent = more.length === 1 ? '1 more warning' : more.length + ' more warnings';
    readout.write($('other-warning-text'), ...more.flatMap((message, i) => [
      ...(i ? ['\n\n'] : []), ...(warningValues.get(message) || [message])
    ]));
    // Progressive worker batches change counts frequently. Announce a settled
    // result once, and let the live visual readout update between batches.
    const announcement = checking && !errorCount ? 'Checking numerical fits.' :
      [label + '.', main, second, ...more].filter(Boolean).join(' ');
    if ($('warning-announcement').textContent !== announcement)
      $('warning-announcement').textContent = announcement;
  }

  function schedule() {
    if (frame === null) frame = requestAnimationFrame(render);
  }

  function syncControls() {
    // This routine restores all field values to the applied configuration.
    for (const key of rejectedFields.keys()) $(key).setCustomValidity('');
    rejectedFields.clear();
    for (const key of ['N', 'L', 'b', 'x', 'y', 'z', 'seed', 'trials', 'quality', 'backgroundMode',
        'nominalSBR'
      ]) $(key).value = String(state[key]);
    $('geometry-select').value = state.geometry;
    $('L-number').value = state.L;
    for (const key of ['x', 'y', 'z']) {
      $(key).min = -state.L / 2;
      $(key).max = state.L / 2;
    }
    $('N-value').textContent = state.N;
    $('L-value').textContent = format(state.L) + ' nm';
    $('b-value').textContent = format(state.b);
    $('b').disabled = state.backgroundMode === 'nominal';
    $('nominalSBR').disabled = state.backgroundMode !== 'nominal';
    const d = M.definition(state).d;
    $('z-control').hidden = d !== 3;
    $('simplex').setAttribute('data-orbitable', String(state.K > 3));
    $('simplex').setAttribute('viewBox', state.K > 4 ? '0 7 356 326' : '0 6 395 328');
    for (const [key, value] of Object.entries(display)) {
      const el = $('display-' + key);
      if (!el) continue;
      if (key === 'theme') el.checked = value === 'dark';
      else if (typeof value === 'boolean') el.checked = value;
      else if (key !== 'colors') el.value = value;
    }
    const colors = D.resolve(display).palette;
    for (const key of ['truth', 'trials', 'model', 'bound', 'mean']) $('color-' + key).value = colors[key];
    $('font-value').textContent = display.fontSize;
    for (const key of ['yaw', 'pitch']) $('display-' + key).disabled = state.K === 3;
    $('display-theme').setAttribute('aria-checked', String(display.theme === 'dark'));
    $('display-colorblind').setAttribute('aria-checked', String(display.colorblind));
    document.body.dataset.theme = display.theme;
    document.documentElement.dataset.familyDark = String(display.theme === 'dark');
    document.documentElement.dataset.familyCb = String(display.colorblind);
    document.body.dataset.colorblind = String(display.colorblind);
    document.documentElement?.setAttribute('data-theme', display.theme);
    for (const key of ['truth', 'trials', 'model', 'bound', 'mean'])
      document.body.style.setProperty('--plot-' + key, colors[key]);
    window.MFInterface?.syncRanges();
  }

  function update(patch) {
    const next = {
        ...state,
        ...patch
      },
      g = G.definition(next.geometry);
    next.K = g.K;
    for (const key of ['x', 'y', 'z']) next[key] = M.clamp(next[key], -next.L / 2, next.L / 2);
    if (g.d === 2) next.z = 0;
    if (next.backgroundMode === 'nominal') next.b = M.background(next);
    state = MinfluxSnapshot.settings(next, true);
    trials.invalidate(state.trials);
    experimentId++;
    result = null;
    fitLimits = null;
    calculationError = null;
    runningExperiment = null;
    clearTimeout(timer);
    if (worker) {
      worker.terminate();
      worker = null;
    }
    showMeasure('empirical', null);
    showMeasure('bias', null);
    $('bias-note').textContent = '';
    syncControls();
    schedule();
  }

  function accept(id, data) {
    if (id !== experimentId) return;
    result = data;
    fitLimits = MinfluxInspection.fitLimits(state, data);
    schedule();
  }

  function startSimulation(id, snapshot) {
    if (id !== experimentId || runningExperiment === id || snapshot.L === 0) return;
    runningExperiment = id;
    const fallback = () => {
      workerUnavailable = true;
      MinfluxSimulation.run(snapshot, data => accept(id, data), () => id !== experimentId, 4).catch(error =>
        showError(id, error));
    };
    if (!workerUnavailable && typeof Worker !== 'undefined') {
      try {
        if (!workerUrl) workerUrl = URL.createObjectURL(new Blob([[installMultinomialGeometry, installMultinomialLinear, installMultinomialModel, installMultinomialSimulation]
          .map(initialize => '(' + initialize.toString() + ')();').join('\n') +
          '\nself.onmessage=e=>{const {id,settings}=e.data;MinfluxSimulation.run(settings,data=>self.postMessage({id,data})).catch(error=>self.postMessage({id,error:error.message}));};'
        ], {
          type: 'text/javascript'
        }));
        const activeWorker = new Worker(workerUrl);
        worker = activeWorker;
        worker.onmessage = event => {
          if (worker !== activeWorker || id !== experimentId) return;
          if (event.data.error) {
            showError(event.data.id, new Error(event.data.error));
            if (event.data.id === experimentId && worker) { worker.terminate(); worker = null; }
          }
          else accept(event.data.id, event.data.data);
          if (event.data.data?.done && id === experimentId && worker) {
            worker.terminate();
            worker = null;
          }
        };
        worker.onerror = () => {
          if (worker !== activeWorker || id !== experimentId) return;
          activeWorker.terminate();
          worker = null;
          fallback();
        };
        worker.postMessage({
          id,
          settings: snapshot
        });
      } catch (_) {
        fallback();
      }
    } else fallback();
  }

  function showError(id, error) {
    if (id !== experimentId) return;
    calculationError = error.message;
    result = null;
    schedule();
  }

  let homeDisplayKey = '';
  const homePositions = globalThis.MinfluxHomeExample;
  const homeCounts = M.counts(defaults, homePositions.length);
  const homeSummary = M.summarize(homePositions, defaults);
  const homeInfo = M.information(defaults);
  $('home-counts').textContent = new Intl.ListFormat('en').format(homeCounts[0].map(String));
  $('home-sample').textContent = `${homePositions.length} trials of ${defaults.N} detected photons across ${defaults.K} exposures`;
  function renderHome() {
    const view = {theme:display.theme, colorblind:display.colorblind, selectedTrial:1, yAxisLabelX:47};
    const key = JSON.stringify(view);
    if (key === homeDisplayKey) return;
    homeDisplayKey = key;
    $('home-geometry').innerHTML = R.geometry(defaults, {...view, exposureLabelFont:E.defaultLabelFont});
    $('home-simplex').innerHTML = R.simplex(defaults, homeCounts, false, {...view, simplexTitleY:339});
    $('home-localization').innerHTML = R.localization(defaults, homePositions, homeInfo, false, homeSummary, view);
  }
  function render() {
    frame = null;
    renderHome();
    const g = M.definition(state),
      r = M.position(state),
      info = M.information(state);
    const p = M.probabilities(r, state.L, state.K, state.b, state.geometry),
      defined = p.every(Number.isFinite);
    if (previewExperiment !== experimentId) {
      const observed = defined ? M.counts(state, Math.min(M.previewLimit, state.trials)) : [];
      preview = {
        observed,
        estimates: state.L > 0 ? M.linearPreview(state, observed) : []
      };
      previewExperiment = experimentId;
    }
    const observed = result?.observed || preview.observed,
      estimates = calculationError ? [] : result?.estimates || preview.estimates,
      summary = result?.summary;
    const view = {
      ...D.resolve(display),
      interactive: true,
      selectedTrial: trials.selected,
      geometryExtent: drag?.type === 'resize' ? drag.extent : null
    };
    $('geometry').innerHTML = R.geometry(state, view);
    $('simplex').innerHTML = R.simplex(state, observed, !result, view);
    $('localization').innerHTML = R.localization(state, estimates, info, !result, summary, view);
    trials.render({settings:state, geometry:g, probabilities:p, observed, estimates, numerical:Boolean(result), error:calculationError});
    showCoordinates('position-value', r, '');
    showMeasure('crb', info.cov?.map((row,i) => Math.sqrt(row[i])), 'Omitted');
    $('crb-state').textContent = info.status;
    const signal = M.probes(state.L, state.K, state.geometry).reduce((sum, q) => sum + q.reduce((t, v, a) =>
      t + (r[a] - v) ** 2, 0), 0);
    const center = M.probes(state.L, state.K, state.geometry).reduce((sum, q) => sum + q.reduce((t, v) =>
      t + v * v, 0), 0);
    const sbr = state.b > 0 ? format(signal / (state.K * state.b)) : signal > 0 ? '∞' : 'undefined';
    const centerSbr = state.b > 0 ? format(center / (state.K * state.b)) : center > 0 ? '∞' : 'undefined';
    $('model-settings').textContent = g.label.replace(/(\d+) exposures$/, 'K=$1');
    $('run-photons').textContent = String(state.N);
    $('run-diameter').textContent = format(state.L) + ' nm';
    $('run-background').textContent = format(state.b) + ' nm²-equivalent';
    $('run-sbr').textContent = centerSbr + ' / ' + sbr;
    $('preview-legend').hidden = Boolean(result) || !estimates.length;
    $('geometry-caption').textContent = 'Drag the emitter to move it or an outer ring to resize the TCP. The dashed circle has radius L/2.';
    $('local-caption').textContent = !info.cov ? 'CRB omitted. ' + info.status + '.' :
      'The axes have equal scales in nanometers. Change the field of view under Display options. The CRB contours show principal standard-deviation scales.';
    const allocationTrial = trials.selected || 1;
    const allocationCounts = observed[allocationTrial - 1];
    readout.write($('allocation-key'), resultName('allocation-probability', 'Model pᵢ'), ' and ', resultName('expected-count', 'expected Npᵢ'), ', with ', resultName('observed-count', 'observed counts'), ' and ', resultName('observed-fraction', 'fractions'), ' for ', resultName('allocation-trial', 'trial'), ' ',
      resultValue('allocation-trial', allocationTrial), '.');
    readout.allocations($('probabilities'), defined ? p : null, state.N, allocationTrial, allocationCounts, format);
    warningValues.clear();
    warnings = [];
    if (!info.cov && state.L > 0) warnings.push(info.status + '. Ordinary CRB contours and linear preview omitted.');
    if (!g.center && state.L > 0) {
      const alias = M.alias(r, state.L, state.b);
      if (alias && alias.every(v => Math.abs(v) <= state.L / 2) && Math.hypot(...alias.map((v, a) => v - r[
          a])) > Math.max(1e-12, state.L * 1e-6)) warnings.push(
        numericalWarning(resultName('alias-position', 'Global radial ambiguity'), ': ', resultValue('alias-position', '(' + alias.map(format).join(', ') + ') nm'),
          ' has identical p. A local CRB does not distinguish the branches.')
      );
    }
    if (state.L === 0) {
      showMeasure('empirical', null, 'Unavailable');
      showMeasure('bias', null, 'Unavailable');
      $('empirical-note').textContent = 'No position fit';
      $('bias-note').textContent = '';
      $('estimate-tag').textContent = 'Non-identifiable';
      $('status').textContent = defined ? 'Uniform allocations; no position fit' :
        'Zero intensity: positive N cannot be acquired';
      if (!defined) warnings.unshift('No photons can be sampled. At L = 0 with zero background, all intensities are zero.');
      else warnings.unshift('All excitation minima coincide at L = 0. Photon counts carry no position information.');
    } else if (calculationError) {
      showMeasure('empirical', null, 'Unavailable');
      showMeasure('bias', null, 'Unavailable');
      $('empirical-note').textContent = 'No numerical position estimates';
      $('bias-note').textContent = '';
      $('estimate-tag').textContent = 'Fit unavailable';
      $('status').textContent = 'Position fit unavailable';
      warnings.unshift(calculationError);
    } else if (!result) {
      $('estimate-tag').textContent = 'Linear preview';
      $('empirical-note').textContent = 'Numerical position fits pending';
      $('status').textContent = `Live model + ${observed.length} allocations · numerical MLE pending`;
      clearTimeout(timer);
      const id = experimentId,
        snapshot = {
          ...state
        };
      timer = setTimeout(() => startSimulation(id, snapshot), 120);
    } else {
      $('estimate-tag').textContent = result.done ? 'Numerical MLE' : 'Partial MLE';
      showMeasure('empirical', summary?.sd);
      showMeasure('bias', summary?.bias);
      if (summary) {
        readout.write($('bias-note'), resultName('mean-se', 'Mean SE (x/y)'), ' ',
          resultValue('mean-se', summary.meanSE.map(v => format(+v.toPrecision(4))).join(' / ') + '\u00a0nm'));
        readout.write($('empirical-note'), resultValue('fit-count', estimates.length), ' ', resultName('fit-count', 'fits'), ' · ', resultName('radial-rmse', 'radial RMSE'), ' ',
          resultValue('radial-rmse', format(summary.rmse) + ' nm'));
      } else {
        $('bias-note').textContent = '';
        $('empirical-note').textContent = 'Waiting for a second fit';
      }
      $('status').textContent =
        `${result.done?'Complete':'Progressive MLE'} · ${estimates.length}/${state.trials} fitted trials`;
      if (result.limited) warnings.push(
        numericalWarning(resultValue('limited-fits', result.limited), ' ', resultName('limited-fits', 'candidates lacked a converged refinement'), '; results retained and flagged.'));
    }
    if (info.cov && Math.max(...info.cov.map((row, i) => Math.sqrt(row[i]))) > state.L / 2) warnings.push(
      'Analytical uncertainty exceeds the search half-width; bounded-fit spread can be dominated by the imposed domain.'
    );
    if (state.N < 20) warnings.push(
      'Low N can produce biased, discrete or multimodal estimates. Covariance contours do not imply Gaussianity.'
    );
    if (g.d === 3) warnings.push(
      '3D science extension: isotropic quadratic minima; no calibrated axial optical response or finite beam width.'
    );
    const limits = [];
    if (result && fitLimits.edgeCount) {
      const percent = +(100 * fitLimits.edgeCount / estimates.length).toFixed(1);
      limits.push(numericalWarning(resultValue('edge-count', fitLimits.edgeCount), '/', resultValue('fit-count', estimates.length),
        ' ', resultName('fit-count', 'fits'), ' (', resultValue('edge-percent', percent + '%'), ') ', resultName('edge-count|edge-percent', 'at a square edge'), '. The ', resultName('search-half-width', 'likelihood search limits'), ' x and y to ',
        resultValue('search-half-width', '±' + format(fitLimits.halfWidth) + ' nm'), ' (L/2).'));
    }
    if (result && fitLimits.radialCount) {
      limits.push(numericalWarning(resultValue('fold-count', fitLimits.radialCount), '/', resultValue('fit-count', estimates.length),
        ' ', resultName('fold-count', 'fits near'), ' ', resultName('fold-radius', 'r'), ' = ', resultValue('fold-radius', format(+fitLimits.radius.toPrecision(4)) + ' nm'),
        '. These photon counts favor more contrast than this ring can produce.'));
    }
    warnings.unshift(...limits);
    const fieldErrors = [...rejectedFields.values()].map(items => numericalWarning(...items));
    const currentMessages = [...fieldErrors, ...warnings];
    showWarnings(currentMessages, Math.min(2, fieldErrors.length + limits.length),
      fieldErrors.length + Number(Boolean(calculationError) || !defined),
      !calculationError && state.L > 0 && !result?.done);
    const cm = M.covarianceMetrics(info.cov);
    readout.write($('inspection'), ...(cm ? [
      resultName('rms-bound', 'Mean CRB localization SD'), ' ', resultValue('rms-bound', format(cm.meanSD) + ' nm'), '; ', resultName('principal-bounds', 'principal SD bounds'), ' ',
      resultValue('principal-bounds', pair(cm.principalSD)), '; ', resultName('isotropy', 'directional isotropy'), ' ', resultValue('isotropy', format(cm.isotropy)), '. '
    ] : ['CRB unavailable. ']), ...(summary ? [
      resultName('fit-mean', 'MLE mean'), ' ', resultValue('fit-mean', pair(summary.mean)), '; ', resultName('fit-covariance', 'covariance nm²'), ' ',
      resultValue('fit-covariance', JSON.stringify(summary.cov)), '; ', resultName('radial-mse', 'radial MSE'), ' ', resultValue('radial-mse', format(summary.rmse**2) + ' nm²'), '.'
    ] : ['MLE statistics pending or unavailable.']));
    readout.diagnosticRecord($('diagnostics'), {
      settings: state,
      p,
      J: M.jacobian(r, state.L, state.K, state.b, state.geometry),
      ...info
    });
    $('run-seed').textContent = String(state.seed);
    $('fit-stage-label').textContent = calculationError || state.L === 0 ? 'Unavailable' : result?.done ? 'Complete' : result ? 'Partial fits' : 'Preview';
    if (pendingRestore === experimentId && (result?.done || calculationError || state.L === 0)) {
      pendingRestore = null;
      if (tab === 'export') freezeExport();
      const message = calculationError || state.L === 0 ? 'Snapshot loaded; position fit unavailable for this configuration.' : 'Snapshot loaded; seeded calculations reproduced.';
      $('export-action-status').textContent = message;
    }
    if (tab === 'export' && frozen) updateExportSummary();
  }
  const numeric = ['N', 'L', 'b', 'x', 'y', 'z', 'seed', 'trials', 'nominalSBR'];
  const fieldNames = {'L-number':'TCP diameter', nominalSBR:'Nominal SBR(0)', seed:'Seed', trials:'Monte Carlo trials', x:'Emitter x', y:'Emitter y'};
  for (const id of [...numeric, 'L-number', 'quality', 'backgroundMode']) $(id).addEventListener('input', () => {
    const key = id === 'L-number' ? 'L' : id;
    const input = $(id);
    try {
      if (input.value === '') throw new Error('Enter a value.');
      const value = numeric.includes(key) ? Number(input.value) : input.value;
      const patch = {
        [key]: value
      };
      if (key === 'backgroundMode' && value === 'fixed') patch.b = M.clamp(state.b, 0, 1600);
      update(patch);
    } catch (error) {
      const name = fieldNames[id] || key;
      const unit = ['L','x','y','z'].includes(key) ? ' nm' : '';
      const range = key === 'trials' ? ' Enter a whole number from 2 to 10,000.' : input.min && input.max ? ` Use a value from ${input.min} to ${input.max}${unit}.` : '';
      const message = [`${name} was not applied.${range || ' ' + error.message} The experiment still uses `,
        resultValue('setting-' + key, String(state[key]) + unit), '.'];
      input.setCustomValidity(readout.textOf(message));
      rejectedFields.set(id, message);
      schedule();
    }
  });
  $('geometry-select').addEventListener('input', () => {
    const geometry = $('geometry-select').value;
    if (display.yaw === D.initialYaw(state.K) && display.pitch === D.defaults.pitch)
      display = D.normalize({...display, yaw:D.initialYaw(G.definition(geometry).K)});
    update({geometry});
  });
  $('center').addEventListener('click', () => update({
    x: 0,
    y: 0,
    z: 0
  }));
  $('reset-tcp').addEventListener('click', () => {
    const geometry = state.geometry;
    display = D.normalize({...D.defaults, yaw:D.initialYaw(state.K), theme:display.theme, colorblind:display.colorblind});
    exportOptions = {...E.defaults};
    frozen = null;
    pendingRestore = null;
    trials.restore(null, false);
    update({...defaults, geometry});
    for (const key of [...numeric,'quality','backgroundMode','L-number']) $(key).setCustomValidity('');
    syncExport();
    setView('basic');
  });
  $('resample').addEventListener('click', () => update({
    seed: (state.seed + 1) >>> 0
  }));

  function applyDisplay(next) {
    display = D.normalize(next);
    syncControls();
    schedule();
    if (frozen && tab === 'export') composeFrozen();
  }
  for (const key of ['theme', 'style', 'fontFamily', 'fontSize', 'lineWidth', 'grid', 'positionScale', 'colorblind', 'yaw',
      'pitch'
    ]) $(
    'display-' + key).addEventListener('input', () => {
    const el = $('display-' + key),
      value = key === 'theme' ? (el.checked ? 'dark' : 'light') : ['grid', 'colorblind'].includes(key) ?
      el.checked : ['fontSize', 'lineWidth', 'yaw',
        'pitch'
      ].includes(key) ? Number(el.value) : el.value;
    const next = {
      ...display,
      [key]: value
    };
    if (key === 'style' && value === 'matplotlib') Object.assign(next, {
      fontFamily: 'DejaVu Sans',
      grid: false,
      lineWidth: 1
    });
    applyDisplay(next);
  });
  for (const key of ['truth', 'trials', 'model', 'bound', 'mean']) $('color-' + key).addEventListener(
    'input', () => applyDisplay({
      ...display,
      colors: {
        ...display.colors,
        [key]: $('color-' + key).value
      }
    }));
  $('reset-display').addEventListener('click', () => applyDisplay({...D.defaults, yaw:D.initialYaw(state.K), theme:display.theme, colorblind:display.colorblind}));
  const viewNames = ['home','basic','advanced','help','experiments','science','export'];
  function setView(name, fromHistory = false) {
    const previous = tab;
    const hadFocus = document.activeElement && document.activeElement !== document.body;
    tab = name;
    const exploring = ['basic','advanced'].includes(name);
    if (exploring) mode = name;
    const hash = window.location.hash;
    const atView = hash === '#' + name || (!hash && name === 'home') ||
      (hash === '#explore' && exploring && previous === name);
    if (!fromHistory && !atView) {
      // Fragment-only URLs also work in the extracted file:// application.
      try { window.history.pushState({minfluxMode:mode}, '', '#' + name); }
      catch (_) { window.location.hash = name; }
    }
    const reading = ['help','experiments','science'].includes(name);
    for (const key of ['explore','export','help','experiments','science']) {
      const active = key === 'explore' ? exploring : key === name;
      $('tab-' + key).classList.toggle('active', active);
      $('tab-' + key).setAttribute('aria-pressed', String(active));
    }
    for (const key of ['basic','advanced']) {
      $('tab-' + key).classList.toggle('active', mode === key);
      $('tab-' + key).setAttribute('aria-pressed', String(mode === key));
    }
    for (const key of ['home','export','help','experiments','science']) $(key).hidden = key !== name;
    $('app-header').hidden = name === 'home';
    $('app-navigation').hidden = name === 'home';
    $('explorer').hidden = !exploring;
    document.body.dataset.view = name;
    document.documentElement.dataset.view = name === 'home' ? 'home' : reading ? 'docs' : 'app';
    $('left-sidebar').hidden = reading || name === 'home';
    $('experiment-settings').hidden = !exploring;
    $('experiment-actions').hidden = !exploring;
    $('mode-switch').hidden = !exploring;
    $('export-settings').hidden = name !== 'export';
    $('readout-sidebar').hidden = !exploring;
    $('readout-diagnostics').hidden = name !== 'advanced';
    $('advanced').hidden = name !== 'advanced';
    $('fit-comparison').hidden = name !== 'advanced';
    reader.enter(reading ? name : null);
    document.title = name[0].toUpperCase() + name.slice(1) + ' · MINFLUX Multinomial Explorer';
    if (!fromHistory && (previous !== name || !atView) && !(exploring && ['basic','advanced'].includes(previous))) window.scrollTo?.({top:0, behavior:'auto'});
    if (name === 'export') {
      if (previous !== 'export') $('export-action-status').textContent = '';
      freezeExport();
    }
    if (hadFocus && previous !== name && (previous === 'home' || name === 'home')) {
      const target = name === 'home' ? 'home-title' : exploring ? 'tab-explore' : 'tab-' + name;
      $(target).focus({preventScroll:true});
    }
    if (exploring) scheduleReadoutLayout();
    schedule();
  }
  function restoreRoute(initial = false) {
    if (location.hash === '#instructions') {
      try { history.replaceState(history.state, '', '#experiments'); }
      catch (_) { location.replace('#experiments'); return; }
    }
    const fragment = window.location.hash.slice(1);
    let name = viewNames.includes(fragment) ? fragment : 'home';
    const anchor = fragment && !viewNames.includes(fragment) ? $(fragment) : null;
    const article = anchor?.closest?.('.help');
    if (article) name = article.id;
    const remembered = window.history.state?.minfluxMode;
    if (remembered === 'basic' || remembered === 'advanced') mode = remembered;
    if (fragment === 'explore') name = mode;
    if (initial || name !== tab) {
      setView(name, true);
      if (article) anchor.scrollIntoView({block:'start'});
    }
    // Native Science section/equation links create their own history entries.
    if (window.history.state?.minfluxMode !== mode) {
      try { window.history.replaceState({...window.history.state, minfluxMode:mode}, ''); }
      catch (_) { /* View navigation still works with plain fragments. */ }
    }
  }
  window.addEventListener('popstate', () => restoreRoute());
  window.addEventListener('hashchange', () => restoreRoute());

  let readoutLayoutFrame = null;
  const compactReadout = window.matchMedia?.('(max-width:1279px)');
  function placeWarnings() {
    const card = $('model-warnings');
    const parent = compactReadout.matches ? $('compact-warnings') : $('readout-sidebar');
    if (card.parentElement !== parent) {
      const focus = card.contains(document.activeElement) ? document.activeElement : null;
      parent.prepend(card);
      focus?.focus({preventScroll:true});
    }
    scheduleReadoutLayout();
  }
  function scheduleReadoutLayout() {
    if (!window.ResizeObserver || readoutLayoutFrame !== null || $('readout-sidebar').hidden) return;
    readoutLayoutFrame = requestAnimationFrame(() => {
      readoutLayoutFrame = null;
      const rail = $('readout-sidebar');
      if (rail.hidden) return;
      if (compactReadout?.matches) {
        const height = Math.ceil($('compact-warnings').getBoundingClientRect().height);
        document.documentElement.style.setProperty('--warning-space', height + 'px');
      } else {
        const top = Math.max(12, Math.ceil(rail.getBoundingClientRect().top));
        rail.style.setProperty('--readout-top', top + 'px');
      }
    });
  }
  if (compactReadout) {
    placeWarnings();
    compactReadout.addEventListener('change', placeWarnings);
  }
  if (window.ResizeObserver) {
    const layoutObserver = new ResizeObserver(scheduleReadoutLayout);
    for (const id of ['model-warnings','home-link']) layoutObserver.observe($(id));
    window.addEventListener('resize', scheduleReadoutLayout);
    window.addEventListener('scroll', () => { if (!compactReadout?.matches) scheduleReadoutLayout(); }, {passive:true});
  }
  for (const name of ['basic','advanced','export','help','experiments','science'])
    $('tab-' + name).addEventListener('click', () => setView(name));
  $('tab-explore').addEventListener('click', () => setView(mode));
  $('home-link').addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); setView('home'); window.scrollTo?.({top:0});
  });
  $('start-exploring').addEventListener('click', () => setView(mode));
  $('home-experiments').addEventListener('click', () => setView('experiments'));
  $('home-science').addEventListener('click', () => setView('science'));

  function pointerSvg(event, element) {
    // The chart's screen transform includes the responsive viewBox and its letterboxing.
    const matrix = element.getScreenCTM();
    return [(event.clientX - matrix.e) / matrix.a, (event.clientY - matrix.f) / matrix.d];
  }

  function physical(point, f) {
    const u = (point[0] - R.origin[0]) / f.scale,
      v = (R.origin[1] - point[1]) / f.scale;
    if (f.d === 2) return [u, v];
    const [a, b] = f.basis, remaining = v - b[2] * state.z, det = a[0] * b[1] - a[1] * b[0];
    return [(u * b[1] - a[1] * remaining) / det, (a[0] * remaining - u * b[0]) / det];
  }
  const geo = $('geometry');

  function moveEmitter(event) {
    if (!drag) return;
    const point = pointerSvg(event, geo),
      r = physical(point, drag.frame);
    if (drag.type === 'resize') {
      const delta = Math.hypot(...r) - drag.startRadius;
      if (delta === 0) return;
      const length = Math.round((drag.startL + 2 * delta) * 100) / 100;
      if (length !== state.L) update({L:M.clamp(length, 0, 300)});
    } else {
      const x = Math.round((r[0] + drag.offset[0]) * 10) / 10;
      const y = Math.round((r[1] + drag.offset[1]) * 10) / 10;
      if (x !== state.x || y !== state.y) update({x,y});
    }
  }
  geo.addEventListener('pointerdown', event => {
    if (event.button !== 0 || drag) return;
    const f = R.frame(state, [], null, null, display),
      p = pointerSvg(event, geo),
      g = M.definition(state);
    const q = M.probes(state.L, state.K, state.geometry);
    const onEmitter = Math.hypot(...f.xy(M.position(state)).map((v,a) => v-p[a])) <= 11;
    const onVertex = !onEmitter && g.d === 2 && q.slice(0, g.center ? -1 : undefined).some(r => Math.hypot(
      ...f.xy(r).map((v, a) => v - p[a])) <= 15);
    if (Math.hypot(p[0] - R.origin[0], p[1] - R.origin[1]) > 170) return;
    event.preventDefault();
    drag = {
      pointerId: event.pointerId,
      type: onVertex ? 'resize' : 'emitter',
      frame: f,
      extent: f.extent,
      startL: state.L,
      offset: onEmitter ? M.position(state).map((v,i) => v-physical(p,f)[i]) : [0,0],
      startRadius: Math.hypot(...physical(p, f))
    };
    geo.setAttribute('data-dragging','true');
    geo.setPointerCapture(event.pointerId);
    geo.focus();
    if (!onEmitter && !onVertex) moveEmitter(event);
  });
  geo.addEventListener('pointermove', event => {
    if (drag?.pointerId === event.pointerId) moveEmitter(event);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) geo.addEventListener(type,
    event => {
      if (drag?.pointerId !== event.pointerId) return;
      const id = drag.pointerId;
      drag = null;
      geo.setAttribute('data-dragging','false');
      if (geo.hasPointerCapture(id)) geo.releasePointerCapture(id);
      schedule();
    });
  geo.addEventListener('keydown', event => {
    const delta = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1]
    } [event.key];
    if (delta) {
      event.preventDefault();
      const step = event.shiftKey ? 10 : 1;
      update({
        x: state.x + step * delta[0],
        y: state.y + step * delta[1]
      });
    }
  });
  function pickTrial(event, id, element) {
    if (previewExperiment !== experimentId) return;
    let positions;
    if (id === 'simplex') {
      const project = R.probabilityProjector(state.K, display, state.geometry);
      positions = (result?.observed || preview.observed).map(row => project(row.map(n => n / state.N)));
    } else {
      const estimates = calculationError ? [] : result?.estimates || preview.estimates;
      const frame = R.localizationFrame(state, estimates, M.information(state), result?.summary, display);
      positions = estimates.map(frame.xy);
    }
    const scale = element.getScreenCTM().a;
    const selected = MinfluxInspection.nearestTrial(pointerSvg(event, element), positions, 8 / scale);
    if (selected !== null) {
      trials.select(selected);
      sections.apply({'trial-inspector':true});
    }
  }
  for (const id of ['simplex', 'localization']) {
    const el = $(id);
    el.addEventListener('pointerdown', event => {
      if (event.button !== 0 || orbit) return;
      const canOrbit = id === 'simplex' ? state.K > 3 : M.definition(state).d === 3;
      if (canOrbit) event.preventDefault();
      orbit = {id, pointerId:event.pointerId, x:event.clientX, y:event.clientY,
        yaw:display.yaw, pitch:display.pitch, canOrbit, moved:false, experimentId};
      el.setPointerCapture(event.pointerId);
    });
    el.addEventListener('pointermove', event => {
      if (orbit?.id !== id || orbit.pointerId !== event.pointerId) return;
      const dx = event.clientX - orbit.x, dy = event.clientY - orbit.y;
      orbit.moved ||= Math.hypot(dx, dy) > 4;
      if (!orbit.moved || !orbit.canOrbit || orbit.experimentId !== experimentId) return;
      el.setAttribute('data-dragging','true');
      applyDisplay({...display, yaw:((orbit.yaw + dx * .5 + 540) % 360) - 180,
        pitch:M.clamp(orbit.pitch - dy * .3, 10, 80)});
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, event => {
      if (orbit?.id !== id || orbit.pointerId !== event.pointerId) return;
      const tap = type === 'pointerup' && !orbit.moved && orbit.experimentId === experimentId &&
        Math.hypot(event.clientX - orbit.x, event.clientY - orbit.y) <= 4;
      orbit = null;
      el.setAttribute('data-dragging','false');
      if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId);
      if (tap) pickTrial(event, id, el);
    });
  }

  function numericalState() {
    if (calculationError) return 'unavailable: ' + calculationError;
    if (state.L === 0) return 'unavailable: coincident probes';
    if (!result) return 'linear preview; MLE pending';
    return result.done ? 'complete' : 'partial';
  }

  function exportRecord() {
    if (frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
      render();
    }
    return structuredClone(MinfluxSnapshot.decorate({
      version: MinfluxSnapshot.version,
      fitComparison: trials.comparison,
      settings: {
        ...state
      },
      display: D.normalize(display),
      geometry: M.definition(state),
      units: {
        position: 'nm',
        L: 'nm',
        b: 'nm²-equivalent intensity'
      },
      beam: {
        profile: M.definition(state).d === 3 ? 'ideal isotropic quadratic minimum' :
          'ideal quadratic local minimum',
        widthNm: null
      },
      backgroundConvention: 'total signal / total background; nominal reference at TCP center; b fixed with emitter position',
      p: M.probabilities(M.position(state), state.L, state.K, state.b, state.geometry),
      information: M.information(state),
      numericalState: numericalState(),
      numerical: result,
      preview: calculationError ? {...preview, estimates: []} : preview,
      calculationError,
      warnings: [...warnings],
      export: {
        ...exportOptions
      },
      seedScheme: 'Mulberry32 independent trial streams; nested N prefixes; common uniforms'
    }, {view:tab, mode, selectedTrial:trials.selected, compareFits:Boolean(trials.comparison), sections:sections.snapshot()}));
  }

  function updateExportSummary() {
    const record = frozen.metadata;
    const fits = record.numerical?.estimates.length || 0;
    const status = record.numericalState === 'partial' ? `partial (${fits}/${record.settings.trials} fits)` : record.numericalState;
    const current = frozen.experimentId === experimentId && record.numericalState === numericalState() &&
      fits === (result?.estimates.length || 0);
    const arrangement = E.displayLayout(record.export);
    const dimensions = `${record.export.widthMm} × ${format(record.export.heightMm)} mm · ${frozen.widthPx} × ${frozen.heightPx} pixels`;
    $('export-snapshot').textContent = `${arrangement} · ${dimensions} · ${record.export.dpi} dpi · ${status}` +
      (current ? '' : '. New results are available. Choose Refresh preview to capture them.');
  }

  function composeFrozen(record = frozen?.metadata, options = exportOptions, experimentId = frozen?.experimentId) {
    if (!record) return;
    const next = E.compose({...record, display: D.normalize(display)}, options);
    const description = E.caption(next.metadata);
    const caption = E.figureCaption(next.metadata);
    const previewNode = $('export-preview');
    previewNode.innerHTML = next.svg;
    previewNode.dataset.transparent = String(next.metadata.export.transparent);
    $('model-parameters').value = E.parametersText(next.metadata);
    const tbody = $('model-parameter-table').tBodies[0];
    const rows = document.createDocumentFragment();
    for (const [name, value, unit] of E.parameterRows(next.metadata)) {
      const row = document.createElement('tr');
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = name;
      row.append(heading);
      for (const text of [value, unit]) {
        const cell = document.createElement('td');
        cell.textContent = String(text ?? "").trim() || "-";
        row.append(cell);
      }
      rows.append(row);
    }
    tbody.replaceChildren(rows);
    $('export-metadata').value = description;
    $('figure-caption').value = caption;
    frozen = {...next, experimentId};
    updateExportSummary();
  }

  function freezeExport() {
    composeFrozen(exportRecord(), exportOptions, experimentId);
  }
  const optionIds = {
    preset: 'preset',
    panel: 'panel',
    layout: 'layout',
    widthMm: 'width',
    dpi: 'dpi',
    header: 'header',
    titles: 'titles',
    lettering: 'letters-toggle',
    tight: 'tight',
    transparent: 'transparent',
    panelFormat: 'panel-format',
    letters: 'letters',
    title: 'title'
  };

  function syncExport() {
    const current = E.effectiveOptions(exportOptions);
    for (const [key, id] of Object.entries(optionIds)) {
      const el = $('export-' + id);
      if (typeof E.defaults[key] === 'boolean') el.checked = current[key];
      else el.value = current[key];
      if (['layout','header','title','tight'].includes(key)) el.disabled = current.preset === 'presentation';
    }
  }
  for (const [key, id] of Object.entries(optionIds)) $('export-' + id).addEventListener('input', () => {
    const el = $('export-' + id),
      next = {
        ...exportOptions,
        [key]: typeof E.defaults[key] === 'boolean' ? el.checked : el.value
      };
    try {
      if (frozen) composeFrozen(frozen.metadata, next);
      else E.compose(exportRecord(), next);
      exportOptions = next;
      if (key === 'preset') syncExport();
      el.setCustomValidity('');
    } catch (error) {
      el.setCustomValidity(error.message);
    }
  });
  $('preview-export').addEventListener('click', () => {
    try {
      freezeExport();
      $('export-action-status').textContent = 'Figure preview, caption, parameters and metadata refreshed.';
    } catch (error) {
      $('export-action-status').textContent = 'Preview refresh failed. ' + error.message;
    }
  });

  function save(blob, extension, record = exportRecord()) {
    const s = record.settings,
      url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    const artwork = extension === 'svg' || extension === 'png';
    const stem = artwork && record.export?.preset === 'presentation' ? 'MINFLUX_Multinomial_Presentation' +
      (record.export.panel === 'all' ? '' : '_' + record.export.panel) :
      `MINFLUX_v${MinfluxSnapshot.version}_${s.geometry}_N${s.N}_L${s.L}_seed${s.seed}`;
    a.download = stem + '.' + extension;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  $('save-svg').addEventListener('click', () => {
    if (frozen) save(new Blob([frozen.svg], {
      type: 'image/svg+xml'
    }), 'svg', frozen.metadata);
  });
  $('save-data').addEventListener('click', async () => {
    if (!frozen) return;
    const record = structuredClone(frozen.metadata);
    $('save-data').disabled = true;
    $('export-action-status').textContent = 'Preparing compressed source data…';
    try {
      save(await MinfluxSourceData.zip(MinfluxSourceData.files(record)), 'data.zip', record);
      $('export-action-status').textContent = 'Saved three panel CSVs, README and snapshot JSON.';
    } catch (error) {
      $('export-action-status').textContent = 'Data export failed: ' + error.message;
    } finally { $('save-data').disabled = false; }
  });
  $('save-export-json').addEventListener('click', () => {
    if (frozen) save(new Blob([JSON.stringify(frozen.metadata, null, 2)], {
      type: 'application/json'
    }), 'json', frozen.metadata);
  });
  const textRecords = [
    {field:'figure-caption', copy:'copy-caption', save:'save-figure-caption', extension:'caption.txt'},
    {field:'model-parameters', copy:'copy-parameters', save:'save-parameters', extension:'parameters.txt'},
    {field:'export-metadata', copy:'copy-metadata', save:'save-caption', extension:'metadata.txt'}
  ];
  for (const entry of textRecords) {
    const field = $(entry.field);
    $(entry.copy).addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(field.value);
        $('copy-status').textContent = 'Copied ' + field.getAttribute('aria-label').toLowerCase() + '.';
      } catch (_) {
        field.focus();
        field.select();
        $('copy-status').textContent = 'Text selected. Use Ctrl+C or Command+C.';
      }
    });
    $(entry.save).addEventListener('click', () => {
      if (frozen) save(new Blob([field.value], {type:'text/plain;charset=utf-8'}), entry.extension, frozen.metadata);
    });
  }
  async function rasterizeFigure(figure) {
    if (figure.widthPx * figure.heightPx > 6e7) throw new Error('Image exceeds 60 million pixels. Reduce print width or PNG resolution.');
    // Keep SVG print units intact and decode the vector directly at the final PNG resolution.
    const artwork = figure.svg.replace(/^<svg\b[^>]*>/, tag =>
      tag.replace(/\b(width|height)="[^"]*"/g, (_, key) => key + '="' + (key === 'width' ? figure.widthPx : figure.heightPx) + '"'));
    const url = URL.createObjectURL(new Blob([artwork], {type:'image/svg+xml'}));
    try {
      const image = await new Promise((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error('SVG rasterization failed'));
        element.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = figure.widthPx;
      canvas.height = figure.heightPx;
      const context = canvas.getContext('2d');
      if (!figure.metadata.export.transparent) {
        // Millimetres rarely convert to integral pixels on both axes. Cover the
        // subpixel edge left by the SVG viewport at the requested print DPI.
        context.fillStyle = figure.paper;
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
      context.drawImage(image, 0, 0);
      const pixels = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      canvas.width = canvas.height = 1;
      if (!pixels) throw new Error('PNG encoding failed');
      const fontCheck = await MinfluxPngFontCheck(figure.metadata.display.fontFamily);
      const blob = await E.pngWithMetadata(pixels, {...figure.metadata, pngFontCheck:fontCheck});
      return {blob, fontCheck};
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  $('save-png').addEventListener('click', async () => {
    const figure = frozen;
    if (!figure) return;
    const status = $('export-action-status');
    const button = $('save-png');
    button.disabled = true;
    status.textContent = 'Preparing PNG…';
    try {
      const {blob, fontCheck} = await rasterizeFigure(figure);
      save(blob, 'png', figure.metadata);
      status.textContent = fontCheck.result === 'fallback-detected' ? 'PNG saved with a fallback font. SVG embeds the selected typeface.' : 'PNG saved.';
    } catch (error) {
      status.textContent = 'PNG export failed. ' + error.message;
    } finally { button.disabled = false; }
  });
  $('save-individual-panels').addEventListener('click', async () => {
    const record = frozen?.metadata;
    if (!record) return;
    const button = $('save-individual-panels'), status = $('export-action-status');
    button.disabled = true;
    const entries = {}, format = record.export.panelFormat;
    try {
      for (const index of E.panelIndices(record.export)) {
        const key = 'ABC'[index];
        const prefix = 'panel_' + key + '_' + E.panelNames[index];
        status.textContent = 'Preparing panel ' + key + '…';
        const panel = E.compose(record, {...record.export, panel:key});
        if (format !== 'png') entries[prefix + '.svg'] = panel.svg;
        if (format !== 'svg') entries[prefix + '.png'] = (await rasterizeFigure(panel)).blob;
        entries[prefix + '_caption.txt'] = E.figureCaption(panel.metadata);
        entries[prefix + '_metadata.txt'] = E.caption(panel.metadata);
      }
      entries['model_parameters.txt'] = E.parametersText(record);
      entries['snapshot.json'] = JSON.stringify(record, null, 2);
      save(await MinfluxSourceData.zip(entries), 'panels.zip', record);
      status.textContent = 'Saved the selected panels, captions, parameters, metadata and snapshot.';
    } catch (error) {
      status.textContent = 'Panel export failed. ' + error.message;
    } finally { button.disabled = false; }
  });
  async function loadSnapshot(event) {
    const input = event.target;
    try {
      const file = input.files[0];
      if (!file) return;
      if (file.size > 32 * 1024 * 1024) throw new Error('Snapshot exceeds 32 MB');
      const record = JSON.parse(await file.text()), restored = MinfluxSnapshot.restore(record);
      // Validate everything before mutating state. Ignore imported fit arrays.
      E.compose({...exportRecord(), settings:restored.settings, display:restored.display,
        information:M.information(restored.settings), numerical:null, preview:null}, restored.export);
      update(restored.settings);
      display = restored.display;
      exportOptions = restored.export;
      mode = restored.ui.mode;
      frozen = null;
      pendingRestore = experimentId;
      syncControls(); syncExport();
      sections.apply(restored.ui.sections);
      trials.restore(restored.ui.selectedTrial, restored.ui.compareFits);
      setView(restored.hasView ? restored.ui.view : 'export');
      const message = 'Snapshot loaded. Recomputing deterministic counts and position fits…';
      $('export-action-status').textContent = message;
      schedule();
    } catch (error) {
      const message = 'JSON import rejected: ' + error.message;
      $('export-action-status').textContent = message;
    } finally {input.value = '';}
  }
  $('export-json-file').addEventListener('change', loadSnapshot);
  $('load-export-json').addEventListener('click', () => $('export-json-file').click());
  for (const [id, tip] of Object.entries({
      N: 'Total detected count per trial, including background.',
      L: 'Circumdiameter: twice the outer-vertex radius. This is not beam width.',
      'save-svg': 'Save editable vector artwork with its embedded plot font. Compact figures also include the captured scientific record.',
      'save-png': 'Rasterizes the frozen vector figure at the selected physical width and DPI.',
      'save-export-json': 'Save the captured parameters, appearance and numerical results in a reloadable snapshot.',
      'save-data': 'Compressed ZIP: one full-precision CSV per panel, README and matching snapshot.',
      'crb': 'Local inverse-Fisher lower bound under regularity and unbiasedness assumptions.',
      'empirical': 'Spread of actual finite-photon numerical estimates. It need not equal the CRB.',
      'bias': 'Mean numerical estimate minus the true position.'
    })) $(id).title = tip;
  window.MINFLUX = Object.freeze({
    snapshot: () => structuredClone({
      settings: state,
      display,
      view:tab, mode, exportOptions, selectedTrial:trials.selected, fitComparison:trials.comparison,
      result,
      calculationError,
      frozen: frozen?.metadata
    }),
    exportRecord,
    exportSvg: () => E.compose(exportRecord(), exportOptions).svg
  });
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    if (worker) worker.terminate();
    if (workerUrl) URL.revokeObjectURL(workerUrl);
  });
  syncControls();
  syncExport();
  update({});
  restoreRoute(true);
})();
