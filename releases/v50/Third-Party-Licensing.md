# Manga Translator V50 · Third-party licensing review

12 December 2026 · Scope limited to the distributed version 0.50.0 archive and store assets.

**Sign-off is pending.** The named upstream licences generally allow commercial redistribution subject to their terms. I found no express noncommercial-only condition for the listed runtime models on the reviewed publisher pages. A model card does not establish the rights to all training material, and a compiled file alone does not identify every linked library. This inventory is a technical review. Obtain qualified legal advice where the chain of rights is uncertain.

## Release decision

1. **Verify the corresponding source for the compiled Bergamot engine now.** The inherited notice identifies [this Codeberg revision](https://codeberg.org/mkljczk/bergamot-translator/src/commit/be5fc207aa56a894ea258a6adc54464f737a7558) and npm 0.4.16. The npm project identifies MPL-2.0. I could not independently retrieve the recorded revision or confirm that it rebuilds the shipped WASM. The upstream pointer in THIRD-PARTY.txt therefore remains unverified. This also matters for the public repository copy.
2. From an unrestricted connection, fetch the exact source recursively including submodule revisions, build configuration and local patches. Check its npm provenance against the packaged runtime. Archive the corresponding source and notices at a stable public URL, verify access when signed out and link it from THIRD-PARTY.txt. If the revision is incorrect or unavailable, obtain the exact sources from the distributor or rebuild from a verifiable revision and retest before distribution. A generic upstream link alone cannot establish that obligation.
3. Reconcile the build's linked dependencies and copyright notices against the final toolchain, including the Tesseract cores, Bergamot runtime and ONNX build. Retain any additional required NOTICE and attribution files. For changes to the distributed ZIP, rebuild hashes, backups and regression results. Do not sign an unconditional rights declaration solely on the strength of this report.

## Components and obligations

| Shipped component | Declared licence and evidence | Files and review |
|---|---|---|
| Bergamot browser runtime, @mkljczk/bergamot-translator 0.4.16 | [npm](https://www.npmjs.com/package/%40mkljczk/bergamot-translator) · MPL 2.0 · [upstream](https://github.com/browsermt/bergamot-translator) | notices/Bergamot-MPL-2.0.txt. The readable modified browser adapter is included in translation/runtime/bergamot-browser.js and the public source directory. Keep it under MPL and disclose its source. See the outstanding compiled-engine check above. |
| Mozilla Firefox Translations to English | [Mozilla Translations](https://github.com/mozilla/translations) · MPL 2.0 for the supplied models | Japanese, Korean and Simplified Chinese 2.1, Traditional Chinese 2.0. Thirteen model, vocabulary and shortlist files match the listed hashes. translation/sources.json gives the exact URLs and versions. The package includes the supplied files and notices/Mozilla-models-MPL-2.0.txt. Preserve access to the covered files in source form and any later modifications. |
| Tesseract.js and Tesseract.js-core 5.1.1 | [JavaScript](https://github.com/naptha/tesseract.js) · [core](https://github.com/naptha/tesseract.js-core) · Apache 2.0 | Both SIMD and standard LSTM WASM bundles are included. Local path, worker startup, dynamic fallback and termination changes are described in THIRD-PARTY.txt. Keep vendor and notices licence texts, credits and change notices. |
| Tesseract language data | [tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast) · Apache 2.0 | Japanese and vertical Japanese, Korean, and Simplified and Traditional Chinese with both vertical variants. Seven traineddata files and vendor/lang/LICENSE.txt. |
| ONNX Runtime Web 1.22.0 | [Microsoft](https://github.com/microsoft/onnxruntime/tree/v1.22.0) · MIT plus third-party terms | neural/runtime contains the browser WASM build. Keep notices/ONNX-Runtime-MIT.txt and notices/ONNX-Runtime-ThirdPartyNotices.txt. |
| RT-DETR comic text and bubble detection | [ogkalu](https://huggingface.co/ogkalu/comic-text-and-bubble-detector) · Apache 2.0 model card | neural/detector.onnx. Retain publisher credit, licence, any applicable notices and modification disclosures. |
| PP-OCRv5 mobile text recognition | [PaddlePaddle multilingual](https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_rec_onnx) and [Korean](https://huggingface.co/PaddlePaddle/korean_PP-OCRv5_mobile_rec_onnx) · Apache 2.0 model cards | neural/cjk and neural/ko ONNX files, supplied YAML and extracted dictionaries. Extraction is disclosed. |
| Manga OCR recognition | [kha-white](https://huggingface.co/kha-white/manga-ocr-base) and [ONNX Community](https://huggingface.co/onnx-community/manga-ocr-base-ONNX) · Apache 2.0 model cards | Encoder, decoder, configuration and vocabulary. The inherited encoder's signed convolution weights and zero point were shifted equally to support an unsigned kernel. Preserve that disclosure. |
| LaMa artwork restoration | [Carve ONNX export](https://huggingface.co/Carve/LaMa-ONNX) and [original project](https://github.com/advimman/lama) · Apache 2.0 | neural/lama.onnx. The inherited storage conversion uses half-precision arrays cast to full precision for inference. Preserve that disclosure. |
| Browser shims and linked native libraries | Mixed MIT, BSD-style, Apache 2.0, zlib, IJG and other component terms | Preserve vendor/*.LICENSE.txt, notices/*.txt and the complete THIRD-PARTY.txt. See the detail below. |

The ten files specified in neural/ready.json matched the release inventory. The inventory records packaged hashes, not independent upstream signatures. Retain copies of the precise model cards, repository revisions and publisher licence terms when freezing the release, particularly for third-party conversions.

## Runtime dependencies and notices

The production ZIP includes the original notices and an additional notices/Additional-dependencies.txt. The supplemental file covers Leptonica, Independent JPEG Group software, GIFLIB, libpng, TIFF, WebP and its patent grant, zlib, OpenLibm, Emscripten, buffer, ieee754, base64, intgemm, Marian, ssplit-cpp, SIMD, fmt, spdlog, yaml-cpp, ruy and SentencePiece. It includes upstream build dependencies conservatively even when linking may have removed their code. The vendor and notices directories also credit JavaScript dependencies including bmp-js, idb-keyval, is-electron, regenerator-runtime, wasm-feature-detect and zlib.js.

The ssplit-cpp notice distinguishes Apache-licensed code from separate Moses prefix data. No external prefix dataset is shipped as a standalone file. Confirm linked data when reviewing the actual source build. Keep the IJG acknowledgement that this software is based in part on the work of the Independent JPEG Group.

- [MPL 2.0](https://www.mozilla.org/en-US/MPL/2.0/) and [Mozilla FAQ](https://www.mozilla.org/en-US/MPL/2.0/FAQ/) cover distribution of the affected files and source availability. Preserve the notices and make covered source and changes available to recipients under MPL terms. The rest of a larger work may have different terms.
- [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0) requires retaining the licence, relevant notices, identifying modifications and reproducing applicable upstream NOTICE material. It does not grant general trademark permission. The full licence is available in vendor/lang/LICENSE.txt.
- Preserve the complete copyright, permission, attribution and disclaimer texts for MIT, BSD-style and other components. Maintain these files inside every repackaged version.

## Assets and evaluation

The demonstration uses an original generated illustration with separately typeset Japanese dialogue and a custom vector mark. The store screenshots use the working reader and popup with that illustration. No commercial manga pages, competitor branding or benchmark pages are included in the marketing package. The font files used for rendering are not redistributed as fonts. Avoid implying association with another product named Manga Translator. Confirm publisher identity and rights to the original extension code.

OpenMantra and the COMET scoring model were used for evaluation only. No reference translations, dataset pages, evaluation checkpoints or commercial manga examples are shipped with the extension. Do not repurpose evaluation artwork as store material.
