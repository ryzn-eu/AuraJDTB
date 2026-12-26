# Anteprima cinema, solo Cloud privato

Usare Node 24, zip, unzip e le dipendenze del lockfile in `_worker`. Il server di anteprima usa il portale autenticato Cloud. Non esporlo su Internet. L’hosting di produzione non deve servire la cartella di sviluppo. Non commettere database, esportazioni, credenziali o dati del feed.

## Copia di sviluppo

Il database di partenza è una copia limitata ai dati di catalogo autorizzati. Lo schema di base è in `_worker/schema.sql`. Per una nuova copia applicare una volta `_worker/migrations/001_provider_sources.sql` alla destinazione privata. La sessione corrente ha già una copia pronta. Il server usa il template cinema e la logica di catalogo reali. Il profilo della sessione Cloud è separato dagli account Firebase. Amministrazione, attivazione, dirette, pairing e sincronizzazioni di produzione restano fuori dal server di prova.

Dalla radice del progetto, se l'anteprima non è in esecuzione, usare `node _dev/preview.mjs /workspace/scratch/private.sqlite` sulla porta privata 3000. Il lanciatore dell'ambiente Cloud gestisce il riavvio al risveglio.

## Verifiche

- `cd _worker && npm test && npm run build` controlla il Worker e le regole del provider.
- `node _dev/verify.mjs /workspace/scratch/baseline.sqlite /workspace/scratch/private.sqlite` confronta le sette tabelle, ricontrolla le associazioni e prova il ripristino in memoria.
- `node _tests/provider-gate.cjs` con Playwright e la porta privata controlla il blocco dei film senza estensione, il download e il ritorno alla scheda.
- `node _tests/provider-navigation.cjs` usa Playwright e il campione attivo. Impostare CHROMIUM sul percorso di Chrome for Testing con supporto alle estensioni locali. Apre il vero player, visita esplicitamente la home italiana nella stessa scheda, verifica il rientro e ripete la prova con Indietro del browser. Non certifica la riproduzione o il clic sulla freccia durante il film.

## AuraTv per Chrome ed Edge su computer

Solo l’anteprima richiede AuraTv prima di ogni avvio su richiesta, comprese le fonti alternative. Le dirette TV e radio sono indipendenti. Il controllo è nell’interfaccia. Le regole di accesso del server restano invariate.

Aprire l’anteprima direttamente nel browser, premere Riproduci e scaricare AuraTv.zip. Estrarre il file in una cartella stabile. In `chrome://extensions` o `edge://extensions` abilitare la modalità sviluppatore e caricare la cartella che contiene manifest.json. Ricaricare Aura prima di riprovare. Per disinstallare usare Rimuovi nella stessa schermata. Non occorre caricare nulla sul browser gestito del Cloud.

Il server genera il pacchetto per il solo host definito da CODEX_PREVIEW_HOST. In locale usa 127.0.0.1 sulla porta 3000. Il manifest contiene una chiave pubblica per mantenere stabile l’ID di sviluppo. L’estensione accetta richieste solo dalla finestra principale di Aura. Per un avvio Rakuten tiene nella memoria di sessione della scheda l’ID di Aura, lo slug, l’ora e lo stato del passaggio. Attende fino a 30 secondi il player corrispondente. Se entro sei ore l’indirizzo passa alla home italiana, riapre il film una volta. Qualsiasi passaggio diretto a quella home durante la sessione può attivare il rientro, anche se intenzionale. La barra del browser offre anche il pulsante Torna ad Aura TV mentre il player è aperto. Non vengono iniettati script in Rakuten.

Per una futura app, `playback-host.mjs` accetta un’interfaccia nativa `window.AuraTvNative.request` limitata all’origine Aura. Riceve JSON con version 1, action prepare e provider aura o rakuten_tv. Per Rakuten sono presenti id e slug. Il secondo messaggio open contiene anche l’URL del player. Il client deve validare origine, percorso e slug prima di aprire la finestra, gestire il ritorno e confermare con un oggetto JSON con version 1 e ok true. Il client nativo non è compreso in questa versione.

## Sincronizzazione contrattuale

La produzione non è configurata. `RAKUTEN_CATALOG=enabled` abilita la lettura delle associazioni. Il cron già presente, alle 03:00 di Roma, richiama la sincronizzazione solo in presenza del binding separato `RAKUTEN_FEED`. Non accetta URL dall'utente. Il binding è il contratto di ingresso di Aura, non un endpoint o un SDK fornito da Rakuten. Richiede un fornitore autorizzato nel perimetro descritto di seguito. Non collegare un proxy verso il sito pubblico.

La richiesta al binding usa come URL esclusivamente la lista italiana, con intestazioni X-Aura-Market, X-Aura-Page e, dopo la prima pagina, X-Aura-Snapshot. La risposta JSON deve attestare list_url, country IT, snapshot_id stabile e univoco per rilevazione, verified_at in formato ISO e data della lista. Il campo data contiene type lists, id free-film-gratis o il corrispondente identificativo interno free-all-movies, category avod, content_type Movie e is_recommendation false. contents.meta.pagination comprende page, count, per_page, offset e total_pages. contents.data contiene film con id, type movies, country IT e labels.purchase_types. I dettagli autorizzati possono essere inclusi direttamente o in details con lo stesso id e type, inclusi order_options con il prezzo numerico e il tipo di acquisto. L'adattatore accetta solo AVOD non ricorrente a zero. Il binding deve restituire esclusivamente opere intere e diritti validi per l'Italia, senza video né licenze. Vedere `_worker/rakuten.mjs` per i campi facoltativi. Per un feed con uno schema diverso occorre mappare i campi prima di abilitare la sincronizzazione.

L'inserimento editoriale di collaudo è locale, con `saveSelection` e un elenco limitato già verificato. Non rappresenta uno snapshot completo e non può rimuovere titoli. Non esiste un percorso HTTP di importazione. Per il rollback, disabilitare il flag, ripristinare insieme JS e Worker e, solo su una copia con backup, applicare `001_provider_sources.down.sql`. Conserva gli archivi con suffisso `_001_saved`. Non ripetere la migrazione inversa su tabelle già rinominate.
