# MINFLUX Multinomial Explorer

How far can two estimates of the same emitter position differ when the only thing that changes is which exposures collect the photons? **v0.1.1** links the excitation geometry, the photon fractions and the fitted positions for the same set of trials.

## Open the explorer

Extract the project, keep its directories together and open **start.html** in a current desktop browser with JavaScript enabled. Choose **Open explorer**. The application, figures and two guides use local files. The browser needs permission to save downloads and open a snapshot you select. [Landing page](start.html) · [Direct entry](interactive/MINFLUX_Multinomial_Explorer.html)

## Follow one trial from photons to a position

1. Open **Explore**. Use **triangle plus center**, 70 total detected photons, 80 nm TCP diameter and the emitter at (10, −7) nm. The fixed background is 240 nm²-equivalent per exposure. Under **Advanced**, the sampling controls give 320 trials and seed 20261016.
2. In panel A, locate the four excitation minima. Their expected photon fractions in exposure order are **0.40104, 0.37788, 0.15988 and 0.06120**. The fractions sum to one because the total photon count is fixed.
3. Select trial 1 in the trial inspector. Its observed counts are **29, 29, 6 and 6**. Panel B shows the first exposure receiving 29/70 ≈ 0.414 of the photons. When **Calculations** reaches **Complete**, its diamond in C lies near **(17.40, −10.04) nm**. The displacement from the input position is one realization of finite-photon error.
4. Open **Export**, choose the complete three-panel figure, then **Refresh preview**. Save the SVG and choose **Save data**. Match trial 1 across the photon-fractions and localization CSVs. Save **Snapshot JSON** and use **Load from JSON** to repeat the experiment with the same settings and seed.

## Read the workspace

| Panel | What to read |
| --- | --- |
| A · Excitation geometry | Minima, true emitter and bounded search region in nm. Dragging the emitter updates the expected allocation for every exposure. |
| B · Photon fractions | The model surface and repeated observed allocations. The inspector lists every expected probability and observed count, including components outside the displayed projection. |
| C · Spatial localization | Bounded maximum-likelihood estimates in nm. The empirical covariance summarizes their spread. The analytical contour gives a local precision bound under the stated model. |

The results sidebar reports coordinate-wise precision and signed bias. The status card identifies numerical progress, singular configurations and other warnings. Hover over a setting, result name or result value for its explanation. **Help** covers the controls. **Science** follows the derivation. The standalone reading pages also work offline. [User guide](docs/USER_GUIDE.html) · [Scientific walkthrough](docs/SCIENCE_WALKTHROUGH.html)

## Assumptions and interpretation

The planar model uses equal-curvature quadratic excitation minima, a stationary emitter and known background. Conditional on a fixed total count, exposure counts follow a multinomial law. Fixed background holds the per-exposure offset constant. Nominal signal-to-background ratio calibrates that offset at the TCP center and holds it fixed during differentiation.

A regular Fisher inverse describes local sensitivity. Some ring geometries admit distinct positions with identical probabilities. The finite-photon search uses a bounded grid and local refinement. A boundary solution or a competing maximum can affect bias and spread. During interaction, a linearized preview can appear until the numerical fits finish. The experimental basis is described by Balzarotti et al., *Science* 355, 606–612 (2017). [Primary paper](https://doi.org/10.1126/science.aak9913)

## Figures, source data and checks

Export supports SVG, PNG and individual panel files via **Panels · ZIP**. The caption, parameters and figure metadata describe the current preview. **Save data** bundles the three panel CSVs, their column guide and a snapshot. The CSV coordinates carry explicit units. Empty numeric fields denote unavailable quantities.

## Regression tests

Run the JavaScript regression tests from the repository root with Node.js 24. The tests reproduce the expected photon fractions, the first seeded trial and its fitted position. They also check photon conservation across all 320 trials.

```sh
node --test tests/model.test.cjs
```

Snapshots saved by v0.1.0 can be reopened. The standard and refined searches use 31 and 61 grid nodes per axis. When symmetric positions have the same likelihood, refitting an older snapshot can select a different, equally likely position.

For a reproducible issue, include the release, browser version, selected TCP, photon budget, seed and trial number. A snapshot and the affected panel CSV let another reader compare the same fit. [Model](src/model.js) · [Numerical search](src/simulation.js)

## License

First-party code, documentation and artwork are distributed under Apache License 2.0. Bundled fonts retain their own licenses. [License](LICENSE) · [Third-party notices](assets/licenses/THIRD_PARTY_NOTICES.md)

## AI assistance

AI tools assisted with implementation, documentation and regression tests. Human feedback informed revisions to the interface and figures.
