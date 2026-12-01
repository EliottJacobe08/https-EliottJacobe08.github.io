# Maison — Personal Alcohol Catalog

Applicazione web realizzata con HTML, CSS, JavaScript e JSON.

## Avvio
1. Estrai lo ZIP in una cartella.
2. Apri `index.html` con un browser moderno (Chrome, Edge o Firefox).
3. In alternativa, apri la cartella in VS Code e avvia `index.html` con Live Server.

Non è necessario installare dipendenze.

## Funzionalità
- Dashboard con statistiche e riepilogo economico.
- Catalogo con ricerca, filtri combinabili e ordinamento.
- CRUD completo: creazione, modifica, eliminazione e duplicazione dei prodotti.
- Preferiti e lista acquisti.
- Confronto prodotti e rivenditori.
- Prezzo di riferimento scelto automaticamente dal rivenditore più economico.
- Budget in CHF e prezzo per litro.
- Immagini tramite URL o caricamento locale.
- Backup e ripristino tramite file JSON.

## Dati e persistenza
I dati sono salvati in `localStorage` nel browser. Rimangono disponibili dopo il refresh sullo stesso browser/dispositivo. Non sono sincronizzati tra dispositivi e non costituiscono un database cloud.
Usa il pulsante con la freccia in alto per importare un backup JSON; dalla barra laterale puoi esportare il catalogo.

## Struttura
- `index.html` — struttura e sezioni dell'app.
- `style.css` — tema scuro premium e layout responsive.
- `app.js` — logica, CRUD, filtri, calcoli e persistenza.
- `data.json` — modello JSON iniziale/importabile.

## Nota sul database
Per la persistenza multi-dispositivo richiesta nel brief originale è necessario collegare un backend, ad esempio Supabase, configurando URL, chiave pubblica, autenticazione e policy RLS. Una pagina HTML statica non può scrivere in modo sicuro direttamente su un file JSON del server.
