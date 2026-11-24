/* Orthographic SVG views. 3D shapes, count-space projections and covariance
 * ellipsoids remain vector objects; full p and r are never reduced numerically. */
(function(root) {
  "use strict";
  const M = root.Minflux,
    G = root.MinfluxGeometry,
    A = root.MinfluxLinear,
    D = root.MinfluxDisplay;
  const origin = [211, 159],
    radius = 112;
  const number = v => v === 0 ? "0" : Math.abs(v) >= 1e4 || Math.abs(v) < .01 ? v.toExponential(1) : String(
    +v.toPrecision(3));
  const line = (a, b, color, extra = "") =>
    `<path d="M${a.join(',')} L${b.join(',')}" fill="none" stroke="${color}" ${extra}/>`;
  const path = (points, color, extra = "") =>
    `<path d="M${points.map(p=>p.join(',')).join(' L')}" fill="none" stroke="${color}" ${extra}/>`;
  const text = (value, x, y, extra = "") => `<text x="${x}" y="${y}" ${extra}>${value}</text>`;
  const dot = (p, r, color, extra = "") =>
    `<circle cx="${p[0]}" cy="${p[1]}" r="${r}" fill="${color}" ${extra}/>`;

  function cross(p, color, paper, size = 7, weight = 2.3) {
    const d = `M${p[0]-size},${p[1]} L${p[0]+size},${p[1]} M${p[0]},${p[1]-size} L${p[0]},${p[1]+size}`;
    return `<path d="${d}" stroke="${paper}" stroke-width="${weight+1.5}"/><path d="${d}" stroke="${color}" stroke-width="${weight}"/>`;
  }

  function particleRing(point, palette) {
    return `<g class="particle-ring">` + dot(point, 2.8, 'none', `stroke="${palette.paper}" stroke-width="2.3"`) +
      dot(point, 2.8, 'none', `stroke="${palette.truth}" stroke-width="1.4"`) + '</g>';
  }

  // Drawing the halo last keeps the selected trial legible in dense clouds.
  function trialDiamond(point, trial, palette, identify = true) {
    const [x, y] = point, size = 5;
    const shape = `M${x},${y-size} l${size},${size} -${size},${size} -${size},-${size} Z`;
    return (identify ? `<g data-selected-trial="${trial}"><title>Trial ${trial}</title>` : "<g>") +
      `<path d="${shape}" fill="none" stroke="${palette.paper}" stroke-width="3.2"/>` +
      `<path d="${shape}" fill="none" stroke="${palette.ink}" stroke-width="1.8"/></g>`;
  }

  function niceExtent(v) {
    if (!(v > 0) || !Number.isFinite(v)) return 1;
    const power = 10 ** Math.floor(Math.log10(v));
    return [1, 2, 5, 10].find(n => n * power >= v) * power;
  }

  function camera(view = {}) {
    const o = D.resolve(view),
      yaw = o.yaw * Math.PI / 180,
      pitch = o.pitch * Math.PI / 180;
    return [
      [Math.cos(yaw), -Math.sin(yaw), 0],
      [Math.sin(pitch) * Math.sin(yaw), Math.sin(pitch) * Math.cos(yaw), Math.cos(pitch)]
    ];
  }

  function frame(s, estimates = [], info = null, summary = null, view = {}) {
    const d = M.definition(s).d;
    let needed = s.L === 0 ? 1 : s.L * .6;
    for (const r of estimates) needed = Math.max(needed, Math.hypot(...r) * 1.1);
    for (const [r, cov] of [
        [M.position(s), info?.cov],
        [summary?.mean, summary?.cov]
      ])
      if (cov) {
        needed = Math.max(needed, (Math.hypot(...r) + 2 * Math.sqrt(Math.max(...A.eigen(cov).values))) *
          1.1);
      }
    const extent = view.geometryExtent || niceExtent(needed),
      scale = radius / (extent * (d === 3 ? 1.8 : 1));
    const basis = camera(view);
    const xy = r => {
      const projected = d === 2 ? r : A.multiply(basis, r);
      return [origin[0] + scale * projected[0], origin[1] - scale * projected[1]];
    };
    return {
      extent,
      scale,
      xy,
      basis,
      d
    };
  }

  function localizationFrame(s, estimates, info, summary, view = {}) {
    // A/C can have different physical origins. Report absolute nm on both axes.
    const overview = frame(s, estimates, info, summary, {...view, geometryExtent:null});
    if (overview.d !== 2 || view.positionScale === 'overview') return overview;
    const truth = M.position(s), low = [...truth], high = [...truth];
    function include(point) {
      for (let axis = 0; axis < 2; axis++) {
        low[axis] = Math.min(low[axis], point[axis]);
        high[axis] = Math.max(high[axis], point[axis]);
      }
    }
    estimates.forEach(include);
    for (const [center, cov, multiplier] of [[truth, info?.cov, 2], [summary?.mean, summary?.cov, 1]]) {
      if (!cov) continue;
      // An ellipse's coordinate extrema are its center ± multiplier * sqrt(C_ii).
      const spread = cov.map((row, i) => multiplier * Math.sqrt(Math.max(0, row[i])));
      include(center.map((v,i) => v-spread[i])); include(center.map((v,i) => v+spread[i]));
    }
    const extent = Math.max(high[0]-low[0], high[1]-low[1]) * .58;
    if (!(extent > 0) || !Number.isFinite(extent)) return overview;
    const center = low.map((v,i) => v + (high[i]-v)/2), scale = radius / extent;
    return {...overview, extent, center, scale, xy:point =>
      [origin[0] + (point[0]-center[0])*scale, origin[1] - (point[1]-center[1])*scale]};
  }

  function axes(s, f, o) {
    const c = o.palette,
      e = f.extent;
    if (f.d === 3) {
      let svg = "";
      const vertices = [];
      for (const x of [-e, e])
        for (const y of [-e, e])
          for (const z of [-e, e]) vertices.push([x, y, z]);
      if (o.grid)
        for (let i = 0; i < 8; i++)
          for (let j = i + 1; j < 8; j++)
            if (vertices[i].filter((v, a) => v !== vertices[j][a]).length === 1) svg += line(f.xy(vertices[
              i]), f.xy(vertices[j]), c.grid);
      // A separate camera-aligned triad avoids axis labels crossing the body.
      const start = [56, 271];
      for (let a = 0; a < 3; a++) {
        const direction = [0, 0, 0];
        direction[a] = 27;
        const v = A.multiply(f.basis, direction),
          end = [start[0] + v[0], start[1] - v[1]];
        svg += line(start, end, c.ink);
        svg += text('xyz' [a], end[0] + (a === 0 ? 10 : a === 1 ? -10 : 0), end[1] + (a === 2 ? -9 : 5),
          'text-anchor="middle"');
      }
      svg += text(`x,y,z: ±${number(e)} nm`, 211, 322, 'text-anchor="middle"');
      return svg;
    }
    let svg = "";
    const mpl = o.style === 'matplotlib';
    function ticks(axis) {
      if (!f.center) return mpl ? [-e, -e / 2, 0, e / 2, e] : [-e, 0, e];
      const step = niceExtent(2 * e / (mpl ? 5 : 4)), center = f.center[axis];
      const first = Math.ceil((center-e) / step), last = Math.floor((center+e) / step);
      return Array.from({length:Math.max(0,last-first+1)}, (_,i) => (first+i) * step);
    }
    const gridStyle = mpl ? 'stroke-width="0.65" opacity=".65"' : '';
    const xTicks = ticks(0);
    let printed = null;
    if (o.exporting && xTicks.length > 2) {
      // At small print widths, scientific notation can exceed the tick interval.
      // Preserve both ends, then zero, and keep every grid line and tick mark.
      printed = new Set();
      const intervals = [];
      const priority = new Set([xTicks[0], xTicks[xTicks.length - 1], ...xTicks.filter(v => v === 0), ...xTicks]);
      for (const value of priority) {
        const center = f.xy([value, 0])[0];
        const half = (number(value).length * .34 + .2) * o.fontSize;
        if (intervals.every(([lo, hi]) => center + half <= lo || center - half >= hi)) {
          printed.add(value);
          intervals.push([center - half, center + half]);
        }
      }
    }
    for (const value of xTicks) {
      const x = f.xy([value, 0])[0];
      if (o.grid) svg += line([x,47], [x,271], c.grid, gridStyle);
      if (!printed || printed.has(value)) svg += text(number(value), x, 291, 'text-anchor="middle"');
      if (mpl) svg += line([x,271], [x,276], c.ink, 'stroke-width="1"');
    }
    for (const value of ticks(1)) {
      const y = f.xy([0, value])[1];
      if (o.grid) svg += line([99,y], [323,y], c.grid, gridStyle);
      svg += text(number(value), 89, y + 4, 'text-anchor="end"');
      if (mpl) svg += line([99,y], [94,y], c.ink, 'stroke-width="1"');
    }
    // Matplotlib default axes: four spines and outward bottom/left major ticks.
    svg +=
      `<rect class="axis-frame" x="99" y="47" width="224" height="224" fill="none" stroke="${mpl?c.ink:c.edge}" stroke-width="${mpl?1:o.lineWidth}"/>`;
    const tickWidth = o.exporting ? Math.max(...ticks(1).map(value => number(value).length)) * o.fontSize * .68 : 0;
    const labelX = o.yAxisLabelX ?? (o.interactive ? 42 : o.exporting ? Math.min(21, 89 - tickWidth - o.fontSize * .65) : 21);
    svg += text('x (nm)', 211, 324, 'text-anchor="middle"') + text('y (nm)', labelX, 159,
      `transform="rotate(-90 ${labelX} 159)" text-anchor="middle"`);
    return `<g class="axis-labels" fill="${c.ink}">${svg}</g>`;
  }

  function wrap(svg, view) {
    const o = D.resolve(view);
    return `<g fill="${o.palette.muted}" font-family="${o.fontFamily}" font-size="${o.fontSize}" text-rendering="optimizeLegibility" stroke-width="${o.lineWidth}">${svg}</g>`;
  }

  // Labels sit on the same screen-space radius around their vertices. Start
  // just above and to the right, rotating the label only to clear nearby ink.
  function exposureLabels(points, edges, ringRadius, emitter, options) {
    const [cx, cy] = origin;
    const square = [[cx-ringRadius,cy-ringRadius], [cx+ringRadius,cy-ringRadius],
      [cx+ringRadius,cy+ringRadius], [cx-ringRadius,cy+ringRadius]];
    const guides = square.map((point,i) => [point, square[(i+1)%4]]);
    if (options.grid) {
      for (const delta of (options.style === 'matplotlib' ? [-.5,0,.5] : [0])) {
        const x = cx + radius*delta, y = cy + radius*delta;
        guides.push([[x,cy-radius],[x,cy+radius]], [[cx-radius,y],[cx+radius,y]]);
      }
    }
    // Retain full-size lettering wherever the margin outside the scan permits.
    const font = Math.min(options.fontSize, Math.max(.86*options.fontSize, (radius-ringRadius-3)/1.27));
    const clearance = 11 + .92*font;
    const halfWidth = .57*font + 1, halfHeight = .5*font + 1;
    const chosen = [];
    function crosses([a,b], x, y) {
      if (Math.min(a[0],b[0])>x+halfWidth || Math.max(a[0],b[0])<x-halfWidth ||
          Math.min(a[1],b[1])>y+halfHeight || Math.max(a[1],b[1])<y-halfHeight) return false;
      const dx = b[0]-a[0], dy = b[1]-a[1];
      return Math.abs(dx*(y-a[1])-dy*(x-a[0])) <= Math.abs(dx)*halfHeight + Math.abs(dy)*halfWidth;
    }
    const segments = edges.map(([i,j]) => [points[i],points[j]]);
    const marks = [...points, emitter];
    for (const [px,py] of points) {
      let best, least = Infinity;
      for (let i=0; i<24; i++) {
        const turns = Math.ceil(i/2) * (i%2 ? 1 : -1);
        const angle = (-25 + 15*turns) * Math.PI/180;
        const x = px + clearance*Math.cos(angle), y = py + clearance*Math.sin(angle);
        const dx = Math.abs(x-cx), dy = Math.abs(y-cy);
        const near = Math.hypot(Math.max(0,dx-halfWidth), Math.max(0,dy-halfHeight));
        const far = Math.hypot(dx+halfWidth, dy+halfHeight);
        const spill = Math.max(0, dx+halfWidth-radius, dy+halfHeight-radius);
        let conflicts = 1000*spill + Number(near<=ringRadius && far>=ringRadius);
        for (const s of guides) if (crosses(s,x,y)) conflicts++;
        for (const s of segments) if (crosses(s,x,y)) conflicts+=2;
        for (const [mx,my] of marks) {
          if (Math.hypot(Math.max(0,Math.abs(mx-x)-halfWidth),Math.max(0,Math.abs(my-y)-halfHeight)) < 7) conflicts+=4;
        }
        for (const other of chosen) {
          if (Math.abs(other.x-x)<2*halfWidth && Math.abs(other.y-y)<2*halfHeight) conflicts+=4;
        }
        if (conflicts < least) { best = {x,y}; least = conflicts; }
        if (!conflicts) break;
      }
      chosen.push(best);
    }
    return chosen.map(({x,y},i) => text('q'+(i+1), x, y+.28*font,
      `class="exposure-label" text-anchor="middle" font-size="${font}" fill="${options.palette.model}"`)).join('');
  }

  function geometry(s, view = {}) {
    const o = D.resolve(view),
      c = o.palette,
      g = M.definition(s),
      f = frame(s, [], null, null, view),
      q = M.probes(s.L, s.K, s.geometry);
    const figureLabels = o.exporting || view.exposureLabelFont != null;
    let svg = axes(s, f, o);
    const R = s.L / 2;
    if (g.d === 2) {
      svg +=
        `<circle cx="${origin[0]}" cy="${origin[1]}" r="${R*f.scale}" fill="none" stroke="${c.edge}" stroke-dasharray="3 4"/>`;
      const p = f.xy([-R, R]);
      svg +=
        `<rect x="${p[0]}" y="${p[1]}" width="${s.L*f.scale}" height="${s.L*f.scale}" fill="none" stroke="${c.edge}" stroke-dasharray="4 4"/>`;
    }
    for (const [i, j] of G.edges(g.id)) svg += line(f.xy(q[i]), f.xy(q[j]), c.model);
    q.forEach((r, i) => {
      const p = f.xy(r);
      const draggable = view.interactive && (!g.center || i < q.length - 1);
      if (draggable) svg += `<g class="draggable"><title>Drag exposure ${i+1} radially to resize L</title>` + dot(p, 15, 'transparent');
      if (g.d === 2) svg += dot(p, 7, 'none', `stroke="${c.model}"`);
      const tip = view.presentation ? "" : `<title>Exposure ${i+1}: (${r.map(number).join(", ")}) nm</title>`;
      svg += "<g>" + tip + dot(p, g.d === 3 ?
        3 : 2.8, c.model) + "</g>";
      if (g.d === 2 && s.L > 0 && !figureLabels) svg += text(`q${i+1}`, p[0] + 9, p[1] - 9, `fill="${c.model}"`);
      if (draggable) svg += '</g>';
    });
    if (g.d === 2 && s.L > 0 && figureLabels) {
      const labelStyle = view.exposureLabelFont == null ? o : {...o, fontSize:view.exposureLabelFont};
      svg += exposureLabels(q.map(f.xy), G.edges(g.id), R*f.scale, f.xy(M.position(s)), labelStyle);
    }
    svg += cross(f.xy(Array(g.d).fill(0)), c.ink, c.paper, 4);
    if (view.interactive) svg += '<g class="draggable"><title>Drag the emitter; arrow keys move 1 nm, Shift + arrows move 10 nm</title>' + dot(f.xy(M.position(s)), 11, 'transparent');
    svg += dot(f.xy(M.position(s)), 6, c.truth, `stroke="${c.paper}" stroke-width="1.5"`);
    if (view.interactive) svg += '</g>';
    return wrap(svg, view);
  }
  const contrastCache = new Map();

  function contrasts(K, geometry) {
    const key = G.id(K, geometry);
    if (contrastCache.has(key)) return contrastCache.get(key);
    const q = G.unit(G.id(K, geometry)),
      d = q[0].length,
      count = Math.min(3, K - 1),
      basis = [];
    const candidates = Array.from({
      length: d
    }, (_, a) => q.map(r => r[a]));
    // The third contrast preserves ring symmetry when a full simplex is projected into 3D.
    if (key === 'hexagon') candidates.push(q.map((_, i) => i % 2 ? -1 : 1));
    if (key === 'hexagon-center') candidates.push(q.map((_, i) => i === 6 ? -6 : 1));
    for (let mode = 1; mode < K; mode++) candidates.push(Array.from({
      length: K
    }, (_, i) => Math.cos(Math.PI * (i + .5) * mode / K)));
    for (const candidate of candidates) {
      let v = candidate.map(x => x - candidate.reduce((a, b) => a + b, 0) / K);
      // Reorthogonalization retains numerical orthogonality for symmetric TCPs.
      for (let pass = 0; pass < 2; pass++)
        for (const row of basis) {
          const product = v.reduce((sum, x, i) => sum + x * row[i], 0);
          v = v.map((x, i) => x - product * row[i]);
        }
      const norm = Math.hypot(...v);
      if (norm > 1e-12) basis.push(v.map(x => x / norm));
      if (basis.length === count) break;
    }
    contrastCache.set(key, basis);
    return basis;
  }

  function probabilityProjector(K, view = {}, geometry) {
    if (K === 3) return p => [200 + 140 * (p[2] - p[1]), 270 - 220 * p[0]];
    const basis = contrasts(K, geometry),
      cam = camera(view),
      scale = 155;
    return p => {
      const v = A.multiply(basis, p),
        u = A.multiply(cam, v);
      return [205 + scale * u[0], 170 - scale * u[1]];
    };
  }
  let meshKey = null,
    mesh = "";

  function manifold(s, view = {}) {
    const key = JSON.stringify([s.geometry, s.K, s.L, s.b, view.yaw, view.pitch, D.resolve(view).palette
      .model, view.theme, view.style, view.colorblind, view.lineWidth
    ]);
    if (key === meshKey) return mesh;
    meshKey = key;
    mesh = "";
    if (s.L === 0) return mesh;
    const d = M.definition(s).d,
      project = probabilityProjector(s.K, view, s.geometry),
      size = d === 3 ? 5 : 11;
    const rows = [];
    for (const z of d === 3 ? [-.5, 0, .5] : [null]) {
      for (let axis = 0; axis < 2; axis++)
        for (let j = 0; j < size; j++) {
          const row = [];
          for (let i = 0; i < size; i++) {
            const r = axis === 0 ? [(i / (size - 1) - .5) * s.L, (j / (size - 1) - .5) * s.L] : [(j / (
              size - 1) - .5) * s.L, (i / (size - 1) - .5) * s.L];
            if (d === 3) r.push(z * s.L);
            const p = M.probabilities(r, s.L, s.K, s.b, s.geometry);
            if (p.every(Number.isFinite)) row.push(project(p));
          }
          if (row.length > 1) rows.push(row);
        }
    }
    const resolved = D.resolve(view);
    for (const row of rows) mesh += path(row, resolved.palette.model, `stroke-opacity="${resolved.opacity.mesh}" stroke-width="${Math.max(.65, resolved.lineWidth * .65)}"`);
    return mesh;
  }

  function vertexLabels(vertices) {
    // Try all 24 assignments so label leaders follow the vertices during an orbit.
    const labels = [[205,30],[365,174],[205,305],[39,174]];
    let best = labels, bestLength = Infinity;
    function assign(chosen, remaining, length) {
      if (length >= bestLength) return;
      if (!remaining.length) { best = chosen; bestLength = length; return; }
      const [x,y] = vertices[chosen.length];
      for (const point of remaining) {
        assign([...chosen, point], remaining.filter(p => p !== point),
          length + Math.hypot(point[0]-x, point[1]-y));
      }
    }
    assign([], labels, 0);
    return best;
  }

  function simplex(s, observed, preview, view = {}) {
    const o = D.resolve(view),
      c = o.palette,
      project = probabilityProjector(s.K, view, s.geometry);
    const vertices = Array.from({
      length: s.K
    }, (_, i) => project(Array.from({
      length: s.K
    }, (_, j) => +(i === j))));
    let svg = "";
    // Projection of the complete simplex edge graph; no omitted probability
    // coordinate is interpreted as a physical axis or localization estimate.
    for (let i = 0; i < s.K; i++)
      for (let j = i + 1; j < s.K; j++) svg += line(vertices[i], vertices[j], c.edge,
        `stroke-opacity="${o.opacity.edge}"`);
    svg += manifold(s, view);
    for (const n of observed) svg += dot(project(n.map(v => v / s.N)), 2.05, c.trials,
      `${view.interactive ? 'class="trial-dot" ' : ''}fill-opacity="${o.opacity.trials}"`);
    const labels4 = s.K === 4 ? vertexLabels(vertices) : null;
    vertices.forEach((v, i) => {
      svg += dot(v, 2, c.edge);
      if (s.K === 3) {
        const labels = [
            [200, 32],
            [53, 295],
            [347, 295]
          ],
          p = labels[i];
        svg += text(`p${i+1}=1`, p[0], p[1], 'text-anchor="middle"');
      } else if (s.K === 4) {
        const p = labels4[i];
        const horizontal = p[1] === 174;
        const end = horizontal ? [p[0] + (p[0] < 205 ? 22 : -22),p[1]-4] :
          [p[0],p[1] + (p[1]<170 ? 5 : -13)];
        svg += line(v, end, c.edge, 'stroke-dasharray="3 4"');
        svg += text(`p${i+1}=1`, p[0], p[1], 'text-anchor="middle"');
      }
    });
    const p = M.probabilities(M.position(s), s.L, s.K, s.b, s.geometry);
    if (p.every(Number.isFinite)) svg += particleRing(project(p), c);
    else svg += text('p undefined', 205, 175, 'text-anchor="middle"');
    const selected = observed[view.selectedTrial - 1];
    if (selected) svg += trialDiamond(project(selected.map(n => n / s.N)), view.selectedTrial, c, !view.presentation);
    if (s.K > 3) {
      const center = [56, 271],
        cam = camera(view);
      for (let a = 0; a < 3; a++) {
        const e = [0, 0, 0];
        e[a] = 30;
        const v = A.multiply(cam, e),
          end = [center[0] + v[0], center[1] - v[1]];
        svg += line(center, end, c.muted) + text(`c${a+1}`, end[0] + (a === 0 ? 12 : a === 1 ? -12 : 0),
          end[1] + (a === 2 ? -10 : 6), 'text-anchor="middle"');
      }
    }
    if (!view.presentation) svg += text(s.K === 3 ? '2D probability simplex' : s.K === 4 ? '3D probability simplex' :
      `3D projection of ${s.K-1}D simplex`, 205, view.simplexTitleY ?? (view.exporting && s.K === 4 ? Math.max(322, 305 + o.fontSize * 1.4) : 322),
      'class="simplex-title" text-anchor="middle"');
    return wrap(svg, view);
  }

  function covariance(center, cov, multiplier, f, color, dashed = false, width = null) {
    if (!cov) return '';
    const e = A.eigen(cov),
      d = center.length;
    let svg = '';
    const pairs = d === 2 ? [
      [0, 1]
    ] : [
      [0, 1],
      [0, 2],
      [1, 2]
    ];
    for (const [a, b] of pairs) {
      const points = Array.from({
        length: 81
      }, (_, i) => {
        const t = i * Math.PI / 40;
        const r = center.map((v, j) => v + multiplier * (e.vectors[j][a] * Math.sqrt(Math.max(0, e
            .values[a])) * Math.cos(t) + e.vectors[j][b] * Math.sqrt(Math.max(0, e.values[b])) *
          Math.sin(t)));
        return f.xy(r);
      });
      const dash = dashed ? `stroke-dasharray="${typeof dashed === 'string' ? dashed : '6 4'}"` : '';
      svg += path(points, color, `${dash} ${width ? `stroke-width="${width}"` : ''}`);
    }
    return svg;
  }

  function localization(s, estimates, info, preview, summary, view = {}) {
    const o = D.resolve(view),
      c = o.palette,
      f = localizationFrame(s, estimates, info, summary, view),
      r = M.position(s);
    let svg = axes(s, f, o);
    for (const e of estimates) svg += dot(f.xy(e), 2.05, preview ? c.model : c.trials,
      `${view.interactive ? 'class="trial-dot" ' : ''}fill-opacity="${o.opacity.trials}"`);
    const crbWidth = Math.max(1.6, o.lineWidth * 1.22);
    svg += covariance(r, info.cov, 1, f, c.bound, false, crbWidth) + covariance(r, info.cov, 2, f, c.bound, true, crbWidth);
    if (!preview && summary) svg += covariance(summary.mean, summary.cov, 1, f, c.mean, '2 3') + line(f.xy(
        r), f
      .xy(summary.mean), c.mean) + cross(f.xy(summary.mean), c.mean, c.paper, 3, 1.4);
    svg += particleRing(f.xy(r), c);
    const selected = estimates[view.selectedTrial - 1];
    if (selected) svg += trialDiamond(f.xy(selected), view.selectedTrial, c, !view.presentation);
    return wrap(svg, view);
  }
  root.MinfluxRender = {
    geometry,
    simplex,
    localization,
    localizationFrame,
    frame,
    origin,
    camera,
    contrasts,
    probabilityProjector,
    niceExtent,
    cross
  };
})(globalThis);
