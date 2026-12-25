# Third-party components

| Component | Used for | Licence |
|---|---|---|
| [Preact](https://preactjs.com) | Interface, bundled in `js/roundtable-main.js` | MIT, © Jason Miller |
| [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) | Headings, `css/fonts` | SIL Open Font License 1.1, text in `css/fonts/LICENSE-Bricolage.txt` |
| [MediaPipe Selfie Segmentation](https://www.npmjs.com/package/@mediapipe/selfie_segmentation) 0.1.1675465747 | Finds the outline of the person for backgrounds, `js/seg`, loaded only when a background is chosen. `graph.tflite` is `selfie_segmentation.binarypb` under a name every web server delivers | Apache License 2.0, © Google, text in `js/seg/LICENSE.txt` |
| [PDF.js](https://mozilla.github.io/pdf.js/) 6.5.438 | Shows PDF files in the browser, `js/parts/pdf.*` and `js/pdf`, loaded only when a PDF is opened. Its fonts and character maps carry the extra ending `.ttf`, a name every web server delivers | Apache License 2.0, © Mozilla; fonts Foxit (BSD) and Liberation (SIL OFL 1.1); OpenJPEG, JBIG2 and QCMS under their own licences, texts in `js/pdf` |

Everything else, drawings and shaders included, is part of Round Table.
