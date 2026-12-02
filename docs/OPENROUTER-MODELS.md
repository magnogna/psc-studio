# Modelli OpenRouter — OpenPSC Studio (FASE 4B)

Questo documento descrive la gestione dinamica dei modelli OpenRouter nell'integrazione AI di OpenPSC Studio.

## Stato

Implementazione completata (FASE 4B). Nessun modello è hardcodato: l'elenco viene recuperato dall'API ufficiale di OpenRouter.

---

## 1. Recupero modelli

L'endpoint utilizzato è:

```
GET https://openrouter.ai/api/v1/models
```

La risposta contiene un array di oggetti modello con identificativo, nome, descrizione, finestra di contesto, prezzi e architettura.

---

## 2. Informazioni visualizzate

Per ogni modello, quando disponibili nei dati restituiti da OpenRouter:

| Campo | Descrizione | Nota |
|-------|-------------|------|
| `id` | Identificativo del modello | Obbligatorio, usato per le richieste |
| `name` | Nome leggibile | Obbligatorio |
| `provider` | Organizzazione/provider | Derivato dall'ID (prima parte prima di `/`) |
| `description` | Descrizione testuale | Opzionale |
| `contextLength` | Finestra di contesto massima | Da `context_length` o `top_provider.context_length` |
| `maxCompletionTokens` | Token massimi in output | Da `top_provider.max_completion_tokens` |
| `inputModality` | Modalità di input | Da `architecture.modality` |
| `outputModality` | Modalità di output | Da `architecture.modality` |
| `pricing.prompt` | Prezzo input | Per 1 milione di token, quando disponibile |
| `pricing.completion` | Prezzo output | Per 1 milione di token, quando disponibile |
| `pricing.unit` | Unità di misura | "per token" |
| `architecture` | Dettagli architettura | Quando disponibile |
| `topProvider` | Info provider principale | Quando disponibile |

I prezzi sono mostrati **solo quando disponibili** nei dati restituiti, con unità di misura esplicita. Non vengono inventate stime di costo.

---

## 3. Selezione modello

La selezione è **esplicita e manuale**:

- L'utente sceglie il modello dall'elenco recuperato dinamicamente
- Nessun modello è predefinito come dipendenza permanente
- La scelta può essere modificata senza cambiare codice
- Se il modello selezionato non è più disponibile, l'applicazione segnala il problema e consente di sceglierne un altro

---

## 4. Capacità output strutturato

Il supporto a output strutturati (JSON) è determinato basandosi sui dati effettivamente restituiti da OpenRouter:

- Presenza di `architecture` nel modello: indicazione di potenziale supporto
- La validazione finale avviene al momento della richiesta, tramite `response_format` quando supportato
- Fallback: prompt che richiede JSON esplicitamente + validazione locale con Zod

Non si presume che `response_format` garantisca assoluta validità. Ogni risposta viene validata localmente prima dell'uso.

---

## 5. Cache e aggiornamento

- Lista modelli memorizzata in cache temporanea (5 minuti)
- Invalidazione controllata tramite `invalidateCache()` o `forceRefresh`
- L'utente può richiedere l'aggiornamento dell'elenco in qualsiasi momento

---

## 6. Gestione modelli rimossi o non disponibili

- Se un modello precedentemente selezionato non è più nell'elenco, l'applicazione segnala che non è disponibile
- L'utente deve selezionare un modello diverso prima di procedere
- Nessuna selezione automatica di modello sostitutivo

---

## 7. File implementati

| Percorso | Descrizione |
|----------|-------------|
| `src/lib/ai/openrouter/openrouter-types.ts` | Tipi API modelli e chat completions |
| `src/lib/ai/openrouter/openrouter-client.ts` | Client HTTP con recupero modelli |
| `src/lib/ai/openrouter/openrouter-models.ts` | Normalizzazione e servizio modelli |
| `src/lib/ai/services/models-service.ts` | Selezione e capacità modello |
| `src/lib/ai/validators/model-validator.ts` | Validazione Zod modelli |
| `src/lib/ai/__tests__/models-service.test.ts` | Test recupero e parsing modelli |

---

## 8. Limitazioni note

- OpenRouter può modificare lo schema delle risposte in qualsiasi momento: verificare la documentazione ufficiale prima di modifiche
- Alcuni modelli potrebbero non restituire prezzi o contesto: questi campi vengono mostrati come assenti, non inventati
- Il supporto a output strutturato varia tra modelli: verifica richiesta-per-richiesta
