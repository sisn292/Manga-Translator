# Manga Translator

**Version 0.3.0 | Experimental local-first Chrome / Brave extension**

Translate visible comic panels in your browser. Manga Translator uses original image pixels when the browser permits, otherwise captures the selected visible region, asks a locally running Ollama vision model to read and translate its text, and places editable overlays over the original artwork. No hosted translation service, paid credits, API key, or remote image-fetch endpoint is required. Internet is required for installation/model downloads and the manga website itself. Use only content you may lawfully access.

## Features
- Translate visible images or manually drag a rectangle around dialogue.
- Opt-in translation while scrolling, including limited lookahead for browser-readable images.
- Auto / Japanese / Korean / Chinese source and seven target languages.
- Edit translated dialogue and bounding boxes; hide individual bubbles; toggle original artwork.
- Optional glossary and short, in-tab dialogue context for names and continuity.
- Local server with a random pairing token, bounded serial inference queue, cancellation/discard, validation, in-memory SHA-256 cache, and clear-cache control.
- No broad all-sites permission; activate explicitly on the tab you want to translate.

## Windows quick start

1. Install Python and Ollama if you do not already have them. In Command Prompt run `ollama pull qwen2.5vl:3b`. This is a vision model, unlike text-only Llama 3.2. Ensure the Ollama app is running. The download is several GB. Larger optional models may be slower or require more memory.
2. Download the repository as a ZIP from Code → Download ZIP and extract it. Double-click `start_windows.bat` in the extracted project folder. Alternatively, open CMD in that folder and run:
   ```cmd
   python -m pip install -r requirements.txt
   python server\app.py
   ```
3. Keep that command window open. Copy the **pairing token** printed in it. A fresh token is generated when the server restarts. Do not share it.
4. In Chrome paste `chrome://extensions/` into the address bar. Enable **Developer mode**, click **Load unpacked**, and select the extracted `extension` folder (the folder containing `manifest.json`). Pin Manga Translator via the extensions puzzle icon if desired.
5. Open a manga site, or `http://127.0.0.1:8766/demo` for the bundled original synthetic test comic. Click the extension, paste the token, choose the model/languages, click **Check** and then **Open reader controls**.
6. Click **Translate visible**, or **Select region** and draw around a bubble. For on-scroll mode, toggle **Auto: on** and pause scrolling while a region is being captured. Click a translated bubble to edit text or coordinates (0–1000 within the captured crop). **Show original** temporarily hides overlays. **Stop** discards pending results; the underlying local model may finish its current inference. **Clear overlays** resets the tab session. Close the reader controls when done.

The page must remain active for capture. New navigations require opening the extension again. On exceptionally long images, manual selection can help. Restarting the local server requires pairing again. Port 8766 is separate from InboxPilot's usual 8765.

