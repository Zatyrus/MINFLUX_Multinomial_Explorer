function installMultinomialLinear() {
/* Small symmetric matrices (2D/3D); Jacobi eigenvectors are column vectors. */
(function(root) {
  "use strict";
  const identity = d => Array.from({
    length: d
  }, (_, i) => Array.from({
    length: d
  }, (_, j) => +(i === j)));

  function eigen(matrix) {
    const a = matrix.map(row => [...row]),
      d = a.length,
      vectors = identity(d);
    const magnitude = Math.max(...a.flat().map(Math.abs));
    for (let iteration = 0; iteration < 80; iteration++) {
      let p = 0,
        q = 1;
      for (let i = 0; i < d; i++)
        for (let j = i + 1; j < d; j++)
          if (Math.abs(a[i][j]) > Math.abs(a[p][q])) {
            p = i;
            q = j;
          }
      if (Math.abs(a[p][q]) <= magnitude * 1e-15) break;
      const angle = .5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p]);
      const c = Math.cos(angle),
        s = Math.sin(angle);
      const app = a[p][p],
        aqq = a[q][q],
        apq = a[p][q];
      for (let k = 0; k < d; k++)
        if (k !== p && k !== q) {
          const akp = a[k][p],
            akq = a[k][q];
          a[k][p] = a[p][k] = c * akp - s * akq;
          a[k][q] = a[q][k] = s * akp + c * akq;
        }
      a[p][p] = c * c * app - 2 * s * c * apq + s * s * aqq;
      a[q][q] = s * s * app + 2 * s * c * apq + c * c * aqq;
      a[p][q] = a[q][p] = 0;
      for (let k = 0; k < d; k++) {
        const vkp = vectors[k][p],
          vkq = vectors[k][q];
        vectors[k][p] = c * vkp - s * vkq;
        vectors[k][q] = s * vkp + c * vkq;
      }
    }
    const order = Array.from({
      length: d
    }, (_, i) => i).sort((i, j) => a[i][i] - a[j][j]);
    return {
      values: order.map(i => a[i][i]),
      vectors: vectors.map(row => order.map(i => row[i]))
    };
  }

  function inversePositive(e) {
    const d = e.values.length;
    return Array.from({
      length: d
    }, (_, i) => Array.from({
        length: d
      }, (_, j) =>
      e.values.reduce((sum, value, k) => sum + e.vectors[i][k] * e.vectors[j][k] / value, 0)));
  }
  const multiply = (a, v) => a.map(row => row.reduce((sum, x, i) => sum + x * v[i], 0));
  const api = {
    identity,
    eigen,
    inversePositive,
    multiply
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.MinfluxLinear = api;
})(globalThis);
}
installMultinomialLinear();
