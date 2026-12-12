# Manga Translator V50

This directory contains the complete offline extension in 58 numbered segments. The files are slices of one standard ZIP, split to fit repository file limits. No part is downloaded or executed at translation time.

1. Download and extract the [repository ZIP](https://github.com/sisn292/Manga-Translator/archive/refs/heads/main.zip).
2. Open Rebuild.html **locally** and select all 58 files in the adjacent package directory. The page checks their SHA-256 hashes, joins them locally and offers the ZIP for download. No network access or installer is needed for this step.
3. Extract the saved ZIP into an empty folder. Check that manifest.json is at its root. In chrome://extensions, enable Developer mode and use Load unpacked on that folder. Do not load the source directory or upload the repository ZIP.

On macOS or Linux, this equivalent command can be run from the extracted releases/v50 folder.

    cat package/V50.??? > Manga-Translator-V50.zip
    shasum -a 256 -c SHA256SUMS.txt

The source view includes the editable extension files and notices. Larger unmodified runtime dependencies, model weights and icons are available in the verified ZIP. The inventory records the hash of every installed file. The source files of the MPL browser adapter are included alongside the packaged runtime. See source/THIRD-PARTY.txt for source availability and upstream licences.

The artwork in the sample comic is original generated artwork with separately typeset dialogue. The screenshots use the working popup and reader in a Chrome Headless Shell fixture with a simulated extension messaging bridge. Real local models produced the displayed English.

Before public release, finish desktop Chrome install, update, capture and removal tests and verify source availability for the supplied translation runtime.

## Release checks

Read the [test report](Release-and-Testing-Report.md) and [third-party licensing review](Third-Party-Licensing.md) before distributing this build. The [score comparison](quality.json) uses all 1,586 reference pairs. The assets directory includes text-free promotional alternatives for the store.
