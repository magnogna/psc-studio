# Documentazione Architettura Dati — PSC Studio

Questo documento descrive il modello dati canonico, gli JSON Schema, il manifest centrale e le regole di gestione degli archivi condivisi di PSC Studio.

## Stato

Documentazione relativa alla **FASE 3** (modello dati, schemi, manifest). Il loader di caricamento archivi da Codeberg Pages sarà implementato nella fase successiva.

---

## 1. Modello dati canonico

Ogni entità degli archivi condivisi deve rispettare il modello canonico definito in `data/schemas/common.schema.json`.

### Campi obbligatori (modello comune)

| Campo | Tipo | Descrizione |
|-------|------|-------------|
| `id` | string (UUID) | Identificativo univoco universale dell'entità nel catalogo condiviso. |
| `code` | string | Codice alfanumerico breve e stabile dell'entità. |
| `name` | string | Nome leggibile dell'entità. |
| `description` | string \| null | Descrizione testuale. Può essere `null` se non disponibile. |
| `category` | string | Categoria di appartenenza. |
| `version` | string (SemVer) | Versione semantica dell'entità. |
| `provenance` | string | Provenienza (catalogo, autore, fonte normativa). |
| `updatedAt` | string (date-time) | Data e ora ultimo aggiornamento, ISO 8601 UTC. |

I campi non disponibili devono rimanere `null` o essere esplicitamente assenti. Non si inventano informazioni tecniche.

---

## 2. Tipologie di entità e schemi

Ogni tipologia ha un file JSON Schema dedicato in `data/schemas/`.

| File schema | Tipologia entità | Directory dati |
|-------------|------------------|----------------|
| `work-phase.schema.json` | Fase lavorativa | `data/fasi-lavorative/` |
| `work-operation.schema.json` | Lavorazione | `data/lavorazioni/` |
| `hazard.schema.json` | Rischio | `data/rischi/` |
| `preventive-measure.schema.json` | Misura preventiva | `data/misure-preventive/` |
| `machine.schema.json` | Macchinario | `data/macchinari/` |
| `equipment.schema.json` | Attrezzatura | `data/attrezzature/` |
| `ppe.schema.json` | Dispositivo di Protezione Individuale | `data/dpi/` |
| `material.schema.json` | Materiale | `data/materiali/` |
| `procedure.schema.json` | Procedura | `data/procedure/` |
| `archive.schema.json` | Contenitore generico di archivio | — |
| `common.schema.json` | Campi comuni (base) | — |

### Relazioni tra entità

Le relazioni usano **identificativi stabili (UUID)**. Non si duplicano i dati descrittivi quando è sufficiente un riferimento.

La fase lavorativa può collegarsi a:
- sottofasi (`subPhases`)
- lavorazioni (`workOperations`)
- rischi (`hazards`)
- misure preventive (`preventiveMeasures`)
- misure protettive (`protectiveMeasures`)
- macchinari (`machines`)
- attrezzature (`equipments`)
- materiali (`materials`)
- DPI (`ppe`)
- figure professionali (`professionals`)
- procedure (`procedures`)
- riferimenti normativi (`normativeReferences`)

---

## 3. Manifest centrale

File: `data/manifest.json`

Contiene:
- `schema_version`: versione dello schema del manifest stesso.
- `catalog_version`: versione del catalogo complessivo.
- `updated_at`: data di aggiornamento del catalogo (ISO 8601 UTC).
- `archives`: elenco degli archivi disponibili.

Ogni voce dell'elenco `archives` ha:
- `id`: identificativo univoco dell'archivio.
- `name`: nome leggibile.
- `path`: percorso relativo al file JSON dell'archivio (es. `fasi-lavorative/edilizia.json`).
- `version`: versione semantica dell'archivio.
- `sha256`: hash SHA-256 del file archivio (da calcolare al momento della pubblicazione).
- `records`: numero di record contenuti (0 se archivio vuoto).
- `schema_version`: versione dello schema usato per i record dell'archivio.

**Regola**: non si utilizzano valori fittizi (hash, conteggi, date) nei manifest definitivi. I valori devono essere reali o lasciati vuoti/zero se il dato non è ancora disponibile.

---

## 4. Separazione tra cataloghi condivisi e dati locali

I cataloghi condivisi sono fonti di conoscenza di sola lettura per l'applicazione.

Quando un utente importa un elemento da un catalogo condiviso in un proprio progetto, viene creata una **copia locale indipendente** con:

