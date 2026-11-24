/* Versioned configuration contract. Imported numerical fits are recomputed. */
(function(root) {
  'use strict';
  const M = root.Minflux, G = root.MinfluxGeometry, D = root.MinfluxDisplay, E = root.MinfluxExport;
  const defaults = Object.freeze({geometry:'triangle-center',K:4,N:70,L:80,b:240,
    backgroundMode:'fixed',nominalSBR:10,x:10,y:-7,z:0,seed:20261016,trials:320,quality:'standard'});
  const version = root.MinfluxVersion || require('./version.js');
  const supported = ['9.0.0','9.1.0','9.2.0','9.2.1','9.2.2','9.2.3','0.0.1','0.0.2','0.0.3','0.0.4','0.0.5','0.0.6','0.0.7','0.0.8','0.0.9','0.1.0',version];
  const schema = 'org.minflux.multinomial.snapshot';
  const views = ['home','basic','advanced','help','experiments','science','export'];
  const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  function settings(input, complete = false) {
    if (!object(input)) throw new Error('Missing settings object');
    if (complete && Object.keys(defaults).some(k => !(k in input))) throw new Error('Incomplete snapshot settings');
    if (!Object.keys(defaults).some(k => k in input)) throw new Error('No recognized experiment settings');
    const s = {...defaults};
    for (const k of Object.keys(defaults)) if (k in input) s[k] = input[k];
    if (!input.geometry) s.geometry = input.K === 3 ? 'triangle' : 'triangle-center';
    const g = G.definition(s.geometry);
    if (input.K !== undefined && input.K !== g.K) throw new Error('K does not match the selected geometry');
    s.K = g.K;
    for (const k of ['N','L','b','nominalSBR','x','y','z','seed','trials'])
      if (typeof s[k] !== 'number' || !Number.isFinite(s[k])) throw new Error('Invalid numeric setting: '+k);
    if (!['fixed','nominal'].includes(s.backgroundMode) || s.nominalSBR < .01 || s.nominalSBR > 1e6 ||
        s.N > 400 || !['standard','precise'].includes(s.quality) || s.trials > 10000 ||
        s.z !== 0 || (s.backgroundMode === 'fixed' && s.b > 1600)) throw new Error('Settings outside supported UI ranges');
    if (s.backgroundMode === 'nominal') {
      const b = M.background(s);
      if (input.b !== undefined && Math.abs(s.b-b) > 1e-10*Math.max(1,b)) throw new Error('Background disagrees with nominal SBR(0)');
      s.b = b;
    }
    M.validate(s);
    return s;
  }
  const options = E.options;
  function restore(record) {
    if (!object(record)) throw new Error('A snapshot must be a JSON object');
    const savedView = record.ui?.view === 'instructions' ? 'experiments' : record.ui?.view;
    const modern = record.schema !== undefined;
    if (modern && (record.schema !== schema || record.schemaVersion !== 1 || !supported.includes(record.version)))
      throw new Error('Unsupported snapshot schema or software version');
    if (!modern && record.version && !['8.0.0',...supported].includes(record.version)) throw new Error('Unsupported snapshot format');
    if (modern) {
      for (const key of ['settings','display','export','ui'])
        if (!object(record[key])) throw new Error('Missing snapshot section: '+key);
      const displayKeys = Object.keys(D.defaults).filter(key => key !== 'positionScale' || record.version !== '9.0.0');
      // These figure preferences use their defaults when omitted from a snapshot.
      const requiredExport = Object.keys(E.defaults).filter(key => !['tight','transparent','panelFormat'].includes(key));
      if (displayKeys.some(key => !(key in record.display)) || requiredExport.some(key => !(key in record.export)))
        throw new Error('Incomplete display or figure configuration');
      if (!views.includes(savedView) || !['basic','advanced'].includes(record.ui.mode))
        throw new Error('Invalid saved view or explorer mode');
    }
    const s = settings(record.settings || record, modern);
    const supplied = record.display || {};
    if (!object(supplied)) throw new Error('Invalid display settings');
    for (const k of ['grid','colorblind']) if (k in supplied && typeof supplied[k] !== 'boolean') throw new Error('Invalid display flag: '+k);
    const clean = Object.fromEntries(Object.keys(D.defaults).filter(k => k in supplied).map(k => [k,supplied[k]]));
    if (record.version && ![version,'0.1.0','0.0.9','0.0.8','0.0.7','0.0.6','0.0.5','0.0.4','0.0.3','0.0.2','0.0.1','9.2.3'].includes(record.version) && !('positionScale' in clean)) clean.positionScale = 'overview';
    const display = D.normalize(clean), exp = options(record.export || {});
    const ui = {mode:record.ui?.mode === 'advanced' ? 'advanced' : 'basic', view:'basic', sections:{}};
    if (views.includes(savedView)) ui.view = savedView;
    else ui.view = ui.mode;
    if (object(record.ui?.sections)) for (const [k,v] of Object.entries(record.ui.sections)) if (typeof v === 'boolean') ui.sections[k]=v;
    ui.selectedTrial = record.ui?.selectedTrial ?? null;
    if (ui.selectedTrial !== null && (!Number.isInteger(ui.selectedTrial) || ui.selectedTrial < 1 || ui.selectedTrial > s.trials))
      throw new Error('Selected trial is outside the requested ensemble');
    if (record.ui?.compareFits !== undefined && typeof record.ui.compareFits !== 'boolean') throw new Error('Invalid fit comparison flag');
    if (record.ui?.compareFits && ui.selectedTrial === null) throw new Error('Fit comparison requires a selected trial');
    ui.compareFits = Boolean(record.ui?.compareFits);
    return {settings:s,display,export:exp,ui,hasView:modern};
  }
  function describeProjection(s) {
    const basis = root.MinfluxRender.contrasts(s.K,s.geometry);
    return {kind:s.K===3?'exact 2D barycentric simplex':s.K===4?'full 3D orthonormal contrasts':'lossy symmetry-aware 3D orthonormal contrasts',
      probabilityOrder:Array.from({length:s.K},(_,i)=>'exposure_'+(i+1)),
      contrastRows:basis, discardedDimensions:Math.max(0,s.K-4),
      thirdContrast:s.geometry==='hexagon'?'alternating outer exposures; zero for the ideal model mean':s.geometry==='hexagon-center'?'outer ring versus central exposure':'orthogonal residual',
      camera:'orthographic; yaw and pitch in display; projection coordinates are not nanometers'};
  }
  function decorate(record, ui) {
    return {...record, schema, schemaVersion:1,version,
      ui:ui || record.ui || {view:'basic',mode:'basic',sections:{}},
      projection:describeProjection(record.settings),
      reproducibility:{model:'equal-quadratic-minima/uniform-known-background/conditional-multinomial-v1',
        sampling:'Mulberry32 independent trial streams; common uniforms; nested N prefixes',
        fit:'bounded multistart pattern search; standard 31x31 or precise 61x61 grid',
        import:'Validate configuration atomically; regenerate counts and recompute fits. Partial/preview snapshots finish the requested trial ensemble.',
        nonfinite:'JSON null in derived arrays denotes an undefined or unavailable quantity; never zero. Consult numericalState and information.status.'}};
  }
  root.MinfluxSnapshot = {version,defaults,settings,options,restore,decorate,describeProjection};
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MinfluxSnapshot;
})(globalThis);
