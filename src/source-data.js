/* Publication source data: full precision CSVs and a compressed ZIP.
 * No network, external package or runtime dependency. */
(function(root) {
  'use strict';
  const M=root.Minflux, R=root.MinfluxRender, A=root.MinfluxLinear;
  const cell = v => v === undefined || v === null || (typeof v==='number' && !Number.isFinite(v)) ? '' :
    /[",\r\n]/.test(String(v)) ? '"'+String(v).replaceAll('"','""')+'"' : String(v);
  const csv = (columns,rows) => columns.join(',')+'\r\n'+rows.map(row=>columns.map(k=>cell(row[k])).join(',')).join('\r\n')+'\r\n';
  function contours(center,cov,multiplier) {
    if (!cov) return [];
    const e=A.eigen(cov);
    return Array.from({length:81},(_,i)=>{
      const t=i*Math.PI/40;
      return center.map((v,j)=>v+multiplier*(e.vectors[j][0]*Math.sqrt(Math.max(0,e.values[0]))*Math.cos(t)+e.vectors[j][1]*Math.sqrt(Math.max(0,e.values[1]))*Math.sin(t)));
    });
  }
  function files(record) {
    const s=record.settings, truth=M.position(s), q=M.probes(s.L,s.K,s.geometry), info=record.information;
    const data=record.numerical, summary=data?.summary;
    const observed=data?.observed || record.preview?.observed || [];
    const estimates=data?.estimates || record.preview?.estimates || [];
    const p=M.probabilities(truth,s.L,s.K,s.b,s.geometry);
    const basis=R.contrasts(s.K,s.geometry), project=R.probabilityProjector(s.K,record.display,s.geometry);
    const selectedTrial = record.ui?.selectedTrial;
    const a=[];
    const addA=(type,index,r,extra={})=>a.push({record_type:type,index,x_nm:r[0],y_nm:r[1],...extra});
    q.forEach((r,i)=>addA('exposure',i+1,r,{signal_intensity_nm2:r.reduce((sum,v,j)=>sum+(truth[j]-v)**2,0),background_nm2:s.b,probability:p[i],expected_count:s.N*p[i]}));
    addA('true_emitter',1,truth);
    root.MinfluxGeometry.edges(s.geometry).forEach(([i,j],k)=>{
      addA('tcp_edge',1,q[i],{path_id:k+1}); addA('tcp_edge',2,q[j],{path_id:k+1});
    });
    for(let i=0;i<=80;i++)addA('circumcircle',i,[s.L/2*Math.cos(i*Math.PI/40),s.L/2*Math.sin(i*Math.PI/40)],{path_id:1});
    [[-1,1],[1,1],[1,-1],[-1,-1],[-1,1]].forEach((r,i)=>addA('search_domain',i,r.map(v=>v*s.L/2),{path_id:1}));
    const b=[];
    function addB(type,index,prob,n=[],extra={}) {
      const c=A.multiply(basis,prob), pixel=project(prob),row={record_type:type,index,contrast_1:c[0],contrast_2:c[1],contrast_3:c[2],plot_x:pixel[0],plot_y:pixel[1],...extra};
      prob.forEach((v,j)=>row['p_'+(j+1)]=v);n.forEach((v,j)=>row['n_'+(j+1)]=v);b.push(row);
    }
    for(let i=0;i<s.K;i++)addB('simplex_vertex',i+1,Array.from({length:s.K},(_,j)=>+(i===j)));
    addB('expected_allocation',1,p);
    observed.forEach((n,i)=>addB('trial',i+1,n.map(v=>v/s.N),n,{selected:i+1===selectedTrial?1:0}));
    // Same 2 x 11 x 11 mesh used by R.manifold. Preserve duplicate crossings:
    // path_id and index specify precisely which points form each polyline.
    if(s.L>0)for(let axis=0;axis<2;axis++)for(let j=0;j<11;j++)for(let i=0;i<11;i++) {
      const r=axis===0?[(i/10-.5)*s.L,(j/10-.5)*s.L]:[(j/10-.5)*s.L,(i/10-.5)*s.L];
      const prob=M.probabilities(r,s.L,s.K,s.b,s.geometry);
      if(prob.every(Number.isFinite))addB('model_mesh',i,prob,[],{path_id:axis*11+j+1,emitter_x_nm:r[0],emitter_y_nm:r[1]});
    }
    const c=[];
    function addC(type,index,r,cov=null,extra={}) {
      c.push({record_type:type,index,x_nm:r[0],y_nm:r[1],cov_xx_nm2:cov?.[0][0],cov_xy_nm2:cov?.[0][1],cov_yy_nm2:cov?.[1][1],...extra});
    }
    addC('true_emitter',1,truth,info.cov);
    estimates.forEach((r,i)=>addC(data?'mle_trial':'linear_preview',i+1,r,null,{trial_id:i+1,selected:i+1===selectedTrial?1:0}));
    for(const scale of [1,2])contours(truth,info.cov,scale).forEach((r,i)=>addC('crb_contour',i,r,info.cov,{path_id:scale,covariance_scale:scale}));
    if(summary) {
      addC('empirical_mean',1,summary.mean,summary.cov);
      contours(summary.mean,summary.cov,1).forEach((r,i)=>addC('empirical_contour',i,r,summary.cov,{path_id:1,covariance_scale:1}));
      addC('bias_segment',0,truth,null,{path_id:1});addC('bias_segment',1,summary.mean,null,{path_id:1});
    }
    const panelA=csv(['record_type','path_id','index','x_nm','y_nm','signal_intensity_nm2','background_nm2','probability','expected_count'],a);
    const panelB=csv(['record_type','path_id','index','selected','emitter_x_nm','emitter_y_nm',...p.map((_,i)=>'p_'+(i+1)),...p.map((_,i)=>'n_'+(i+1)),'contrast_1','contrast_2','contrast_3','plot_x','plot_y'],b);
    const panelC=csv(['record_type','path_id','index','trial_id','selected','x_nm','y_nm','covariance_scale','cov_xx_nm2','cov_xy_nm2','cov_yy_nm2'],c);
    const readme=`MINFLUX Multinomial Explorer ${root.MinfluxSnapshot.version} - figure source data
==================================================

This archive contains the measurements and settings captured in the figure preview.
Geometry: ${s.geometry}; K=${s.K}; N=${s.N}; L=${s.L} nm; b=${s.b} nm²-equivalent.
Emitter: (${truth.join(', ')}) nm. Seed: ${s.seed}.
Numerical state: ${record.numericalState}.
Completed numerical fits: ${data?.estimates.length||0} / ${s.trials} requested.
Displayed photon allocations: ${observed.length}.
Export scope: ${record.export?.panel||'all'}. The three CSVs share the same complete trial ensemble.
Figure caption
--------------
${root.MinfluxExport.figureCaption(record)}

Model parameters
----------------
${root.MinfluxExport.parametersText(record)}

Metadata
--------
${root.MinfluxExport.caption(record)}

Files and common conventions
----------------------------
Each CSV is UTF-8, comma-separated with a header and CRLF row endings. Decimal
points are dots. Numbers retain JavaScript double precision, not screen rounding.
Empty fields mean not applicable, undefined or unavailable; they do NOT mean zero.
record_type identifies the object. index is one-based for exposures and trials;
polyline point indices are ordered as stored (usually 0..80 or 0..10).
Group paths by record_type and path_id and join points in index order.
All scientific positions are in nm; covariance entries are in nm². p_i and
contrasts are dimensionless. Counts n_i and expected counts N*p_i are photons.

panel_A_geometry.csv
--------------------
exposure rows give excitation minima q_i, the signal ||r-q_i||², known common b,
probability p_i and expected detected count N*p_i. These intensities have arbitrary
nm²-equivalent units and are NOT photon rates. Other rows describe truth, TCP
edges, its schematic circumcircle and the square bounded-fit domain [-L/2,L/2]².
The circle is not a finite-width optical beam profile.

panel_B_photon_fractions.csv
---------------------------
expected_allocation is p(r). Each trial row contains the FULL K count vector n_i
and empirical fractions p_i=n_i/N. The selected column is 1 for the highlighted trial and 0 for other trial rows.
The same trial index links to panel C's
trial_id. simplex_vertex rows are the K unit probability vectors. model_mesh
rows contain both emitter coordinates and the complete probability vector;
path_id preserves each line in the displayed position image.
contrast_1..3 = projection.contrastRows times the probability vector, documented
in snapshot.json. For K=3, the displayed plot uses the exact barycentric triangle
rather than these contrast coordinates. plot_x/plot_y are coordinates within the
400 x 350 SVG viewBox, after the saved orthographic camera; they are NOT nm.
For K>4 the projection discards K-4 components. Inference always uses all K.
The hexagon uses spatial x/y contrasts plus an alternating-exposure contrast;
the hexagon+center uses spatial x/y plus outer-ring versus center allocation.
A 3D projection cannot preserve every symmetry/distance of a higher-D simplex.

panel_C_localization.csv
-----------------------
mle_trial contains actual bounded numerical position estimates. linear_preview
contains truth-linearized illustrative positions ONLY, never numerical MLEs.
Trial IDs link to panel B. The selected flag matches panel B. Unplotted/undefined previews may have empty coordinates.
true_emitter carries the inverse Fisher covariance when the ordinary bound is
available. crb_contour paths 1/2 are 1x/2x principal standard-deviation contours.
empirical_mean/empirical_contour use the empirical fit covariance; bias_segment
joins the truth to the mean. These contours are NOT finite-N confidence regions.
Missing contours or fits are intentional; see snapshot information.status,
numericalState, warnings and calculationError. Nonregular, singular, boundary
and numerically unresolved states must not be presented as successful fitting.

snapshot.json and reproducibility
--------------------------------
This is the same versioned record as Snapshot JSON: parameters, complete sampled
counts and fits, preview arrays, seed/RNG scheme, scientific diagnostics, display
palette/fonts/camera, export settings and projection matrix. Derived JSON null
values denote unavailable/undefined quantities. Load from JSON validates settings
and recomputes sampling and fitting; imported fitted values are never trusted.
Complete snapshots regenerate the same numerical arrays from the saved seed and settings. Preview/partial snapshots finish the requested ensemble when reloaded;
the CSVs here always retain exactly the originally frozen data stage.
SVG/PNG figure files and their captions may be saved separately in Export.

Selected-trial comparison
-------------------------
The one-based selected trial is ui.selectedTrial in snapshot.json (null for all).
When present, fitComparison records both bounded search results for the same
count vector, raw log likelihoods without the multinomial constant, per-photon
scores, numerical tolerances, convergence flags and separation in nm. The CSVs
retain the entire ensemble for each panel regardless of selection.

Model limits
------------
Stationary planar emitter; equal ideal quadratic minima; uniform known background;
conditional on fixed total detected N. No acquisition time, motion or calibrated
finite-width optics. Numerical candidates are not globally certified MLEs.
${(record.warnings||[]).join('\n')}
`;
    return {'panel_A_geometry.csv':panelA,'panel_B_photon_fractions.csv':panelB,'panel_C_localization.csv':panelC,'README.txt':readme,'snapshot.json':JSON.stringify(record,null,2)};
  }
  const table=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=(n>>>1)^((n&1)?0xedb88320:0);return n>>>0;});
  function crc32(data) {let c=0xffffffff;for(const b of data)c=table[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
  async function zip(entries) {
    if(typeof CompressionStream==='undefined')throw new Error('This browser cannot compress ZIP data. Use a current browser.');
    const encoder=new TextEncoder(),parts=[],central=[];let offset=0,size=0,count=0;
    for(const [name,value] of Object.entries(entries)) {
      const filename=encoder.encode(name);
      const raw=typeof value === 'string' ? encoder.encode(value) :
        value instanceof Blob ? new Uint8Array(await value.arrayBuffer()) : new Uint8Array(value);
      // ZIP method 8 expects raw DEFLATE; CompressionStream('deflate') is zlib.
      const zlib=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
      const compressed=zlib.slice(2,-4),crc=crc32(raw);
      const local=new Uint8Array(30+filename.length),v=new DataView(local.buffer);
      v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x0800,true);v.setUint16(8,8,true);
      v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,compressed.length,true);v.setUint32(22,raw.length,true);v.setUint16(26,filename.length,true);local.set(filename,30);
      parts.push(local,compressed);
      const directory=new Uint8Array(46+filename.length),d=new DataView(directory.buffer);
      d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x0800,true);d.setUint16(10,8,true);d.setUint16(14,33,true);
      d.setUint32(16,crc,true);d.setUint32(20,compressed.length,true);d.setUint32(24,raw.length,true);d.setUint16(28,filename.length,true);d.setUint32(42,offset,true);directory.set(filename,46);
      central.push(directory);size+=directory.length;offset+=local.length+compressed.length;count++;
    }
    const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,count,true);v.setUint16(10,count,true);v.setUint32(12,size,true);v.setUint32(16,offset,true);
    return new Blob([...parts,...central,end],{type:'application/zip'});
  }
  root.MinfluxSourceData={files,zip,contours};
  if(typeof module!=='undefined'&&module.exports)module.exports=root.MinfluxSourceData;
})(globalThis);
