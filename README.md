# Manga Translator

**V50 · Chrome Web Store release candidate**

Read Japanese, Korean and Chinese comics in English. The browser extension runs OCR, translation and cleanup on the device. It needs no native host, account or additional model downloads.

[Release files and setup](releases/v50/) · [Support](docs/SUPPORT.md) · [Privacy policy](docs/PRIVACY.md) · [Dependency notices](releases/v50/source/THIRD-PARTY.txt)

## Use V50

Download the repository ZIP and extract it. Open **releases/v50/Rebuild.html** locally in Chrome or Edge. Select every numbered file in the **package** folder, then save and extract the verified extension ZIP. Load the folder containing manifest.json in Chrome's Developer mode.

The source view and older root-level extension folder are not install targets for V50. The V50 archive contains all the models, executable dependencies and the manifest at its root. It is a candidate for desktop testing. No store submission is implied.

## Reading

Open a comic on a normal website, select a language and press **Translate visible**. The reader can capture the entire visible tab before cropping. Page processing stays local. Press the same button to pause. Hold **O** to compare the original. Choose **Select area** to read a missed bubble.

## Earlier versions

All earlier version branches and the [previous main tree](https://github.com/sisn292/Manga-Translator/tree/f4c1faa6000b3071a5429adcf68ca93b8c12d5d3) remain available. Legacy root-level server files belong to an earlier prototype and are not used by V50.
