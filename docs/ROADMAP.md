# Niktion v3 — Audit e roadmap

## Audit (21 dicembre 2026)

| Area | Stato | Note |
|---|---|---|
| Architettura | Funziona, ma monolitica | `app.js` ≈200 KB in un unico blocco; moduli separati da commenti, estensioni tramite registri (`PANES`, `MORE`, `BLOCKS`, `MAGIE`). Scelta mantenuta: nessuna build, file leggibili. |
| Archiviazione | Solida | IndexedDB `quaderno/state`, migrazioni additive all'avvio, backup JSON completo. Rischio: un unico record grande (immagini e audio in base64). |
| Note, libri, contatti, allegati | Completi | Allegati in base64 nella nota; immagini ridimensionate a 1600 px. |
| Editor | Buono | contenteditable + execCommand (deprecato ma supportato da Safari e Chrome); blocchi `/`, maniglie, checklist. |
| Stato e navigazione | Semplice | `render()` ridisegna tutto: ok fino a qualche migliaio di note. Mancano Home e ricerca universale. |
| Offline | Sì | Service worker cache-first, convertitori in `vendor/`. |
| Sicurezza | Buona | AES-256-GCM, PBKDF2 600k, passkey PRF; segrete escluse da AI e ricerca. |
| Animazioni | Disordinate | 23 keyframe senza token condivisi; Reduce Motion rispettato. |
| Suoni | Basilari | 8 suoni sintetizzati, solo on/off: niente volume, categorie, profili. |
| iPhone/Mac/PWA | Buona | Limiti iOS: niente notifiche programmate, niente widget, niente Share Target. |
| Accessibilità | Discreta | Etichette presenti; mancano scorciatoie da tastiera e gestione del focus nei pannelli. |

## 34 proposte valutate

Legenda: U = utilità, C = complessità (1 bassa – 3 alta). ✅ in questa versione · ⏳ dopo · ✖ non fattibile o escluso.

| # | Proposta | U | C | Compatibilità e rischi | Esito |
|---|---|---|---|---|---|
| 1 | Home dinamica con widget | 3 | 2 | Nessun rischio | ✅ |
| 2 | Palette comandi ⌘K / ricerca universale | 3 | 1 | — | ✅ |
| 3 | Cattura rapida di idee dalla Home | 3 | 1 | — | ✅ |
| 4 | Magie contestuali (note, studio, diario, contatti, creatività) | 3 | 3 | AI solo con chiave; fallback locali | ✅ |
| 5 | Ripetizione dilazionata delle flash card | 3 | 2 | — | ✅ |
| 6 | Timer di concentrazione (Pomodoro) | 3 | 1 | Audio in background limitato su iOS | ✅ |
| 7 | Suoni ambientali procedurali (pioggia, camino…) | 2 | 2 | Generati in WebAudio, nessun file | ✅ |
| 8 | Profili sonori, volumi per categoria, anteprime | 2 | 1 | — | ✅ |
| 9 | YouTube flottante, schermo diviso, appunti col video | 3 | 2 | Solo player ufficiale; PiP solo dove il sistema lo consente | ✅ |
| 10 | Galleria personale di tutte le immagini | 2 | 1 | — | ✅ |
| 11 | Visore PDF interno | 2 | 2 | Usa pdf.js già incluso | ✅ |
| 12 | Grafo dei collegamenti | 2 | 2 | Prestazioni oltre ~500 nodi | ✅ |
| 13 | Modalità concentrazione per la scrittura | 2 | 1 | — | ✅ |
| 14 | Statistiche di scrittura e mappa annuale | 2 | 1 | — | ✅ |
| 15 | Archivio (nascondere senza eliminare) | 2 | 1 | Migrazione additiva | ✅ |
| 16 | Ricerca con filtri (tag:, cartella:, prima:, dopo:, tipo:) | 3 | 1 | — | ✅ |
| 17 | Scorciatoie da tastiera su Mac | 2 | 1 | — | ✅ |
| 18 | Promemoria di backup periodico | 3 | 1 | — | ✅ |
| 19 | Duplica nota | 2 | 1 | — | ✅ |
| 20 | Importa Markdown | 2 | 1 | — | ✅ |
| 21 | Note dimenticate da riscoprire | 2 | 1 | — | ✅ (widget) |
| 22 | Obiettivo di parole giornaliero | 1 | 1 | — | ✅ (statistiche) |
| 23 | Modello “Lezione universitaria” | 2 | 1 | — | ✅ |
| 24 | Piano di studio verso un esame | 3 | 2 | Richiede AI per la versione completa | ✅ (magia) |
| 25 | Spese del mese in Home | 2 | 1 | Dipende da un database Spese | ✅ (widget) |
| 26 | Collegamenti diretti via URL (?azione=oggi) | 2 | 1 | Utilizzabili dai Comandi rapidi di iOS | ✅ |
| 27 | Database “Shooting” (shot list per servizi foto/video) | 2 | 1 | — | ✅ |
| 28 | Meteo locale opzionale | 1 | 1 | Open-Meteo, solo se attivato, cache offline | ✅ |
| 29 | Dettatura nelle note | 2 | 2 | Web Speech non affidabile in PWA iOS | ⏳ |
| 30 | Moodboard di progetto | 2 | 2 | — | ⏳ |
| 31 | Condividi da altre app (Share Target) | 2 | 2 | Non supportato da iOS Safari | ✖ |
| 32 | OCR delle immagini | 1 | 3 | Pesante; iOS ha già Testo Live | ✖ |
| 33 | Widget nella schermata Home di iOS | 2 | 3 | Impossibile da una PWA | ✖ |
| 34 | Sincronizzazione tra dispositivi | 3 | 3 | Esclusa per scelta (privacy) | ✖ |

## Ordine di sviluppo

A Fondamenta (suoni v2, sistema di movimento, palette ⌘K) → B Home → C Magie → D Multimedia → E Esperienza sensoriale (ambienti, timer, transizioni) → F Funzioni scelte (5, 10–23, 25–28) → G Rifinitura (accessibilità, prestazioni, documentazione).


## Stato al 21 dicembre 2026

Fasi A–G completate. Implementate in più rispetto alla tabella: timer di concentrazione, ambienti sonori, mappa dei collegamenti, statistiche di scrittura con obiettivo, filtri di ricerca, archivio, scorciatoie ⌘⌥, “Riduci il movimento” e “Testo più grande”.

Test: `.dev/tests/*.js` con `python3 .dev/test.py <file>` (Chromium headless, viewport Mac 1300×860 e iPhone 390×844, zero errori in console richiesti). Non testati in automatico: riproduzione reale di YouTube (rete bloccata nel test: verificati solo blocco, lettore, iframe e schermo diviso), audio udibile, fotocamera, Safari iOS reale.
