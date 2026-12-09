# V3 measured validation

Synthetic Tesseract horizontal-line recognition, 1,000 lines per language, ten repeated phrases per language with randomized font sizes, contrast, and x-position.

| Language | Exact normalized matches | Character error rate |
|---|---:|---:|
| Japanese | 1000/1000 | 0% |
| Korean | 999/1000 | 0.01695% |
| Simplified Chinese | 980/1000 | 0.55556% |

These are real OCR measurements on generated clean lines, not 3,000 different manga panels. They do not measure the advanced neural OCR adapter, translation quality, visual quality, or real comic performance. No comparison with IsManga has been conducted. The local V3 build also passed 20 Python unit tests and JavaScript syntax checks. Run `python benchmarks/ocr_3000.py --font PATH_TO_NOTO_CJK_TTC` with Tesseract language packs installed to reproduce the synthetic benchmark.
