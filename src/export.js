/* Exercise the same SVG Image → Canvas route used for figure PNGs.
   A private family alias makes an installed font with the same name irrelevant. */
(function (root) {
  'use strict';
  const cache = new Map();
  const width = 180, height = 38;
  const sample = '0.25 Wmi Qq7 xy';

  async function raster(style, family) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><style>${style}</style><text x="3" y="26" font-size="19" font-family="${family}">${sample}</text></svg>`;
    const url = URL.createObjectURL(new Blob([svg], {type:'image/svg+xml'}));
    try {
      const image = await new Promise((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error('Font sample could not be drawn'));
        element.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      return ctx.getImageData(0, 0, width, height).data;
    } finally { URL.revokeObjectURL(url); }
  }

  async function measure(family) {
    const method = 'Bundled WOFF, unique family alias, SVG Image to Canvas, two fallback controls';
    let result = 'inconclusive';
    try {
      const alias = 'MinfluxEmbeddedProbe';
      const css = root.MinfluxDisplay.fontCSS(family).replace(`font-family:"${family}"`, `font-family:"${alias}"`);
      const [a,b,sa,sb] = await Promise.all([
        raster(css, alias + ',serif'), raster(css, alias + ',monospace'),
        raster('', 'serif'), raster('', 'monospace')
      ]);
      const same = (u,v) => u.every((value,i) => value === v[i]);
      if (!same(sa,sb) && a.some(v => v !== 0) && b.some(v => v !== 0)) {
        if (same(a,b)) result = 'embedded-face-detected';
        else if (same(a,sa) && same(b,sb)) result = 'fallback-detected';
      }
    } catch (_) { /* A restricted canvas can prevent the probe while permitting export. */ }
    return {family, result, method, sample};
  }

  root.MinfluxPngFontCheck = family => {
    if (!cache.has(family)) cache.set(family, measure(family));
    return cache.get(family);
  };
})(globalThis);

/* Compose the publication figure from one captured scientific record. */
(function(root) {
  "use strict";
  const R = root.MinfluxRender, D = root.MinfluxDisplay, M = root.Minflux;
  const escape = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  const titles = ["Excitation geometry", "Photon allocation", "Spatial localization"];
  const panelNames = ["geometry", "photon_allocation", "localization"];
  const defaults = {
    preset: "compact", panel: "all", layout: "horizontal", widthMm: 180, dpi: 300,
    header: false, titles: true, lettering: true, tight: false,
    transparent: false, letters: "ABC", title: "MINFLUX Multinomial Explorer", panelFormat: "both"
  };
  function panelIndices(options) {
    return options.panel === "all" ? [0, 1, 2] : ["ABC".indexOf(options.panel)];
  }
  function panelLetter(options, index) {
    return options.lettering ? (Array.from(options.letters)[index] || "").trim() : "";
  }
  function panelLabel(options, index) {
    return [panelLetter(options, index), options.titles ? titles[index] : ""].filter(Boolean).join("  ");
  }
  function displayLayout(options) {
    const names = {horizontal:"One row", vertical:"One column", "two-top":"Two panels above one"};
    if (options.panel !== "all") return titles["ABC".indexOf(options.panel)];
    return names[options.effectiveLayout] || names[options.layout];
  }

  // Only the exporter measures vectors. Live sampling, orbit and pointer updates
  // never force these layout reads. Conservative boxes also support headless composition.
  function graphicBounds(graphics, font, options) {
    const fallback = graphics.map(item => item.index === 1
      ? {x:3 - font * .45, y:10 - font * .92, width:397 + font * .9, height:Math.max(332, 309 + font * 1.6) + font}
      : {x:Math.min(8, 38 - font * 1.4), y:31 - font * .4, width:341 + font * 1.7, height:305 + font});
    const doc = root.document;
    if (!doc?.body || typeof doc.createElementNS !== "function") return fallback;
    const stage = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    stage.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;visibility:hidden;pointer-events:none;overflow:hidden";
    stage.setAttribute("aria-hidden", "true");
    stage.setAttribute("font-family", options.fontFamily);
    stage.innerHTML = graphics.map(item => "<g>" + item.svg + "</g>").join("");
    doc.body.append(stage);
    try {
      return Array.from(stage.children, (group, index) => {
        const b = group.getBBox();
        const safety = Math.max(3, options.lineWidth * 1.5);
        return b.width > 0 && b.height > 0
          ? {x:b.x - safety, y:b.y - safety, width:b.width + safety * 2, height:b.height + safety * 2}
          : fallback[index];
      });
    } finally {
      stage.remove();
    }
  }
  function headerLines(title, usableWidth, font, family) {
    const canvas = root.document?.createElement?.("canvas");
    const context = canvas?.getContext?.("2d");
    if (context) context.font = font + 'px "' + family + '"';
    const width = context?.measureText ? value => context.measureText(value).width :
      value => Array.from(value).reduce((sum, c) => sum + (/[MW@%]/.test(c) ? 1.05 : /[il.,' ]/.test(c) ? .35 : .76) * font, 0);
    const lines = [];
    let line = "";
    for (const word of title.trim().split(/\s+/).filter(Boolean)) {
      if (line && width(line + " " + word) > usableWidth) {
        lines.push(line);
        line = "";
      }
      if (width(word) <= usableWidth) {
        line = [line, word].filter(Boolean).join(" ");
      } else {
        for (const letter of word) {
          if (line && width(line + letter) > usableWidth) {
            lines.push(line);
            line = "";
          }
          line += letter;
        }
      }
    }
    if (line) lines.push(line);
    return lines;
  }
  function options(input = {}) {
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid export settings");
    const o = Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, key in input ? input[key] : value]));
    if (o.preset === "manuscript") o.preset = "compact";
    if (o.preset === "teaching") o.preset = "presentation";
    o.widthMm = Number(o.widthMm);
    o.dpi = Number(o.dpi);
    if (!["compact","presentation"].includes(o.preset) || !["all","A","B","C"].includes(o.panel) ||
        !["horizontal","vertical","two-top"].includes(o.layout) || ![150,300,600].includes(o.dpi) ||
        !["both","svg","png"].includes(o.panelFormat) || !Number.isFinite(o.widthMm) || o.widthMm < 85 || o.widthMm > 300 ||
        ["header","titles","lettering","tight","transparent"].some(key => typeof o[key] !== "boolean") ||
        typeof o.letters !== "string" || o.letters.length > 3 || typeof o.title !== "string" || o.title.length > 60)
      throw new Error("Invalid export options");
    return o;
  }
  function effectiveOptions(o) {
    return o.preset === "presentation" ? {...o, layout:"horizontal", tight:true, header:false} : o;
  }
  function figureSizing(o, columns, displayFont) {
    const pad = o.tight ? 7 : 18;
    const gap = o.tight ? 7 : 20;
    const nominalUnits = (columns * 400 + (columns - 1) * gap + pad * 2) / o.widthMm;
    const font = Math.max(displayFont, o.preset === "presentation" ? 16 : 7.5 * 25.4 / 72 * nominalUnits);
    return {pad, gap, font};
  }
  function compose(record, supplied = {}) {
    const o = effectiveOptions(options(supplied));
    const presentation = o.preset === "presentation";
    const indices = panelIndices(o);
    const layout = indices.length === 1 ? "single" : !presentation && o.widthMm < 120 && o.layout === "horizontal" ? "vertical" : o.layout;
    const columns = layout === "horizontal" ? 3 : layout === "two-top" ? 2 : 1;
    const rows = Math.ceil(indices.length / columns);
    const display = D.normalize(record.display || {});
    const {pad, gap, font} = figureSizing(o, columns, display.fontSize);
    const view = {...D.resolve({...display, fontSize:font}), selectedTrial:record.ui?.selectedTrial, exporting:true, presentation};
    const data = record.numerical, s = record.settings;
    const observed = data?.observed || record.preview?.observed || [];
    const estimates = data?.estimates || record.preview?.estimates || [];
    const draw = [() => R.geometry(s, view), () => R.simplex(s, observed, !data, view),
      () => R.localization(s, estimates, record.information, !data, data?.summary, view)];
    const graphics = indices.map(index => ({index, svg:draw[index]()}));
    const bounds = graphicBounds(graphics, font, view);
    // The common origin keeps axes aligned. Slides reserve only the ink width
    // each panel needs, then center and uniformly scale the complete row.
    const left = Math.min(...bounds.map(b => b.x), ...(o.tight ? [] : [0]));
    const top = Math.min(...bounds.map(b => b.y), ...(o.tight ? [] : [0]));
    const bottom = Math.max(...bounds.map(b => b.y + b.height), ...(o.tight ? [] : [349]));
    const right = Math.max(...bounds.map(b => b.x + b.width), ...(o.tight ? [] : [400]));
    const labelWidths = indices.map(i => panelLabel(o, i).length * font * .66 + 6);
    const cellWidth = Math.max(right - left, ...labelWidths);
    const widths = graphics.map((item, j) => presentation ? Math.max(bounds[j].width, labelWidths[j]) : cellWidth);
    const gutter = o.tight ? 6 : 14;
    const titleSpace = indices.some(i => panelLabel(o, i)) ? Math.ceil(font * 1.25) + gutter : 0;
    const rowHeight = titleSpace + bottom - top;
    const placedWidth = presentation ? widths.reduce((sum, value) => sum + value, 0) + (widths.length - 1) * gap :
      columns * cellWidth + (columns - 1) * gap;
    const width = presentation ? 1600 : Math.ceil(placedWidth + 2 * pad);
    const headers = o.header ? headerLines(o.title, width - pad * 2, font, display.fontFamily) : [];
    const lineHeight = Math.ceil(font * 1.3);
    const headerSpace = headers.length ? headers.length * lineHeight + gutter : 0;
    const height = presentation ? 900 : Math.ceil(pad * 2 + headerSpace + rows * rowHeight + (rows - 1) * gap);
    const scale = presentation ? Math.min((width - 2 * pad) / placedWidth, (height - 2 * pad) / rowHeight) : 1;
    const unitsPerMm = width / o.widthMm;
    let body = o.transparent ? "" : '<rect data-figure-paper="" width="' + width + '" height="' + height + '" fill="' + view.palette.paper + '"/>';
    headers.forEach((line, i) => {
      body += '<text x="' + pad + '" y="' + (pad + font + i * lineHeight) + '" font-size="' + font + '">' + escape(line) + '</text>';
    });
    if (presentation) {
      const x = (width - scale * placedWidth) / 2, y = (height - scale * rowHeight) / 2;
      body += '<g transform="translate(' + x + ' ' + y + ') scale(' + scale + ')">';
    }
    let slideX = 0;
    graphics.forEach((item, order) => {
      const row = Math.floor(order / columns);
      const lastRowCount = Math.min(columns, indices.length - row * columns);
      const centering = (columns - lastRowCount) * (cellWidth + gap) / 2;
      const x = presentation ? slideX : pad + centering + (order % columns) * (cellWidth + gap);
      const y = presentation ? 0 : pad + headerSpace + row * (rowHeight + gap);
      const label = panelLabel(o, item.index);
      body += '<g data-export-panel="' + "ABC"[item.index] + '" transform="translate(' + x + ' ' + y + ')">';
      if (label) body += '<text x="2" y="' + font + '" font-weight="600" font-size="' + font + '">' + escape(label) + '</text>';
      const inset = presentation ? (widths[order] - bounds[order].width) / 2 - bounds[order].x : (cellWidth - (right - left)) / 2 - left;
      body += '<g transform="translate(' + inset + ' ' + (titleSpace - top) + ')">' + item.svg + '</g></g>';
      slideX += widths[order] + gap;
    });
    if (presentation) body += '</g>';
    const metadata = {...record, display, export:{...o, heightMm:height / unitsPerMm,
      viewBox:[0,0,width,height], effectiveLayout:layout, fontPt:font * scale / unitsPerMm * 72 / 25.4,
      representation:presentation ? "16:9 presentation artwork" : "Vector SVG with embedded fonts and the frozen numerical record"}};
    const archive = presentation ? "" : "<metadata>" + escape(JSON.stringify(metadata)) + "</metadata>";
    const accessible = presentation ? ' role="img" aria-label="MINFLUX multinomial presentation figure"' : "";
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"' + accessible + ' width="' + o.widthMm + 'mm" height="' + metadata.export.heightMm + 'mm" viewBox="0 0 ' + width + ' ' + height + '">' + archive + '<metadata id="embedded-font-license">' + escape(root.MinfluxFontNotices[display.fontFamily]) + '</metadata><style>' + D.fontCSS(display.fontFamily) + '</style><g fill="' + view.palette.ink + '" font-family="' + display.fontFamily + '">' + body + '</g></svg>';
    return {svg, metadata, paper:view.palette.paper, widthPx:Math.round(o.widthMm / 25.4 * o.dpi), heightPx:Math.round(metadata.export.heightMm / 25.4 * o.dpi)};
  }
  function printable(value, digits = 6) {
    return Number.isFinite(value) ? String(Number(value.toPrecision(digits))) : "Unavailable";
  }
  function ratio(signal, background) {
    return background > 0 ? printable(signal / background) : signal > 0 ? "Infinite" : "Undefined";
  }
  function parameterRows(record) {
    const s = record.settings, g = M.definition(s), position = M.position(s);
    const probes = M.probes(s.L, s.K, s.geometry);
    const power = at => probes.reduce((total, probe) => total + probe.reduce((sum, v, i) => sum + (v - at[i]) ** 2, 0), 0);
    const background = s.K * s.b;
    const rows = [
      ["Target coordinate pattern", g.label, ""], ["Excitation", "Equal ideal quadratic minima", ""],
      ["Spatial dimensions", String(g.d), ""], ["Exposures, K", String(s.K), ""],
      ["Outer-vertex circumdiameter, L", String(s.L), "nm"], ["Emitter coordinates", "(" + position.join(", ") + ")", "nm"],
      ["Detected photons per trial, N", String(s.N), "photons"], ["Background convention", s.backgroundMode === "nominal" ? "Fixed nominal center SBR" : "Fixed background intensity", ""],
      ["Background per exposure, b", String(s.b), "nm²-equivalent intensity"],
      ["Center signal-to-background ratio", ratio(power(position.map(() => 0)), background), ""],
      ["Emitter signal-to-background ratio", ratio(power(position), background), ""]
    ];
    if (s.backgroundMode === "nominal") rows.push(["Nominal center SBR control", String(s.nominalSBR), ""]);
    probes.forEach((probe, i) => rows.push(["Exposure q" + (i + 1), "(" + probe.map(x => printable(x)).join(", ") + ")", "nm"]));
    rows.push(["Count model", "Multinomial conditioned on total N", ""],
      ["Requested trials", String(s.trials), ""], ["Random seed", String(s.seed), ""],
      ["Search quality", s.quality === "precise" ? "Refined, 61 × 61 grid and bounded multistart search" : "Standard, 31 × 31 grid and bounded multistart search", ""],
      ["Search interval on each fitted axis", "[" + (-s.L / 2) + ", " + (s.L / 2) + "]", "nm"]);
    return rows;
  }
  function parametersText(record) {
    return parameterRows(record).map(([name, value, unit]) => name + ": " + value + (unit ? " " + unit : "")).join("\n");
  }
  function stage(record) {
    const completed = record.numerical?.estimates?.length || 0;
    if (record.numerical) return completed + " of " + record.settings.trials + " requested numerical fits";
    if (String(record.numericalState).startsWith("unavailable")) return "Numerical fits unavailable";
    return "Truth-linearized preview, numerical fits pending";
  }
  function figureCaption(record) {
    const s = record.settings, g = M.definition(s), o = record.export;
    const indices = panelIndices(o), selected = record.ui?.selectedTrial;
    const data = record.numerical || record.preview, summary = record.numerical?.summary;
    const lead = "Conditional photon counting in a MINFLUX target coordinate pattern.";
    const shape = g.id.split("-")[0];
    const fractions = M.probabilities(M.position(s), s.L, s.K, s.b, s.geometry);
    const expected = fractions.every(Number.isFinite) ? "The open circle marks the expected photon fractions." : "The expected photon fractions are undefined at this emitter position.";
    const sampled = data?.observed?.length ? " Dots mark the fractions in individual trials." : "";
    const mesh = s.L > 0 ? " The mesh follows the expected fractions as the emitter moves." : "";
    const descriptions = [
      (s.L === 0 ? "All excitation minima coincide at the TCP center." : "Excitation minima lie at the vertices of a " + shape + (g.center ? " and at its center." : ".")) + " The filled marker locates the emitter.",
      expected + sampled + mesh + " " +
        (s.K === 3 ? "Three fractions occupy a triangular simplex." : s.K === 4 ? "Four fractions occupy a tetrahedral simplex shown in orthographic projection." : "The " + (s.K - 1) + "-dimensional simplex is projected onto three contrasts. The fit uses all " + s.K + " fractions."),
      (record.numerical ? "Points show bounded numerical position fits." : String(record.numericalState).startsWith("unavailable") ?
        "Position fits are unavailable for this configuration." : data?.estimates?.length ? "Points show a truth-linearized preview of the position estimates." : "Numerical position fits are pending.") +
        (record.information?.cov ? " Solid and dashed analytical contours mark one and two inverse-Fisher standard deviations." : " The local inverse-Fisher contour is unavailable.") +
        (summary?.cov ? " The dotted contour marks one sample standard deviation around the mean fit." : "")
    ];
    const paragraphs = [lead];
    for (const i of indices) {
      const letter = panelLetter(o, i);
      const label = letter ? "(" + letter + ") " : titles[i] + ". ";
      const marked = i === 1 ? data?.observed?.[selected - 1] : i === 2 ? data?.estimates?.[selected - 1] : null;
      paragraphs.push(label + descriptions[i] + (selected && marked ? " An outlined diamond marks trial " + selected + "." : ""));
    }
    const acquisition = s.N + " detected photons per trial across " + s.K + " equal quadratic exposures. TCP diameter " + s.L + " nm, emitter (" + M.position(s).join(", ") + ") nm, background " + printable(s.b) + " nm²-equivalent per exposure.";
    let result = indices.includes(2) ? " " + stage(record) + "." : "";
    if (indices.includes(2) && Number.isFinite(summary?.rmse)) result += " Radial root-mean-square error was " + printable(summary.rmse, 4) + " nm.";
    paragraphs.push(acquisition + result);
    return paragraphs.join("\n\n");
  }
  function caption(record) {
    const o = record.export, d = record.display, s = record.settings;
    const panelList = panelIndices(o).map(i => (panelLetter(o,i) ? panelLetter(o,i) + " · " : "") + titles[i]).join(", ");
    const lines = ["Application: MINFLUX Multinomial Explorer v" + record.version,
      "Displayed panels: " + panelList, "Arrangement: " + displayLayout(o),
      "Print size: " + printable(o.widthMm) + " × " + printable(o.heightMm) + " mm",
      "Raster size: " + Math.round(o.widthMm / 25.4 * o.dpi) + " × " + Math.round(o.heightMm / 25.4 * o.dpi) + " px at " + o.dpi + " dpi",
      "Preset: " + (o.preset === "presentation" ? "Presentation figure (16:9)" : "Compact figure") + (o.tight ? ", tight layout" : ", standard spacing"),
      "Background: " + (o.transparent ? "Transparent" : "Opaque"),
      "Appearance: " + d.theme + ", " + (d.colorblind ? "color-blind palette" : "standard palette") + ", " + d.style + " axes",
      "Typeface: " + d.fontFamily + ", " + printable(o.fontPt, 4) + " pt",
      "Grid: " + (d.grid ? "On" : "Off") + ". Line width: " + d.lineWidth + ". Position scale: " + d.positionScale,
      "Camera: yaw " + d.yaw + "°, pitch " + d.pitch + "°",
      "Numerical stage: " + (record.numericalState || stage(record)), "Completed fits: " + (record.numerical?.estimates?.length || 0) + " of " + s.trials,
      "Fisher information: " + record.information.status, "Highlighted trial: " + (record.ui?.selectedTrial || "None"),
      "Sampling: " + (record.seedScheme || "Independent seeded multinomial trial streams")];
    if (record.warnings?.length) lines.push("Model warnings: " + record.warnings.join(" "));
    return lines.join("\n");
  }
  // Preserve the requested PNG density in both presets. Only the compact
  // figure carries an embedded scientific record.
  async function pngWithMetadata(blob, metadata) {
    const source = new Uint8Array(await blob.arrayBuffer());
    const encoder = new TextEncoder();

    function chunk(name, payload) {
      const bytes = new Uint8Array(payload.length + 12),
        view = new DataView(bytes.buffer);
      view.setUint32(0, payload.length);
      bytes.set(encoder.encode(name), 4);
      bytes.set(payload, 8);
      let crc = 0xffffffff;
      for (let i = 4; i < bytes.length - 4; i++) {
        crc ^= bytes[i];
        for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
      }
      view.setUint32(bytes.length - 4, (crc ^ 0xffffffff) >>> 0);
      return bytes;
    }
    const density = new Uint8Array(9),
      d = new DataView(density.buffer);
    d.setUint32(0, Math.round(+metadata.export.dpi / .0254));
    d.setUint32(4, Math.round(+metadata.export.dpi / .0254));
    density[8] = 1;
    const parts = [source.slice(0, 8)];
    const presentation = metadata.export.preset === "presentation";
    for (let offset = 8; offset < source.length;) {
      const length = new DataView(source.buffer, source.byteOffset + offset, 4).getUint32(0);
      const type = String.fromCharCode(...source.slice(offset + 4, offset + 8));
      const annotation = presentation && ["tEXt","zTXt","iTXt","eXIf","tIME"].includes(type);
      if (type !== "pHYs" && !annotation) parts.push(source.slice(offset, offset + length + 12));
      if (type === "IHDR") {
        parts.push(chunk("pHYs", density));
        if (!presentation) parts.push(chunk("iTXt", encoder.encode("MINFLUX\0\0\0\0\0" + JSON.stringify(metadata))));
      }
      offset += length + 12;
    }
    return new Blob(parts, {
      type: "image/png"
    });
  }
  root.MinfluxExport = {
    defaultLabelFont: figureSizing(defaults, 3, D.defaults.fontSize).font,
    compose,
    caption,
    figureCaption,
    parametersText, parameterRows, panelIndices, panelNames, displayLayout, options, effectiveOptions,
    defaults,
    pngWithMetadata
  };
})(globalThis);
