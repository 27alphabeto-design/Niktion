# Componenti della voce naturale

- **piper_phonemize** (`piper_phonemize.js`, `.wasm`) — da `@diffusionstudio/piper-wasm` 1.0.0, licenza MIT. Basato su Piper (rhasspy, MIT).
- **espeak-ng data** (`piper_phonemize.data`) — dati di pronuncia di eSpeak NG, licenza GPL-3.0-or-later. Sorgente: https://github.com/espeak-ng/espeak-ng
- **ONNX Runtime Web** 1.18.0 (`ort.wasm.min.js`, `ort-wasm-simd.wasm`) — Microsoft, licenza MIT.
- **Voce “Paola”** (`it_IT-paola-medium.onnx`, scaricata su richiesta da https://huggingface.co/rhasspy/piper-voices) — repository con licenza MIT.

Questi componenti girano interamente nel browser: il testo letto non lascia mai il dispositivo.
