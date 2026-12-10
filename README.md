# Manga Translator V14 — Local engine (experimental)

A single Translate this page button, with English output and optional original-language selection. This branch bundles the OCR JavaScript/WebAssembly runtime and seven trained-data files; no batch scripts, Python, Ollama, accounts, API keys or hosted AI service. Requires desktop Chrome 138+ with the built-in Translator API. The first use may open a one-time language-download page. No engine tab stays open afterwards.

## Installation
Download this branch as ZIP, extract it, open chrome://extensions, enable Developer mode, click Load unpacked and select the inner folder containing manifest.json (the archive root). Open a comic website and click Translate this page. If Chrome requests language preparation, press Prepare translation once and return to the comic. The engine processes readable source pixels with overlapping tiles and limited lookahead, otherwise uses visible-tab capture. Auto mode can confuse Japanese text containing only kanji with Chinese; choose Japanese under Language settings when needed.

## Design and changes
Independent application code, with the existing V3 reader adapted for local processing. OCR uses bundled Tesseract LSTM language data (including vertical Japanese and Chinese), a sparse page pass, connected-component candidate bubbles and targeted crop fallback. Text-only translation is delegated to Chrome's local Translator API. OCR coordinates are used to locate real text. Regions are rendered only when recognition is sufficiently confident and a conservative light-paper cleanup patch succeeds. Unsupported/complex backgrounds are left intact. Translations appear incrementally, repeated image/text results are cached in memory, and progress includes elapsed time. The hidden document uses image load/error events instead of decode() to avoid a known offscreen failure. The original image is not overwritten.

## What this is not
Not a proven improvement over Libre, and not a validated Chrome Web Store build. The detector is heuristic, not RT-DETR; no neural PaddleOCR/Pororo/Manga OCR or LaMa is integrated. Model readiness, actual OCR/translation latency, recognition quality and browser compatibility require end-to-end testing. The 5–10 second target is not a measured result. A 90-second safety budget is not a speed target. No real-comic benchmark was completed.

## Validation
18 pure JavaScript checks of language routing, confidence rejection, box overlap, synthetic bubble detection and conservative paper cleanup were executed when creating logic.js. Runtime and language Git blob SHA values were verified against their retrieved source copies. Full WebAssembly and Chrome Translator execution were not performed in the development environment. Do not claim production readiness or publish commercially before testing runtime provenance/licensing, browser loading, and live translations.

## References
- Libre Manga Translator (AGPL): https://libre.mangatl.asia/ — trained detection, specialist OCR, WebGPU, inpainting. Uploaded package inspected; no Libre code or assets copied.
- ComicTL: https://github.com/kiuyha/ComicTL — browser-local stage separation.
- ChromMangaTranslator: https://github.com/boono96/ChromMangaTranslator — bundled Tesseract, offscreen image-load and serialization architecture. Read its offscreen script and README; only the third-party Tesseract runtime files were reused, with matching Git blob hashes. No application source copied.
- Manga-translation: https://github.com/M3MONs/manga-translation — modular ONNX detector/OCR/translation/inpainting pipeline.
- Chrome Translator: https://developer.chrome.com/docs/ai/translator-api

Third-party runtime attribution and Apache license text are in vendor/. See THIRD_PARTY.md. No copyrighted manga pages or competitor brand assets are included.

### Additional native OCR diagnostic (not the browser pipeline)
Native Tesseract on a user-supplied Chinese manga screenshot: sparse whole-page pass took approximately 0.89 s and included substantial recognition errors. Three manually cropped vertical regions, enlarged 3x, took 0.22, 0.35 and 0.40 s respectively using the combined Chinese vertical language models. The recognised text contained errors. These are diagnostic timings on the development machine, not V13 browser speed or translation accuracy. The screenshot is not redistributed. Six authored JavaScript files were syntax-parsed after publication.

## V14 changes
Adds a vertical-model page pass for Japanese/Chinese, targeted bubble OCR at higher resolution, tight text-coordinate masks, small/edge-connected bubble recovery, duplicate suppression, and rejected-attempt reporting. The candidate cap is 40 per crop, not 18. OCR remains Tesseract, not a trained manga detector or specialist neural OCR; the second page pass may increase latency. No promise of complete page coverage or faster speed. Browser benchmarking is required. For best results choose the original language rather than Auto.

### V14.1 worker hotfix
Guard against submitting an OCR job to a terminated worker, handle asynchronous worker message failures, and pass pre-encoded image bytes rather than a canvas to OCR. This targets the reported `Cannot read properties of null (reading 'postMessage')` crash. Syntax validation only; live browser reproduction is still required.
