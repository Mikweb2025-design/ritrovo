# Third-party components

| Component | Used for | Licence |
|---|---|---|
| [Preact](https://preactjs.com) | Interface, bundled in `js/roundtable-main.js` | MIT, © Jason Miller |
| [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) | Headings, `css/fonts` | SIL Open Font License 1.1, text in `css/fonts/LICENSE-Bricolage.txt` |
| [MediaPipe Selfie Segmentation](https://www.npmjs.com/package/@mediapipe/selfie_segmentation) 0.1.1675465747 | Finds the outline of the person for backgrounds, `js/seg`, loaded only when a background is chosen. `graph.tflite` is `selfie_segmentation.binarypb` under a name every web server delivers | Apache License 2.0, © Google, text in `js/seg/LICENSE.txt` |

Everything else, drawings and shaders included, is part of Round Table.
