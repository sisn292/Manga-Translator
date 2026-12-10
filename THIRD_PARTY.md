# Third-party dependencies

Bundled Tesseract.js and Tesseract.js-core runtime files, obtained from the public ChromMangaTranslator repository's lib/ directory. Git blob hashes match the fetched source copies; independently comparing them to official package release digests is still required before Chrome Web Store distribution.
Upstream: https://github.com/naptha/tesseract.js and https://github.com/naptha/tesseract.js-core (Apache-2.0). Core license text in vendor/LICENSE-tesseract-core.txt also contains the Apache-2.0 license applicable to Tesseract.js. The vendored minified files reference generated license notices not present in the retrieved repository; verify all transitive notices against the official package before commercial redistribution. 
Language data: https://github.com/tesseract-ocr/tessdata_fast (Apache-2.0), copied unmodified from the upstream repository. License in vendor/lang/LICENSE.txt.
Chrome's Translator model is supplied by Chrome and is not distributed by this project.
No Libre Manga Translator application source, branding or models copied.

V14.1 locally modifies vendor/tesseract.min.js: guard submission after worker termination and propagate the asynchronous send rejection to the caller. The original source hash no longer matches this patched file. Other OCR assets are unchanged.
