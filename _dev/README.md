# Anteprima cinema, solo Cloud privato

Usare Node 24 e le dipendenze del lockfile in `_worker`. Il server di anteprima usa il portale autenticato Cloud. Non esporlo su Internet. L’hosting di produzione non deve servire la cartella di sviluppo. Non commettere database, esportazioni, credenziali o dati del feed.

## Copia di sviluppo

Il database di partenza è una copia limitata ai dati di catalogo autorizzati. Lo schema di base è in `_worker/schema.sql`. Per una nuova copia applicare una volta `_worker/migrations/001_provider_sources.sql` alla destinazione privata. La sessione corrente ha già una copia pronta. Il server usa il template cinema e la logica di catalogo reali. Il profilo della sessione Cloud è separato dagli account Firebase. Amministrazione, attivazione, dirette, pairing e sincronizzazioni di produzione restano fuori dal server di prova.

Dalla radice del progetto, se l'anteprima non è in esecuzione, usare `node _dev/preview.mjs /workspace/scratch/private.sqlite` sulla porta privata 3000. Il lanciatore dell'ambiente Cloud gestisce il riavvio al risveglio.

## Verifiche

- `cd _worker && npm test && npm run build` controlla il Worker e le regole del provider.
- `node _dev/verify.mjs /workspace/scratch/baseline.sqlite /workspace/scratch/private.sqlite` confronta le sette tabelle, ricontrolla le associazioni e prova il ripristino in memoria.
- `node _tests/provider-navigation.cjs` richiede Playwright, la porta privata e il campione attivo. CHROMIUM può indicare il percorso di Chrome. Apre il vero player del film e prova il ritorno. Non certifica la decodifica.

## Sincronizzazione contrattuale

La produzione non è configurata. `RAKUTEN_CATALOG=enabled` abilita la lettura delle associazioni. Il cron già presente, alle 03:00 di Roma, richiama la sincronizzazione solo in presenza del binding separato `RAKUTEN_FEED`. Non accetta URL dall'utente. Il binding è il contratto di ingresso di Aura, non un endpoint o un SDK fornito da Rakuten. Richiede un fornitore autorizzato nel perimetro descritto di seguito. Non collegare un proxy verso il sito pubblico.

La richiesta al binding usa come URL esclusivamente la lista italiana, con intestazioni X-Aura-Market, X-Aura-Page e, dopo la prima pagina, X-Aura-Snapshot. La risposta JSON deve attestare list_url, country IT, snapshot_id stabile e univoco per rilevazione, verified_at in formato ISO e data della lista. Il campo data contiene type lists, id free-film-gratis o il corrispondente identificativo interno free-all-movies, category avod, content_type Movie e is_recommendation false. contents.meta.pagination comprende page, count, per_page, offset e total_pages. contents.data contiene film con id, type movies, country IT e labels.purchase_types. I dettagli autorizzati possono essere inclusi direttamente o in details con lo stesso id e type, inclusi order_options con il prezzo numerico e il tipo di acquisto. L'adattatore accetta solo AVOD non ricorrente a zero. Il binding deve restituire esclusivamente opere intere e diritti validi per l'Italia, senza video né licenze. Vedere `_worker/rakuten.mjs` per i campi facoltativi. Per un feed con uno schema diverso occorre mappare i campi prima di abilitare la sincronizzazione.

L'inserimento editoriale di collaudo è locale, con `saveSelection` e un elenco limitato già verificato. Non rappresenta uno snapshot completo e non può rimuovere titoli. Non esiste un percorso HTTP di importazione. Per il rollback, disabilitare il flag, ripristinare insieme JS e Worker e, solo su una copia con backup, applicare `001_provider_sources.down.sql`. Conserva gli archivi con suffisso `_001_saved`. Non ripetere la migrazione inversa su tabelle già rinominate.
