# vendor（外部のライブラリ）

画像の文字認識（スクショから名前を読む）にだけ使う。初めて使うときにダウンロードし、
Service Worker が別のキャッシュ（`pmemo-ocr-…`）に保存する（アプリの事前キャッシュには入れない）。

| フォルダ | 中身 | ライセンス |
|---|---|---|
| `tesseract-5.1.1/` | [Tesseract.js](https://github.com/naptha/tesseract.js) 5.1.1（`tesseract.esm.min.js`・`worker.min.js`）と [tesseract.js-core](https://github.com/naptha/tesseract.js-core) 5.1.1（`tesseract-core-simd-lstm.wasm.js`・`tesseract-core-lstm.wasm.js`） | Apache-2.0（同梱の LICENSE） |
| `tessdata-4.0.0_best_int/` | 日本語・英語の学習データ（[@tesseract.js-data](https://github.com/naptha/tessdata) の 4.0.0_best_int。元は [tesseract-ocr/tessdata_best](https://github.com/tesseract-ocr/tessdata_best)） | Apache-2.0 |

- 中身を入れ替えるときはフォルダ名（バージョン）を変え、`js/ocr.js` のパスと `sw.js` の `OCR_CACHE` も変える。
- `.min.js` の最後の sourceMappingURL の行だけ削除している（.map は同梱しないため）。
