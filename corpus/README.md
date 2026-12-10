# Optional Tatoeba corpus pack

No third-party sentences are included in the distributed extension. Running the optional installer obtains text from Tatoeba (https://tatoeba.org/en/downloads), contributed by its community, under CC BY 2.0 France (https://creativecommons.org/licenses/by/2.0/fr/). Some original sentences may also be CC0 or public domain. The pack conservatively retains attribution under CC BY.

Each stored row contains the original source text, English translation, source sentence ID and English sentence ID. Authors and original records can be located at https://tatoeba.org/en/sentences/show/SENTENCE_ID using either ID. Importing filters, deduplicates and trims the records; it does not verify their linguistic correctness. The imported content stays on the user's computer. Do not redistribute packs without retaining these notices and source identifiers. No OpenSubtitles corpus is included.

Install Python 3.9+ if needed. From the extracted extension folder run:
    py install-corpus.py
On systems without the Windows py launcher, use python instead.

If a particular download fails, go to the Tatoeba downloads page, choose Sentence pairs, source Japanese/Korean/Mandarin Chinese, translation English, and download the TSV. Then use, for example:
    py install-corpus.py --language ko --file "download.tsv"

Use ja, ko or zh as appropriate. Mandarin Chinese text is shared by simplified and traditional modes through exact script matching; no automatic script conversion. Actual counts are printed during import. Reload the extension afterward.