| Campo | Descrizione |
|-------|-------------|
| `localId` | Nuovo identificativo UUID generato localmente per il progetto. |
| `sourceId` | Identificativo dell'elemento originale nel catalogo condiviso. |
| `catalogVersion` | Versione del catalogo al momento dell'importazione. |
| `importedAt` | Data e ora dell'importazione (ISO 8601 UTC). |
| `source` | Provenienza (es. ID del catalogo o URL di Codeberg Pages). |
| `data` | Copia completa dei dati dell'entità al momento dell'importazione. |

Le successive modifiche al catalogo condiviso **non** alterano automaticamente gli elementi già importati nei progetti. È previsto un sistema di aggiornamento controllato (l'utente sceglie se e quando aggiornare un elemento importato).

---

## 5. Versionamento

- Gli schemi JSON usano versionamento semantico (SemVer).
- Ogni entità ha il proprio campo `version` (SemVer).
- Ogni archivio ha il proprio campo `version` (SemVer).
- Il manifest ha `catalog_version` (SemVer) e `schema_version` (per il formato del manifest).

Le migrazioni dei dati devono essere additive e non perdere informazioni.

---

## 6. File creati

| Percorso | Descrizione |
|----------|-------------|
| `data/schemas/common.schema.json` | Campi comuni a tutte le entità. |
| `data/schemas/fasi-lavorative.schema.json` | Schema fasi lavorative. |
| `data/schemas/lavorazioni.schema.json` | Schema lavorazioni. |
| `data/schemas/rischi.schema.json` | Schema rischi. |
| `data/schemas/misure-preventive.schema.json` | Schema misure preventive. |
| `data/schemas/macchinari.schema.json` | Schema macchinari. |
| `data/schemas/attrezzature.schema.json` | Schema attrezzature. |
| `data/schemas/dpi.schema.json` | Schema DPI. |
| `data/schemas/materiali.schema.json` | Schema materiali. |
| `data/schemas/procedure.schema.json` | Schema procedure. |
| `data/schemas/normativa.schema.json` | Schema riferimenti normativi. |
| `data/schemas/archive.schema.json` | Schema contenitore di archivio. |
| `data/manifest.json` | Manifest centrale dei cataloghi. |
| `src/test/data-schemas.test.ts` | Test di validazione degli schemi JSON. |
| `src/test/data-manifest.test.ts` | Test di validazione del manifest. |
| `docs/DATA-ARCHITECTURE.md` | Questo documento. |

---

## 7. Criteri di completamento FASE 3 (modello dati)

- [x] Tutti gli archivi previsti hanno uno schema documentato.
- [x] Il manifest è coerente con gli schemi.
- [x] Identificativi e versioni sono definiti.
- [x] Test di validazione scritti (da eseguire con `bun run test`).
- [x] Separazione tra cataloghi condivisi e dati locali documentata.
- [ ] Nessuna regressione nelle funzionalità esistenti (da verificare dopo l'esecuzione dei test).

---

## 8. Loader archivi condivisi (FASE 3B)

Il loader è implementato nel modulo `src/lib/archives/` e gestisce il ciclo di vita completo degli archivi JSON condivisi: caricamento manifest, scaricamento archivi, verifica integrità SHA-256, validazione JSON Schema, cache IndexedDB dedicata e gestione offline.

### 8.1 Struttura del modulo

| File | Responsabilità |
|------|----------------|
| `src/lib/archives/types.ts` | Tipi TypeScript (manifest, archivi, cache, importazione, servizio) |
| `src/lib/archives/archive-errors.ts` | Errori tipizzati (ManifestError, IntegrityError, ValidationError, NetworkError, NotPublishedError) |
| `src/lib/archives/archive-integrity.ts` | SHA-256 tramite Web Crypto API (`crypto.subtle.digest`) |
| `src/lib/archives/archive-validator.ts` | Validatori Zod per manifest e archivi, mirror degli JSON Schema |
| `src/lib/archives/archive-cache.ts` | Cache IndexedDB separata (chiavi `psc-archives-*`) |
| `src/lib/archives/manifest-loader.ts` | Caricamento manifest da URL relativo |
| `src/lib/archives/archive-loader.ts` | Caricamento archivi con verifica hash e schema |
| `src/lib/archives/archive-service.ts` | Servizio unificato: catalogo, aggiornamenti, importazione |
| `src/lib/archives/fetch-helper.ts` | Helper fetch per testabilità (mockabile) |
| `src/lib/archives/index.ts` | Esportazioni pubbliche del modulo |

### 8.2 Flusso di caricamento di un archivio

Per ogni archivio dichiarato nel manifest:

1. **Verifica pubblicazione**: archivi con `records: 0` o `sha256: ""` sono considerati non pubblicati. Non viene tentato alcun download.
2. **Scaricamento**: fetch da URL relativo costruito su `import.meta.env.BASE_URL + "data/" + path`.
3. **SHA-256**: hash calcolato sul contenuto esatto scaricato (byte per byte) e confrontato con quello del manifest. Se non corrisponde, l'archivio viene rifiutato con status `integrity-error`.
4. **Parsing JSON**: il contenuto viene parsato. JSON malformato → `validation-error`.
5. **Validazione schema**: ogni record viene validato contro lo schema Zod corrispondente (mirror dello JSON Schema in `data/schemas/`). Record non conformi → `validation-error`.
6. **Conteggio record**: il numero di record effettivi deve corrispondere al campo `recordCount` del contenitore. Mismatch → `validation-error`.
7. **Accettazione**: solo dopo il superamento di tutti i controlli, l'archivio viene memorizzato in cache e reso disponibile.

### 8.3 Cache dedicata

La cache degli archivi condivisi è fisicamente e logicamente separata dai dati personali dei progetti (IndexedDB con chiavi `certus-archive` e `certus-archive-files`).

- Chiave manifest: `psc-archives-manifest`
- Chiave archivio: `psc-archives-cache:{archiveId}`
- Ogni entry di cache contiene: `archiveId`, `version`, `catalogVersion`, `sha256`, `downloadedAt`, `recordCount`, `content`.

Regole di cache:
- Un archivio nuovo non sostituisce quello precedente finché il nuovo contenuto non ha superato tutti i controlli.
- Se un download fallisce, la versione precedente valida in cache è conservata e utilizzata.
- Le versioni valide non vengono mai cancellate automaticamente.
- La cache permette lettura offline dell'ultima versione valida scaricata.

### 8.4 Verifica integrità SHA-256

Utilizza Web Crypto API nativa del browser (`crypto.subtle.digest("SHA-256, ...)`).
- L'hash è calcolato sul contenuto esatto scaricato (testo UTF-8).
- Il confronto è case-insensitive.
- Gli hash devono essere stringhe esadecimali di 64 caratteri.

### 8.5 Gestione offline

- Se la rete è disponibile, il manifest viene recuperato e gli archivi pubblicati vengono scaricati.
- Se la rete non è disponibile, si utilizza l'ultima copia valida del manifest e degli archivi presenti in cache.
- Se un archivio non è raggiungibile ma esiste in cache, viene utilizzata la copia in cache.
- Se non esiste alcuna copia valida (né rete né cache), l'archivio è segnalato come `not-available`.
- L'assenza di connessione non è confusa con l'assenza di dati.
- I dati personali dei progetti non sono mai modificati o persi a causa di aggiornamenti degli archivi condivisi.

### 8.6 Aggiornamento manuale

Il servizio `ArchiveService` espone:

- `getCatalogStatus()`: stato completo (manifest, archivi, modalità offline).
- `getArchiveList()`: elenco archivi dichiarati.
- `getArchive(archiveId)`: recupera un archivio specifico (cache prima, poi rete).
- `checkUpdates()`: verifica quali archivi hanno aggiornamenti disponibili (confronto versione e SHA-256).
- `updateArchive(archiveId)`: aggiorna un singolo archivio. Non sovrascrive la versione precedente se il nuovo download fallisce.
- `updateAllArchives()`: aggiorna tutti gli archivi pubblicati, indipendentemente l'uno dall'altro.

### 8.7 Importazione in progetto (separazione cataloghi/progetti)

Quando un elemento viene importato da un archivio condiviso in un progetto, `archiveService.importItem()` crea una copia locale indipendente:

| Campo | Descrizione |
|-------|-------------|
| `localId` | Nuovo UUID generato localmente per il progetto |
| `sourceId` | UUID dell'elemento originale nel catalogo condiviso |
| `catalogVersion` | Versione del catalogo al momento dell'importazione |
| `importedAt` | Data e ora dell'importazione (ISO 8601 UTC) |
| `source` | Provenienza (URL base del catalogo) |
| `data` | Copia completa dei dati dell'entità al momento dell'importazione |

Gli aggiornamenti dei cataloghi condivisi **non** modificano automaticamente gli elementi già importati nei progetti.

### 8.8 File creati o modificati (FASE 3B)

| Percorso | Descrizione |
|----------|-------------|
| `src/lib/archives/types.ts` | Tipi del modulo archivi |
| `src/lib/archives/archive-errors.ts` | Errori tipizzati |
| `src/lib/archives/archive-integrity.ts` | SHA-256 e verifica integrità |
| `src/lib/archives/archive-validator.ts` | Validatori Zod (mirror JSON Schema) |
| `src/lib/archives/archive-cache.ts` | Cache IndexedDB dedicata |
| `src/lib/archives/manifest-loader.ts` | Caricamento manifest |
| `src/lib/archives/archive-loader.ts` | Caricamento archivi con verifica hash e schema |
| `src/lib/archives/archive-service.ts` | Servizio unificato |
| `src/lib/archives/index.ts` | Esportazioni pubbliche |
| `scripts/copy-data.mjs` | Script di copia data/ → dist/data/ durante la build |
| `src/test/archives/manifest-loader.test.ts` | Test manifest loader |
| `src/test/archives/archive-loader.test.ts` | Test archivio loader |
| `src/test/archives/archive-cache.test.ts` | Test cache IndexedDB |
| `src/test/archives/archive-validator.test.ts` | Test validatori |
| `src/test/archives/archive-service.test.ts` | Test servizio unificato |

### 8.9 Criteri di completamento FASE 3B/3D

- [x] Loader archivi implementato con caricamento manifest da URL relativo.
- [x] Verifica SHA-256 su ogni archivio scaricato.
- [x] Validazione JSON Schema (tramite Zod) per ogni record.
- [x] Cache IndexedDB dedicata e separata dai dati personali.
- [x] Gestione offline con fallback sulla cache.
- [x] Archivi non pubblicati (`records: 0`, `sha256: ""`) non scaricati.
- [x] Aggiornamento manuale che non sovrascrive versioni valide in caso di fallimento.
- [x] Importazione elementi con copia locale indipendente (test inclusi).
- [x] Test scritti ed eseguiti con `bun run test` (142 test passati, 0 saltati).
- [x] Build di produzione completata con `bun run build`.
- [x] Directory `data/` copiata automaticamente in `dist/data/` durante la build.

### 8.10 Base path e compatibilità Codeberg Pages

Il loader costruisce gli URL degli archivi partendo da `import.meta.env.BASE_URL`:

- **Root (`/`)**: `BASE_URL` è `/`, il manifest è raggiungibile su `/data/manifest.json`.
- **Sottopercorso (`/psc-studio/`)**: impostare `base: "/psc-studio/"` in `vite.config.ts`, il manifest sarà su `/psc-studio/data/manifest.json`.

Nessun URL assoluto è hardcoded. Tutti i percorsi sono relativi al base path dell'applicazione.

### 8.11 Build e distribuzione

Il comando di build include la copia automatica di `data/` in `dist/data/`:

```bash
bun run build
# Esegue: vite build && bun scripts/copy-data.mjs
```

Dopo la build, la directory `dist/` contiene:
- `dist/client/` — asset del frontend (JS, CSS)
- `dist/server/` — asset del server SSR
- `dist/data/manifest.json` — manifest centrale
- `dist/data/schemas/` — tutti gli JSON Schema
- `dist/data/fasi-lavorative/`, `dist/data/lavorazioni/`, ecc. — directory dati (vuote se nessun archivio pubblicato)

Per pubblicare su Codeberg Pages, copiare il contenuto di `dist/` nella repository di Codeberg Pages e abilitare Pages nelle impostazioni del repository.

### 8.12 Pubblicazione su Codeberg Pages (procedura futura)

1. Aggiungere i file JSON degli archivi nelle directory corrispondenti sotto `data/`.
2. Calcolare SHA-256 di ogni file archivio e aggiornare `data/manifest.json` con hash reali, conteggi record e versioni.
3. Aggiornare `catalog_version` e `updated_at` nel manifest.
4. Impostare `base` in `vite.config.ts` per corrispondere al percorso di pubblicazione su Codeberg Pages.
5. Eseguire `bun run build` (copia automaticamente `data/` in `dist/data/`).
6. Pubblicare il contenuto di `dist/` su Codeberg Pages.
7. L'applicazione recupererà il manifest da `BASE_URL + "data/manifest.json"` agli avvii successivi.

---

## 9. Note

- Non sono stati inseriti dati tecnici di sicurezza (prescrizioni operative) per evitare di presentare contenuti non verificati come autoritativi.
- Gli archivi dati (`data/fasi-lavorative/`, `data/lavorazioni/`, ecc.) sono directory vuote in attesa di contenuti reali da pubblicare su Codeberg Pages.
- Tutti i test sono stati eseguiti con `bun run test` (142 test passati, 0 saltati).
- La build di produzione è stata completata con `bun run build`.
