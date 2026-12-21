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

## Magie dei libri

Ogni libro può avere una o più "magie", scelte alla creazione o dal pulsante con la bacchetta:

- **Flash card**: ogni capitolo è una carta (titolo davanti, contenuto dietro; un'intestazione all'inizio diventa la descrizione). Si girano con un tocco, si scorrono, si mescolano e si segnano come sapute.
- **Assistente AI**: domande sul libro con Google Gemini (chiave gratuita in Impostazioni), con link che portano al passaggio citato. Senza chiave funziona in modalità base (ricerca e riassunto semplice). Importa Word (.docx) e PDF come capitoli, con testo e immagini.
- **Quiz**: domande a scelta multipla generate dai capitoli, con punteggio.
- **Ascolta**: lettura ad alta voce con la voce del dispositivo e velocità regolabile.
- **Segnalibro**: ricorda dove eri, segna i capitoli letti e stima il tempo che manca.

I convertitori in `vendor/` sono pdf.js (Mozilla, licenza Apache 2.0) e mammoth.js (licenza BSD-2), con le rispettive licenze.

## Diario e organizzazione (Niktion v2)

- **Diario**: “Oggi” apre la pagina del giorno; calendario mensile con i giorni scritti, umore e foto; “Un anno fa oggi”.
- **Umore e abitudini**: cinque umori, abitudini da spuntare, grafici di settimana e mese, serie e legami tra umore e abitudini.
- **Modelli, cestino, versioni**: 6 modelli pronti più i tuoi; le cose eliminate restano 30 giorni in “Eliminati”; ogni nota conserva fino a 20 versioni.
- **Tag, fissate, sotto-pagine** con percorso in alto.
- **Editor a blocchi**: scrivi “/” per checklist, sezioni a scomparsa, riquadri, citazioni, divisori, tabelle, codice, sotto-pagine; la maniglia a sinistra sposta i blocchi.
- **Database**: tabella, Kanban, calendario e galleria; modelli Progetti, Collaborazioni, Letture, Abitudini, Spese.
- **Promemoria** in-app con ripetizioni e compleanni; esportazione .ics per Calendario e Promemoria di Apple.
- **Memo vocali e foto del giorno.**
- **Chiedi al diario**: riepiloghi, legami umore/abitudini e sintesi per contatto (Gemini o modalità base sul dispositivo).
- **Face ID / Touch ID** per le note segrete (passkey), con la password come riserva.
- **Esportazione** di note, libri e diario in PDF (stampa) e Markdown.

Tutti i dati restano sul dispositivo. Usa Impostazioni › Esporta backup per conservarli o spostarli.

## Niktion v3

- **Home**: saluto, data, giorno dell'anno, frase del giorno e widget a scelta (cattura veloce, oggi, agenda, da fare, recenti, fissate, letture, progetti, idea, da riscoprire, spunto, spese, meteo facoltativo, concentrazione). “Personalizza” per spostarli, ridimensionarli, colorarli, nasconderli e salvare più configurazioni.
- **Cerca e comandi**: ⌘K. Filtri nella ricerca: `tag:`, `cartella:`, `dopo:`, `prima:`, `tipo:` (diario, foto, video, pdf, todo, memo, fissate, allegati, archivio).
- **Magie**: ⌘J o il pulsante ✦ nella barra. 45 strumenti per note, studio, diario, contatti, idee creative; 31 funzionano senza AI. Ogni risultato si può inserire, sostituire, copiare o annullare. Nelle note segrete l'AI è spenta.
- **Multimedia**: “/video” inserisce un video YouTube con il lettore ufficiale; il lettore si sposta, si ridimensiona e si affianca agli appunti (schermo diviso). Il pulsante orologio inserisce il minuto attuale come link. PDF nel visore, foto a schermo intero con scorrimento, galleria “Multimedia”, “/foto” dalla fotocamera.
- **Suoni**: volume generale e per categoria, profili Legno, Vetro, Minimal. Ambienti (pioggia, camino, biblioteca, mare, rumore bianco, rosa, marrone) generati sul dispositivo, senza file e senza rete.
- **Concentrazione**: timer 25/5, 50/10, 15/3 con minuti salvati nel giorno.
- **Scrittura**: parole scritte oggi, obiettivo giornaliero, mappa dell'anno; scrittura concentrata (⌘⌥F, Esc per uscire); mappa dei collegamenti tra le note; archivio; duplica; importa Markdown; modelli “Lezione” e database “Shooting”.
- **Accessibilità**: il focus resta nelle finestre aperte e torna dove eri alla chiusura; “Riduci il movimento” e “Testo più grande” in Impostazioni.
- **Scorciatoie** (⌘/ per l'elenco): ⌘⌥N nuova nota, ⌘⌥T oggi, ⌘⌥H Home, ⌘⌥A archivia, ⌘⌥D duplica, ⌘⌥P timer, ⌘⌥S cerca.

### Limiti noti
- YouTube: si usa solo il lettore incorporato ufficiale (youtube-nocookie). Niente download, niente blocco della pubblicità, niente riproduzione in background. Su iPhone il video si ferma quando l'app va in secondo piano; il picture-in-picture dipende da YouTube e da iOS. Alcuni video non permettono l'incorporamento. La ricerca dentro l'app richiederebbe una chiave API di Google: si incolla il link.
- Suoni e ambienti su iPhone si fermano in secondo piano e rispettano l'interruttore silenzioso.
- Meteo: facoltativo; chiede la posizione e interroga Open-Meteo solo se lo attivi.
- Widget nella schermata Home di iOS, condivisione da altre app, OCR e sincronizzazione non sono possibili o sono esclusi (vedi docs/ROADMAP.md).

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
