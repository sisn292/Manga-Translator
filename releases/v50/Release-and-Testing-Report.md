# Manga Translator V50 · Release and testing report

12 December 2026 · Version 0.50.0 · Minimum Chrome 138 · Manifest V3

**Decision — hold store submission.** The upload archive is complete. Its extraction, packaged models, main reader workflows and benchmarks were tested. Desktop Chrome installation, update, removal and live browser permissions still need validation. Verify the exact compiled Bergamot source and notices before commercial distribution. No submission, account changes or payments were made in the Chrome Web Store.

## Build and distribution

- [Public V50 release files](https://github.com/sisn292/Manga-Translator/tree/main/releases/v50) · [source commit](https://github.com/sisn292/Manga-Translator/commit/fb6dfa7d7f15ca8f958da446628211d891675c84). Previous branches and history were retained. The repository has editable source and the complete archive split into 58 pieces with a local verification tool. All 128 paths in that commit matched the staged Git object IDs.
- Manga-Translator-V50.zip contains 83 files, 390,560,466 bytes compressed and 520,868,033 bytes expanded. SHA-256 is `e016ee07c65e7333d38dcc600cc1e9fb7c4adc46f9ff06bd3e344a757d60bdbb`.
- Standard ZIP, manifest.json at root, no signing key, installer, tests, store graphics, server or evaluation dataset. Python CRC, independent unzip integrity test, byte-for-byte comparison after extraction and Chrome's pack-extension operation succeeded. Packing only checks a subset of install requirements.
- Both the eight-download backup and the 58-piece repository version rebuilt the same ZIP by SHA-256. The eight-download joiner also rejected a damaged test part. Use only one set of parts at a time.
- The verified V49 baseline was version 0.49.0. All 82 original file paths remain. All ten neural model and metadata hashes in neural/ready.json and 13 translation file entries in translation/sources.json match. No additional translation engine or model downloads.
- The [privacy notice](https://github.com/sisn292/Manga-Translator/blob/main/docs/PRIVACY.md) and [support guide](https://github.com/sisn292/Manga-Translator/blob/main/docs/SUPPORT.md) were opened publicly. The proposed standalone Pages site returned 404. Use the working documents until Pages has been enabled and retested.

## What changed

- The toolbar popup opens with a three-step guide and a full visible-tab capture disclosure. The main control starts or pauses reading. Language, context and remembered corrections are together. First-time shortcut use opens the guide. The reader presents progress, recovery and editing controls without exposing benchmark settings.
- The reader follows page changes, schedules scroll work alongside rendering and limits retained page overlays. It skips unsolicited retries based solely on weak OCR clues. A new check suppresses short, unsupported OCR fragments on patterned backgrounds. Select area and Retry missed are still available. A stricter filter may miss very short, unboxed sound effects.
- Letter removal extends the mask slightly inside light paper to reduce fringes. Model weights, English layout rules and Bergamot decoding remain intact. The main Japanese decoder still uses the full vocabulary, with the prior recovery settings.
- The local worker drops inputs on job completion. It limits retained jobs to six, checks inactive jobs after 90 seconds and prunes old results after five minutes. The patch cache has an eight-entry and 12 × 1,048,576 encoded-character budget. Idle worker shutdown is scheduled after 60 seconds. Releasing a tab cancels its work and evicts its results. The detector, recognition and restoration paths release intermediate tensors.
- The design uses original artwork and an original mark. [IsManga](https://chromewebstore.google.com/detail/manga-translator/oooikipggipaohjibkmoiacmmlilgokn) and [Libre](https://chromewebstore.google.com/detail/libre-manga-translator/ojpfedogijigmfcpckgghdeepmpaikag) informed the review of common reader controls. No competitor artwork or implementation was incorporated. Another listing uses the same generic name. Check publisher identity, distinctiveness and possible confusion before release. No trademark clearance was performed.

## Reproducible comparisons

Runs used Linux Chrome Headless Shell 159.0.8154.59 with local CPU/WebAssembly, the packaged code and a test bridge for extension APIs. Workload, page complexity, cold starts and browser memory vary. All memory figures are sampled proportional set size across observed Chrome processes, including browser overhead. Results are individual runs on a shared host. They do not establish a general speedup or a leak-free session.

| OpenMantra Japanese dialogue, reference text input | V49 | V50 |
|---|---:|---:|
| Usable pairs from 5 titles, 209 page groups | 1,586 | 1,586 |
| Nonempty English / blank output | 1,539 / 47 | 1,539 / 47 |
| SacreBLEU corpus chrF | 31.173 | 31.173 |
| WMT22 COMET-DA × 100 | 70.738 | 70.738 |
| Paired run, seconds total | 61.22 | 62.82 |
| Median seconds per group, translation only | 0.261 | 0.267 |
| Peak Chrome PSS, MiB | 1,125 | 1,201 |

The comparison kept every usable Japanese and English pair, including empty model outputs. A bridge ran the actual translation and page-review routines using Japanese text, geometry and page order. English references were used for scoring only. Every prediction matched V49, including in the separate run against the extracted ZIP. Both versions therefore share the same text COMET evaluation. The FP32 Unbabel/wmt22-comet-da estimator reused cached sentence embeddings. COMET × 100 is a model score, not a percentage of correct translations. The score remains below the desired 80. There was no new human opinion study.

| OpenMantra end-to-end test, 10 actual Japanese pages | V49 | V50 |
|---|---:|---:|
| Matched regions with English | 70/73 | 70/73 |
| Matched among regions with normalised text | 70/72 | 70/72 |
| Matched tall regions | 57/60 | 57/60 |
| Exact nonempty normalised OCR matches | 65 | 65 |
| Character error rate, matched regions | 3.32% | 3.32% |
| Character error rate, all regions | 3.83% | 3.83% |
| Returned overlays / unmatched overlays | 76 / 6 | 75 / 5 |
| End-to-end chrF / COMET × 100 | 30.494 / 68.492 | 30.494 / 68.492 |
| Median time to first result | 2.74 s | 2.77 s |
| Median time to finish a page | 14.69 s | 15.54 s |
| Total elapsed | 158.55 s | 170.81 s |
| Peak Chrome PSS | 1,966 MiB | 1,957 MiB |
| Recorded page errors / external requests | 0 / 0 | 0 / 0 |

Two pages per title were used. One-to-one region assignment maximised overlap using IoU ≥ 0.20 or strong containment with bounded area ratio. Unmatched overlays may include text outside the labels. OCR used Unicode NFKC without punctuation or spaces. There were 19 edits in 572 matched characters and 22 in 575 overall. Height at least 1.4 times width was a proxy for vertical layout. The matched tall group had 11 edits in 471 characters. Explicit horizontal and vertical bubbles were separately exercised on the original demonstration. The per-page median grew by 0.84 s in this comparison. There was no improvement in matched translation quality.

**Text removal.** For 57 comparable local patches the mask grew from 124,037 to 175,720 pixels. All 51,159 previously covered dark pixels remained covered. No changed pixels reached the measured patch edges. This checks retention of previous coverage. The 51,683 extra pixels need visual review on hatching, hair and fine features. These measurements cannot prove perfect removal or absence of artwork damage.

## Interactive and offline tests

- The first trial of the original two-page comic returned two spurious short readings over bicycle details and retried the page for about 31 seconds. After the filter and retry changes the same scene returned only the two real bubbles. No extra recovery scan ran during the observed trial.
- The local test fixture staged the package under a loopback origin, cached its files, stopped the server and set the browser context offline. A missing resource could no longer be fetched. The popup and reader ran with the actual local workers, simulated extension messages and a screenshot bridge. The added fixture and test service worker are absent from the store ZIP. The screenshots show those actual UI states. They do not certify a toolbar installation.
- The two horizontal and vertical lines produced “It's beautiful!” and “I can see the sea!” in 12.36 seconds together. A selected area finished in 1.23 seconds. A same-URL image replacement cleared the first page and returned “Hurry up!” and “It's almost here!” in 8.75 seconds. Original view, editor, selection, pause and close were exercised. No new job ran after pausing. No off-origin requests or page errors were logged.
- With the server closed and browser offline, the extracted Bergamot worker translated five inputs across Japanese, Korean, Simplified Chinese, Traditional Chinese and back to Japanese. All returned English without external requests. Both Chinese examples chose an unnecessary past tense. These are load and language-switch checks, not quality benchmarks for those languages.
- A scroll fixture displayed 48 images in pairs over 24 settled viewports. Eight unique inputs were repeated six times. There were 48 jobs, 40 cache hits, 40 retained page overlays at the end and no recorded external requests or test errors. Sampled peak Chrome PSS was 2,070 MiB, falling to 848 MiB after close. In an earlier rapid-scroll trial only 44 jobs were recorded. Waiting for layout and processing before the next scroll resolved the count in the controlled trial. Very fast scrolling and long chapters of unique illustrated pages still need testing.
- A second fully offline scroll trial used the extracted package on 32 different synthetic vertical Japanese images, two at a time, without cache hits. It produced 32 translations across all 16 viewports in about 91 seconds of accumulated wait time, with no logged test errors or external requests. Sampled peak PSS was 2,073 MiB and the reading 2.5 seconds after closing was 917 MiB. This is a throughput test with simple bubbles. The ten-page test above measures real artwork.
- Existing regression checks passed 1,000 geometry and logic assertions, 50 mocked recovery assertions and 109 application assertions with the release version adjusted. Timeout, cancellation, late message and coordinate checks also passed. Twelve simulated lifecycle checks covered preference preservation, retired-cache cleanup, sender checks, capture gating and tab-session cleanup.

## Security and store review

The manifest has four permissions and no host patterns, optional permissions, persistent content scripts, web-accessible resources or external messaging configuration. The top-frame reader is injected following a user action or same-origin continuation. The worker checks extension identity, frame, HTTP(S) scope and active tab before capture, limits capture frequency and restricts local storage to trusted extension contexts. Selection can capture the whole visible tab before cropping. The policy and store copy disclose this, scrolling and site-address use.

The audit removed an unused dynamic JavaScript fallback and a blob-based OCR worker launcher. The packaged OCR worker path must resolve locally. Extension pages restrict workers, connections and scripts to self, allow packaged WASM compilation, and block object, form, base and frame targets. Model source URLs describe provenance. User-clicked support links open websites. No native messaging, tracking, remote model downloader or external translation endpoint was found in the active path. Test instrumentation saw no external requests. This is a scoped code and runtime review, without independent penetration testing or a complete vulnerability scan of every compiled dependency.

**Outstanding tests.** Full desktop Chrome packing succeeded. Starting a fresh desktop profile stopped before installation because the environment denied the process singleton socket, reporting “socket() failed: Operation not permitted”. Real Chrome toolbar permissions, captureVisibleTab on cross-origin images, offscreen service worker suspension, in-place update, uninstall, minimum Chrome 138, managed profiles, and live sites were not verified. Follow Publication-Instructions.md. No Web Store validation or approval has occurred.

## Evidence and reference material

The publication kit's evidence folder contains test summaries, per-page timings, mask comparisons, package hashes and offline test logs. It excludes the dataset pages, reference text, model used to score COMET and signing material.

- [Google listing requirements](https://developer.chrome.com/docs/webstore/program-policies/listing-requirements), [listing fields](https://developer.chrome.com/docs/webstore/cws-dashboard-listing) and [image specifications](https://developer.chrome.com/docs/webstore/images)
- [Manifest V3 requirements](https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements), [remote hosted code](https://developer.chrome.com/docs/extensions/develop/migrate/remote-hosted-code), [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab) and [offscreen document](https://developer.chrome.com/docs/extensions/reference/api/offscreen)
- [Permission limits](https://developer.chrome.com/docs/webstore/program-policies/permissions), [data handling FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), [Limited Use](https://developer.chrome.com/docs/webstore/program-policies/limited-use) and [privacy fields](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy)
- [OpenMantra](https://github.com/mantra-inc/open-mantra-dataset) and [COMET metric](https://huggingface.co/Unbabel/wmt22-comet-da)
