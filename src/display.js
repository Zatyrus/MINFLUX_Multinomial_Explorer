/* Shared display state. Plot and export styles use the same resolved palette. */
(function(root) {
  "use strict";
  if (!root.MinfluxFonts && typeof require === "function") require("../assets/fonts/figure-fonts.js");
  const fonts = root.MinfluxFonts || {};
  const defaults = {
    theme: "light",
    colorblind: false,
    style: "native",
    fontFamily: "DejaVu Sans",
    fontSize: 13,
    lineWidth: 1.4,
    grid: true,
    positionScale: "detail",
    yaw: 35,
    pitch: 32,
    colors: {}
  };

  // SVG strings are used on screen and for export. Keep the active plot's
  // neutral colors identical in both renderers while preserving semantic hues.
  let cachedFamilyPalette;
  function applyFamilyPlotNeutrals(base, dark, colorblind) {
    const element = root.document?.documentElement;
    if (!element || !root.getComputedStyle) return;
    const state = element.dataset;
    if (state.familyDark !== String(dark) || state.familyCb !== String(Boolean(colorblind))) return;
    const key = state.familyDark + '/' + state.familyCb;
    if (cachedFamilyPalette?.key !== key) {
      const styles = root.getComputedStyle(element);
      const palette = {};
      for (const [role, token] of Object.entries({ink:'ink', muted:'muted', grid:'grid', paper:'surface'})) {
        const value = styles.getPropertyValue('--mf-plot-' + token).trim();
        if (value) palette[role] = value;
      }
      if (!Object.keys(palette).length) return;
      cachedFamilyPalette = {key, palette};
    }
    Object.assign(base, cachedFamilyPalette.palette);
  }

  function resolve(input = {}) {
    const o = {
        ...defaults,
        ...input
      },
      dark = o.theme === "dark";
    const base = dark ? {
      ink: "#edf3fa",
      muted: "#bbcbd9",
      paper: "#162532",
      grid: "#415467",
      edge: "#8095a8",
      truth: "#ffae79",
      trials: "#81baff",
      model: "#57d5c6",
      bound: "#f4f7fa",
      mean: "#e4acee"
    } : {
      ink: "#172b40",
      muted: "#455d73",
      paper: "#ffffff",
      grid: "#dce5ed",
      edge: "#647b8e",
      truth: "#b84b14",
      trials: "#2863a7",
      model: "#087f78",
      bound: "#000000",
      mean: "#83449f"
    };
    if (o.style === 'native') applyFamilyPlotNeutrals(base, dark, o.colorblind);
    // Matplotlib tab10 role colors; adapted Tol-inspired hues in color-blind mode.
    if (o.style === 'matplotlib' && !dark) Object.assign(base, {
      ink: '#000000',
      muted: '#262626',
      paper: '#ffffff',
      grid: '#b0b0b0',
      edge: '#000000',
      truth: '#d62728',
      trials: '#1f77b4',
      model: '#2ca02c',
      mean: '#9467bd'
    });
    if (o.colorblind) {
      const roles = root.MINFLUXPalette.roles(dark);
      Object.assign(base, {truth: roles.truth, trials: roles.observed, model: roles.model,
        bound: roles.bound, mean: roles.mean});
    }
    return {
      ...o,
      opacity: {trials:dark ? .60 : .77, mesh:dark ? .60 : o.style === 'matplotlib' && !o.colorblind ? .93 : .77, edge:dark ? .74 : .81},
      palette: {
        ...base,
        ...o.colors
      }
    };
  }

  function normalize(input = {}) {
    const out = {
      ...defaults,
      ...input,
      colors: {}
    };
    if (!["light", "dark"].includes(out.theme) || !["native", "matplotlib"].includes(out.style))
      throw new Error("Invalid display style");
    if (!["detail", "overview"].includes(out.positionScale)) throw new Error("Invalid position scale");
    for (const [key, lo, hi] of [
        ["fontSize", 10, 20],
        ["lineWidth", .5, 3],
        ["yaw", -180, 180],
        ["pitch", 10, 80]
      ]) {
      out[key] = Number(out[key]);
      if (!Number.isFinite(out[key]) || out[key] < lo || out[key] > hi) throw new Error(
        "Invalid display range");
    }
    for (const [key, value] of Object.entries(input.colors || {})) {
      if (!["truth", "trials", "model", "bound", "mean"].includes(key) || !/^#[0-9a-f]{6}$/i.test(value))
        throw new Error("Invalid line color");
      out.colors[key] = value;
    }
    // Older saved examples select the same glyphs under their former font identifier.
    if (out.fontFamily === 'STIXGeneral') out.fontFamily = 'Explorer Math Serif';
    if (!Object.keys(fonts).includes(out.fontFamily)) throw new Error("Invalid font family");
    out.colorblind = !!out.colorblind;
    out.grid = !!out.grid;
    return out;
  }
  root.MinfluxDisplay = {
    defaults,
    initialYaw: K => K > 4 ? 0 : defaults.yaw,
    fonts,
    fontCSS: family => fonts[family] ?
      `@font-face{font-family:"${family}";src:url(data:font/woff;base64,${fonts[family]}) format("woff");font-weight:normal;font-style:normal;}` :
      '',
    resolve,
    normalize
  };
})(globalThis);
