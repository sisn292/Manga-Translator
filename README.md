# Manga Translator

**Version 0.1.0 | Local-first Chrome / Brave extension prototype**

Translate visible comic panels in your browser. Manga Translator captures only the selected or detected visible region for processing, asks a locally running Ollama vision model to read and translate its text, and places editable overlays over the original artwork. No hosted translation service, paid credits, API key, or remote image-fetch endpoint is required. Internet is required for installation/model downloads and the manga website itself. Use only content you may lawfully access.

## Features
- Translate visible images or manually drag a rectangle around dialogue.
- Opt-in translation while scrolling (visible regions only; no offscreen chapter prefetch).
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

`extension/` is plain HTML/CSS/JS with no npm build. `server/app.py` uses Python's standard HTTP server and Pillow to validate and resize image crops. The job API is asynchronous so long inference does not require a long-lived extension network request. One model inference runs at once; cache entries expire after one hour, capped at 64 results; completed jobs expire after 15 minutes. No original images or translations are saved to disk by this application. The extension stores the pairing token and preferences locally in Chrome. Previous dialogue is kept in tab memory and optionally supplied to the local model. Closing/reloading a tab discards edits. The local server is **not** hardened for public hosting; never expose its port or Ollama to the internet. Page scripts cannot legitimately use the authenticated API. See `RESEARCH.md` for the comparison and roadmap.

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
- White overlays cover text; no neural inpainting, original image modification or artwork-aware typesetting is implemented. Complex layouts and images obscured by other site UI may not align perfectly. Very long webtoons are processed in visible crops; there may be overlap or gaps between captures.
- No actual performance comparison with competitors, cloud hosting, account system, Chrome Web Store publishing, or persistent story database yet. This prototype requires Python and Ollama on the user's machine.

## Source distribution
This project is published at https://github.com/sisn292/Manga-Translator. Never commit personal tokens or configuration. The repository is source distribution only; GitHub Pages does not run Python or Ollama. You must load the extension in the browser and run its local backend.