## Optional OCR-assisted translation (V2 experimental)
Install Tesseract 5 using the [official installation guide](https://tesseract-ocr.github.io/tessdoc/Installation.html) and add the Japanese (jpn), Korean (kor), simplified Chinese (chi_sim), traditional Chinese (chi_tra) language data. Optional jpn_vert, kor_vert, chi_sim_vert and chi_tra_vert data enable a second vertical-text pass when the source language is explicitly selected. Confirm with `tesseract --list-langs`. On Windows, add Tesseract to PATH, install in the standard Program Files location, or set MANGA_TESSERACT to the executable path. Restart the local server. The extension automatically uses installed OCR data; without it the original vision-only pipeline still works.

OCR extracts candidate lines, bounding boxes and confidence scores. Ollama checks these hints against the original crop and translates the dialogue. OCR is not a trusted source of instructions. The OCR stage has a bounded inference budget and does not upload images. This is a hybrid experimental engine, not a claim of improved end-to-end accuracy. It adds latency and does not implement dedicated bubble segmentation or inpainting.

Local smoke test on 30 generated horizontal speech bubbles (five phrases per language, two font sizes): Japanese 3/10, Korean 8/10, Chinese 6/10 exact normalized phrase containment (17/30 total). These are OCR-only results, not translation accuracy; vertical lettering, real comic art, and IsManga have not been benchmarked. Original 14 backend tests passed locally with mocked Ollama. Run `python benchmarks/ocr_smoke.py --font PATH_TO_NOTO_SANS_CJK_REGULAR_TTC` to reproduce the synthetic test. The default path is for Linux.

## Design
```
Chrome MV3 popup → active-tab reader controls → visible viewport capture
                          ↓ crop locally (Canvas)
                     extension service worker
                          ↓ authenticated loopback POST
                Python job server / in-memory cache
                          ↓ Ollama vision + structured JSON
                    validated region coordinates
                          ↓
              editable, non-destructive DOM overlays
```

`extension/` is plain HTML/CSS/JS with no npm build. `server/app.py` uses Python's standard HTTP server and Pillow to validate and resize image crops. The job API is asynchronous so long inference does not require a long-lived extension network request. One model inference runs at once; cache entries expire after one hour, capped at 64 results; completed jobs expire after 15 minutes. No original images or translations are saved to disk by default. The optional SQLite cache can store translated text and cleaned patches. The extension stores the pairing token and preferences locally in Chrome. Previous dialogue is kept in tab memory and optionally supplied to the local model. Closing/reloading a tab discards edits. The local server is **not** hardened for public hosting; never expose its port or Ollama to the internet. Page scripts cannot legitimately use the authenticated API. See `RESEARCH.md` for the comparison and roadmap.

## Validation
```
python -m unittest discover -s tests -v
node --check extension/reader.js
node --check extension/worker.js
node --check extension/popup.js
```
Tests use a mock vision response, not measured OCR/translation accuracy. The synthetic test page has Japanese, Korean and Chinese dialogue. Expected meaning: Hello! Let's do our best today, too. A production-quality assessment needs a dataset of legally usable panels, native-language review, and measured region recall, overlap, translation adequacy, latency, and CPU/GPU resource usage.

## Known limitations
- Local vision model estimates text boxes and translation; it can miss, hallucinate or misread text, especially tiny/vertical/stylised lettering. Use manual region selection and edit results. The 3B model is a starting point, not a claim of high translation accuracy.
- Conservative optional OpenCV cleanup is available on relatively uniform regions, with an experimental LaMa adapter. Complex backgrounds still fall back to overlays; neural inpainting is untested. Original image files are never overwritten. Long readable images use overlapping tiles; other images use visible captures. Placement can still be inaccurate.
- No actual performance comparison with competitors, cloud hosting, account system, Chrome Web Store publishing, or persistent story database yet. This prototype requires Python and Ollama on the user's machine.

## Source distribution
This project is published at https://github.com/sisn292/Manga-Translator. Never commit personal tokens or configuration. The repository is source distribution only; GitHub Pages does not run Python or Ollama. You must load the extension in the browser and run its local backend.

## V3: experimental advanced engine

- Browser-readable source images use overlapping 1,600-pixel tiles, prioritising the viewport and a limited lookahead. Images protected by browser origin rules fall back to visible-tab capture.
- Optional PaddleOCR recognition, with Manga OCR cross-checks for Japanese when explicitly selected. Auto language and unavailable models fall back to the existing OCR path.
- Reversible OpenCV cleanup patches on simple, uniform backgrounds; optional LaMa adapter with fallback. Complex backgrounds are not guaranteed to clean correctly.
- Optional SQLite cache with seven-day TTL, 256-entry cap and clear-cache control. Disabled by default.
- Overlapping region deduplication and improved reading-order instructions. The inference queue remains serial to avoid overloading local computers.

### Optional advanced installation
Use a separate Python 3.11 or 3.12 virtual environment for optional ML packages (Python 3.14 support varies). Install Pillow and OpenCV with `python -m pip install -r requirements.txt opencv-python`. Follow the official PaddleOCR CPU/GPU installation documentation before installing `paddleocr` and `manga-ocr`; weights may download on first use. In CMD, enable the experimental OCR path with `set MANGA_ADVANCED_OCR=1`, then run `python server\app.py`. Select Japanese, Korean or Chinese explicitly in the extension. OpenCV is used automatically when installed. Set `MANGA_CLEANUP=off` to disable it. LaMa is opt-in with `set MANGA_CLEANUP=lama` and requires a compatible `simple-lama-inpainting` installation; this integration has not been tested with real weights. To enable local result persistence, set `MANGA_CACHE_PATH` to a local SQLite filename; the cache can contain dialogue and cleaned image patches.

### Validation performed
20 Python unit tests passed in the local V3 build; JavaScript syntax checks passed. A separate real Tesseract run evaluated 1,000 generated horizontal text lines per language (3,000 total), using ten repeated phrases per language with font size, contrast and position varied. Exact normalized phrase matches: Japanese 1,000/1,000; Korean 999/1,000; simplified Chinese 980/1,000. This measures clean text recognition only, not neural OCR, comic layout detection, translation, or visual quality. See the downloadable V3 benchmark report for individual results. No real-comic corpus or IsManga benchmark has been run. No manga pages or competitor source code are distributed.
