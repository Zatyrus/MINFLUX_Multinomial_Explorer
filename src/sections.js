/* Only disclosure booleans belong to the browser's presentation preferences. */
(function (root) {
  'use strict';
  const storageKey = 'minflux.multinomial.sections.v1';
  const ids = [
    'experiment-settings', 'display-settings', 'export-settings', 'export-more',
    'geometry-controls', 'photon-controls', 'position-controls', 'background-controls', 'sampling-controls',
    'background-info', 'sampling-info', 'axes-controls', 'type-controls', 'camera-controls', 'color-controls',
    'experiment-info', 'diagnostic-matrix', 'readout-coordinates', 'readout-precision',
    'readout-allocations', 'readout-diagnostics', 'trial-inspector', 'panel-a-info', 'panel-b-info', 'panel-c-info'
  ];

  function preferences(values) {
    const clean = {};
    for (const id of ids) if (typeof values?.[id] === 'boolean') clean[id] = values[id];
    const oldDefaults = {'readout-crb':true,'readout-mle':true,'readout-bias':false};
    const oldIds = Object.keys(oldDefaults);
    if (!('readout-precision' in clean) && oldIds.some(id => typeof values?.[id] === 'boolean')) {
      clean['readout-precision'] = oldIds.some(id => values[id] ?? oldDefaults[id]);
    }
    return clean;
  }

  function attach(document, storage) {
    const nodes = ids.map(id => document.getElementById(id)).filter(Boolean);
    let saved = {};
    try {
      saved = preferences(JSON.parse(storage?.getItem(storageKey) || '{}'));
    } catch (_) { /* Storage may be disabled for local HTML files. */ }
    const lastState = new Map();
    function save(changes) {
      try {
        saved = {...preferences(JSON.parse(storage?.getItem(storageKey) || '{}')), ...changes};
        storage?.setItem(storageKey, JSON.stringify(saved));
      } catch (_) { /* Current-page choices still apply when storage is disabled. */ }
    }
    function apply(values, remember = true) {
      values = preferences(values);
      for (const node of nodes) {
        if (typeof values?.[node.id] === 'boolean') node.open = values[node.id];
        lastState.set(node.id, Boolean(node.open));
      }
      if (remember && Object.keys(values).length) save(values);
    }
    apply(saved, false);
    for (const node of nodes) {
      node.addEventListener('toggle', () => {
        const open = Boolean(node.open);
        if (lastState.get(node.id) === open) return;
        lastState.set(node.id, open);
        save({[node.id]: open});
      });
    }
    return {apply, snapshot: () => Object.fromEntries(nodes.map(n => [n.id, Boolean(n.open)]))};
  }
  root.MinfluxSections = {attach, ids, storageKey};
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MinfluxSections;
})(globalThis);
