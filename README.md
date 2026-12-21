# Niktion

App di appunti per iPhone e Mac: cartelle, ricerca, file allegati, testo formattato
e "libri" (più note lette come un unico testo, una nota per capitolo).

È una **web app installabile (PWA)**: lo stesso codice funziona su iPhone, iPad e Mac,
anche senza connessione, e si installa come un'app vera senza passare dall'App Store.

## File

| File | A cosa serve |
|---|---|
| `index.html` | struttura delle tre colonne (cartelle, elenco, editor) |
| `styles.css` | stile Apple e colori (cioccolato tabacco `#4E2E1E`, caramello `#D4A27F` in modalità scura); su iPhone mostra una colonna alla volta |
| `app.js` | tutta la logica: note, cartelle, libri, ricerca, formattazione, file |
| `manifest.webmanifest` | nome, icona e colori dell'app installata |
| `sw.js` | service worker: fa funzionare l'app anche offline |
| `icon-*.png`, `logo.svg` | logo e icone |

## Dove è online

Pubblicata con GitHub Pages: **https://27alphabeto-design.github.io/niktion/**

Per aggiornarla basta sostituire i file in questo repository: l'app installata si aggiorna alla riapertura e le note restano sul dispositivo.

## Note segrete

Cifrate sul dispositivo con AES-256-GCM; la chiave deriva dalla password con PBKDF2-SHA256 (600.000 iterazioni). La password non viene mai salvata: se la perdi, le note segrete non si recuperano. Si bloccano uscendo dall'app o dopo 5 minuti.

## Backup

Impostazioni (ingranaggio) → *Esporta backup* salva un file con note, libri, contatti e allegati. *Importa backup* lo ripristina, unendolo o sostituendo tutto.

## Come installarla

**iPhone / iPad** — apri l'indirizzo con Safari → tasto Condividi → *Aggiungi alla schermata Home*.

**Mac** — con Safari (macOS Sonoma o successivi): menu *File → Aggiungi al Dock*.
Con Chrome: icona di installazione nella barra degli indirizzi.

## Dove finiscono le note

Le note restano **sul dispositivo** (IndexedDB del browser). iPhone e Mac hanno quindi
archivi separati: la sincronizzazione tra dispositivi è il prossimo passo naturale
(per esempio con un piccolo database online).

## I 5 caratteri

Inter (moderno), Lora (classico), Playfair Display (elegante), JetBrains Mono (macchina da scrivere), Caveat (a mano).
Per cambiarli: elenco `FONTS` in `app.js` e il link a Google Fonts in `index.html`.

## Licenza

Tutti i diritti riservati. Vedi `LICENSE`.
