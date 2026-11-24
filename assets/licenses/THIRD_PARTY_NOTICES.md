# Third-party notices

The application ships five webfont programs. A standalone SVG export embeds the selected face and its complete notice in SVG metadata. Raster PNG exports contain the rendered lettering. The files in this project include all notices needed to read the font terms offline.

| Display choice | Program and provenance | Notice |
| --- | --- | --- |
| DejaVu Sans, DejaVu Serif, DejaVu Sans Mono | DejaVu 2.35 WOFF subsets. The DejaVu Sans program credits both Bitstream and Tavmjong Bah. | [DejaVu, Bitstream Vera and Arev notices](DejaVu.txt) |
| Explorer Math Serif | Derived from the STIXGeneral-Regular 1.0.0 subset supplied in WOFF form. The original font was released by the STI Pub Companies, with portions from MicroPress and Elsevier. The underlying Matplotlib distribution converted OpenType to TrueType. This project changed the subset’s primary family, full, unique and PostScript identifiers and added a license record. The glyphs and horizontal metrics are preserved. | [STIX conversion notice, credits and OFL 1.1](STIX.txt) |
| Computer Modern Sans | Basil K. Malyshev's BaKoMa-CM `cmss10`, 1.1/12-Nov-94, supplied as a WOFF subset. The notice includes the original font location and redistribution statement. | [BaKoMa Fonts Licence](BaKoMa.txt) |

Matplotlib provides the accompanying font notices. The alternate plot style uses selected Matplotlib `tab10` color values. The color-blind mode uses contrast-adjusted categorical colors from the MINFLUX explorer family. The mathematical equations are rendered as vector paths. [Bundled Matplotlib license](Matplotlib.txt) · [Upstream notices](https://matplotlib.org/3.10.8/project/license.html)

The seeded sampling streams use Tommy Ettinger’s Mulberry32 integer recurrence with per-trial initialization. The author dedicated the original algorithm implementation to the public domain under CC0 1.0. [Original implementation and dedication](https://gist.github.com/tommyettinger/46a874533244883189143505d203312c) · [CC0](https://creativecommons.org/publicdomain/zero/1.0/)

The downloadable application consists entirely of local static HTML, embedded JavaScript, CSS, font programs and resources. The app icon uses original vector elements. All position clouds, photon allocations and figure examples are computed from the included simulation.
