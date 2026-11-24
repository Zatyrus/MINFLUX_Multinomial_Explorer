function installMultinomialGeometry() {
/* Planar TCP definitions. L is twice the outer-vertex circumradius in nm. */
(function(root) {
  "use strict";
  const definitions = {
    triangle: {
      label: "2D · Triangle · 3 exposures",
      d: 2,
      K: 3
    },
    "triangle-center": {
      label: "2D · Triangle + center · 4 exposures",
      d: 2,
      K: 4,
      center: true
    },
    square: {
      label: "2D · Square · 4 exposures",
      d: 2,
      K: 4
    },
    hexagon: {
      label: "2D · Hexagon · 6 exposures",
      d: 2,
      K: 6
    },
    "hexagon-center": {
      label: "2D · Hexagon + center · 7 exposures",
      d: 2,
      K: 7,
      center: true
    }
  };

  function id(K = 4, geometry) {
    return geometry || (typeof K === "string" ? K : K === 3 ? "triangle" : "triangle-center");
  }

  function definition(s) {
    const key = typeof s === "string" ? s : id(s.K, s.geometry);
    if (!definitions[key]) throw new Error("Unknown TCP geometry");
    return {
      ...definitions[key],
      id: key
    };
  }
  const unitCache = new Map();

  function unit(key) {
    if (unitCache.has(key)) return unitCache.get(key);
    const g = definition(key);
    let q = [];
    if (g.d === 2) {
      const n = g.K - (g.center ? 1 : 0);
      q = Array.from({
        length: n
      }, (_, i) => {
        const a = Math.PI / 2 + i * 2 * Math.PI / n;
        return [Math.abs(Math.cos(a)) < 1e-15 ? 0 : Math.cos(a), Math.abs(Math.sin(a)) < 1e-15 ? 0 :
          Math.sin(a)
        ];
      });
      if (g.center) q.push([0, 0]);
    }
    unitCache.set(key, q);
    return q;
  }

  function probes(L, K = 4, geometry) {
    return unit(id(K, geometry)).map(r => r.map(v => v * L / 2));
  }
  const edgeCache = new Map();

  function edges(key) {
    if (edgeCache.has(key)) return edgeCache.get(key);
    const q = unit(key),
      g = definition(key),
      count = q.length - (g.center ? 1 : 0);
    const pairs = [];
    let shortest = Infinity;
    for (let i = 0; i < count; i++)
      for (let j = i + 1; j < count; j++) {
        const distance = Math.hypot(...q[i].map((v, a) => v - q[j][a]));
        shortest = Math.min(shortest, distance);
        pairs.push([i, j, distance]);
      }
    const result = pairs.filter(p => p[2] < shortest * (1 + 1e-8)).map(p => p.slice(0, 2));
    edgeCache.set(key, result);
    return result;
  }
  const api = {
    definitions,
    definition,
    id,
    unit,
    probes,
    edges
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.MinfluxGeometry = api;
})(globalThis);
}
installMultinomialGeometry();
