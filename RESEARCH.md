# Design research and engineering decisions

## Scope
Independent implementation inspired by public product behavior and public repository documentation. No proprietary IsManga source, service credentials, endpoints, private APIs, or paid quota bypasses were inspected or copied. No third-party repository implementation was copied. The three GitHub projects were studied through their README documentation, not executed or benchmarked. IsManga was studied through its product/Chrome listing and feature pages, not an unpacked extension. It is therefore a functional comparison rather than a binary/source reverse engineering audit.

| Public reference | Documented approach | Adopted concept / difference |
|---|---|---|
| [IsManga Manga Translator](https://chromewebstore.google.com/detail/manga-translator/oooikipggipaohjibkmoiacmmlilgokn) and [features](https://ismanga.com/features) | In-page translation, original/translated switching, screenshot mode, paid plan | Active-page screenshot capture, original toggle, own local implementation without a hosted credit service |
| [Lin-2352/Free-Manga-Translator](https://github.com/Lin-2352/Free-Manga-Translator) | Local eight-stage OCR/layout/translation/inpainting pipeline, adaptive job scheduling, cache, browser extension | Bounded local queue and cache; smaller dependency footprint, but no separate detector or inpainting |
| [QuangTQV/Manga-Translator-Extension](https://github.com/QuangTQV/Manga-Translator-Extension) | Local backend, multiple LLM providers, on-scroll translation, story context, manual correction, optional inpainting | Configurable local vision model, glossary, context, manual correction; no accounts or provider rotation |
| [PanoraTL/extension](https://github.com/PanoraTL/extension) | RT-DETR-v2 detector, Gemini OCR/translation, live overlays, batching and caching | Overlay rendering and image/settings cache; one local model rather than a specialized detector and remote service |

Reference API documentation: [Ollama vision](https://docs.ollama.com/capabilities/vision), [structured outputs](https://docs.ollama.com/capabilities/structured-outputs), [Chrome extension permissions](https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions). Model choices are Qwen 2.5-VL and Qwen 3-VL local tags. Model weights are downloaded via Ollama, not bundled with this code; review their applicable license/terms for commercial redistribution.

## Differentiation and tradeoffs
The first release prioritizes simple setup, privacy, reversible editing and transparent control over artwork restoration and offscreen speed. These are design targets, not proof that Manga Translator is superior in accuracy, latency or features. The reference projects already provide sophisticated capabilities that this version does not implement. Single-model vision inference is simpler than a dedicated OCR/detection pipeline but can produce poor coordinates and missed text.

## Next engineering milestones
1. **Benchmark:** manually annotate a legally usable corpus of Japanese, Korean and Chinese panels, compare precision/recall of detected text and box IoU, translation adequacy and naturalness (human evaluation), speed, and memory usage. Track failures by text direction and bubble style.
2. **Improve localization:** add an optional dedicated comic text/bubble detector (check code/model licenses) and script-aware OCR; retain region crop translation and context glossary. Compare against the same validation set.
3. **Improve layout:** selective text masks, inpainting (with original view preserved), artwork-aware background sampling and better font fit. Add manual move/resize by drag and undo/redo.
4. **Reading performance:** safe viewport lookahead where authorized image access is available, adaptive queue with deduplication across crops, persistent opt-in per-story glossary, robust lazy-load navigation.
5. **Distribution:** signed Chrome Web Store extension, privacy policy, security review, installer, optional authenticated cloud backend and usage/cost controls if a commercial service is desired. Benchmark before claiming superiority.
