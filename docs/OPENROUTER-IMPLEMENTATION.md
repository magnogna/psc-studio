# Implementazione OpenRouter — OpenPSC Studio (FASE 4B)

Questo documento descrive l'implementazione tecnica dell'integrazione OpenRouter realizzata nella FASE 4B.

## Stato

Implementazione completata (FASE 4B). Il modulo `src/lib/ai/` fornisce l'infrastruttura tecnica per l'accesso a OpenRouter direttamente dal browser.

---

## 1. Architettura implementata

```
src/lib/ai/
├── types.ts              # Tipi condivisi (config, credenziali, proposte, errori)
├── ai-config.ts          # Configurazione AI (base URL, timeout, limiti)
├── index.ts              # Esportazioni pubbliche
│
├── errors/
│   ├── ai-errors.ts          # Errori tipizzati (AIError)
│   └── error-normalizer.ts   # Normalizzazione errori fetch/HTTP
│
├── openrouter/
│   ├── openrouter-types.ts   # Tipi API OpenRouter (modelli, chat completions)
│   ├── openrouter-errors.ts  # Errori specifici OpenRouter
│   ├── openrouter-client.ts  # Client HTTP diretto a OpenRouter
│   ├── openrouter-models.ts  # Servizio recupero e normalizzazione modelli
│   └── openrouter-response.ts# Estrazione contenuto, uso token, calcolo costi
│
├── credentials/
│   ├── credential-provider.ts    # Interfaccia astratta provider credenziali
│   └── memory-credential-provider.ts  # Implementazione in memoria (fase 4B)
│
├── services/
│   ├── connection-service.ts   # Test di connessione OpenRouter
│   ├── models-service.ts       # Selezione modello e capacità
│   └── completion-service.ts   # Servizio chat completions con validazione
│
├── validators/
│   └── model-validator.ts      # Schemi Zod per modelli e risposte AI
│
└── __tests__/
    ├── models-service.test.ts
    ├── openrouter-client.test.ts
    ├── memory-credential-provider.test.ts
    ├── response-validator.test.ts
    ├── connection-service.test.ts
    └── completion-service.test.ts
```

---

## 2. Endpoint OpenRouter utilizzati

| Endpoint | Metodo | Scopo |
|----------|--------|-------|
| `https://openrouter.ai/api/v1/models` | GET | Recupero dinamico elenco modelli |
| `https://openrouter.ai/api/v1/chat/completions` | POST | Richiesta di completamento al modello |

**Nota**: prima di qualsiasi modifica, verificare la documentazione ufficiale aggiornata su https://openrouter.ai/docs

---

## 3. Client OpenRouter (`openrouter-client.ts`)

Il client `OpenRouterClient` è indipendente dall'interfaccia grafica e responsabile di:

- Costruzione richieste HTTP verso gli endpoint OpenRouter
- Inserimento header `Authorization: Bearer <chiave>` e `Content-Type: application/json`
- Gestione timeout e `AbortController`
- Parsing risposte JSON
- Normalizzazione errori HTTP (401, 403, 429, 400, 5xx)
- Gestione risposte malformate e non-JSON
- Verifica raggiungibilità (`ping`)

Nessun retry automatico di richieste potenzialmente fatturabili.

---

## 4. Gestione credenziali

### 4.1 `CredentialProvider` (interfaccia)

Interfaccia astratta per il recupero della chiave API:
- `hasKey()`, `getKey()`, `setKey()`, `clearKey()`, `getState()`

### 4.2 `MemoryCredentialProvider` (implementazione fase 4B)

- Chiave mantenuta esclusivamente in memoria volatile durante la sessione
- Non salvata in localStorage, sessionStorage, IndexedDB, cookie, variabili VITE_, bundle, URL, log
- Cancellata al ricaricamento della pagina
- Visualizzazione mascherata (ultimi 4 caratteri visibili)

**Nota**: la cifratura completa con password principale del vault è prevista per la FASE 4D.

---

## 5. Servizi

| Servizio | Responsabilità |
|----------|----------------|
| `ConnectionService` | Test di connessione, verifica autenticazione e raggiungibilità |
| `ModelSelectionService` | Recupero lista modelli, selezione esplicita, verifica capacità output strutturato |
| `CompletionService` | Invio richieste chat completions, validazione risposte, annullamento, calcolo costi |

---

## 6. Output strutturati

L'integrazione privilegia output JSON strutturati quando supportati dal modello:

1. **JSON Schema strutturato** tramite `response_format` (quando supportato)
2. **JSON mode** (`response_format: { type: "json_object" }`)
3. **Risposta testuale con istruzioni di formato** come fallback controllato

Ogni risposta viene validata localmente con Zod prima di essere utilizzata. Output non validi vengono rifiutati.

---

## 7. Gestione errori

Gli errori sono normalizzati in `AIError` tipizzato con codice, messaggio comprensibile, status code, provider, flag retryable e billable. Nessuna chiave API o dato personale viene mai esposto nei messaggi di errore.

Codici principali: `api-key-missing`, `api-key-invalid`, `unauthorized`, `forbidden`, `rate-limited`, `bad-request`, `model-not-available`, `model-parameter-not-supported`, `server-error`, `timeout`, `request-aborted`, `cors-error`, `network-error`, `invalid-json`, `incomplete-response`, `schema-validation-failed`, `unknown`.

---

## 8. Limiti e costi

- Limiti configurabili per token input/output, timeout, dimensione richiesta
- Stima costi mostrata solo quando i prezzi sono restituiti da OpenRouter
- Nessuna stima precisa senza tokenizzazione affidabile
- Nessun retry automatico di richieste a pagamento

---

## 9. Test

I test Vitest coprono:
- Parsing lista modelli e dati incompleti
- Normalizzazione errori (401, 429, rete, JSON non valido)
- CredentialProvider in memoria (masking, stato, rimozione)
- Timeout, AbortController
- Risposte valide e malformate
- Validazione Zod (modelli, risposte AI)
- Test di connessione (chiave mancante, 401, rete)
- Completamento (risposta valida, uso token, calcolo costi, annullamento)
- Protezione da esposizione accidentale della chiave

Nessuna API key reale utilizzata nei test. Nessuna chiamata a pagamento durante la suite.

---

## 10. Limitazioni note

| Limitazione | Descrizione |
|-------------|-------------|
| CORS | Richieste browser dirette a OpenRouter potrebbero essere bloccate da alcuni server. Se incompatibile, documentare il limite senza proxy insicuro. |
| Chiave in memoria | Visibile in DevTools e richieste di rete durante l'uso autorizzato. Documentato come limite architetturale browser-only. |
| Streaming | Non implementato in FASE 4B. Architettura predisposta per aggiunta successiva. |
| Costi AI | Stima solo quando restituiti da OpenRouter. Nessun retry automatico a pagamento. |

---

## 11. File creati o modificati

### Creati (FASE 4B)

| Percorso | Descrizione |
|----------|-------------|
| `src/lib/ai/types.ts` | Tipi condivisi |
| `src/lib/ai/ai-config.ts` | Configurazione AI |
| `src/lib/ai/index.ts` | Esportazioni pubbliche |
| `src/lib/ai/errors/ai-errors.ts` | Errori tipizzati |
| `src/lib/ai/errors/error-normalizer.ts` | Normalizzazione errori |
| `src/lib/ai/openrouter/openrouter-types.ts` | Tipi API OpenRouter |
| `src/lib/ai/openrouter/openrouter-errors.ts` | Errori specifici OpenRouter |
| `src/lib/ai/openrouter/openrouter-client.ts` | Client HTTP OpenRouter |
| `src/lib/ai/openrouter/openrouter-models.ts` | Servizio modelli |
| `src/lib/ai/openrouter/openrouter-response.ts` | Gestione risposte e costi |
| `src/lib/ai/credentials/credential-provider.ts` | Interfaccia provider credenziali |
| `src/lib/ai/credentials/memory-credential-provider.ts` | Implementazione memoria |
| `src/lib/ai/services/connection-service.ts` | Test connessione |
| `src/lib/ai/services/models-service.ts` | Selezione modello |
| `src/lib/ai/services/completion-service.ts` | Servizio completions |
| `src/lib/ai/validators/model-validator.ts` | Validatori Zod |
| `src/lib/ai/__tests__/models-service.test.ts` | Test modelli |
| `src/lib/ai/__tests__/openrouter-client.test.ts` | Test client |
| `src/lib/ai/__tests__/memory-credential-provider.test.ts` | Test credenziali |
| `src/lib/ai/__tests__/response-validator.test.ts` | Test validatori |
| `src/lib/ai/__tests__/connection-service.test.ts` | Test connessione |
| `src/lib/ai/__tests__/completion-service.test.ts` | Test completions |

### Documentazione creata

- `docs/OPENROUTER-IMPLEMENTATION.md` (questo documento)
- `docs/OPENROUTER-MODELS.md`
- `docs/OPENROUTER-SECURITY.md`
- `docs/OPENROUTER-TROUBLESHOOTING.md`

---

## 12. Dipendenze

Nessuna nuova dipendenza installata. Utilizzate:
- `zod` (già presente) per validazione
- `fetch` nativo del browser per richieste HTTP
- Web Crypto API non utilizzata in FASE 4B (riservata a FASE 4D)

---

## 13. Rinvii a fasi successive

| Aspetto | Fase |
|---------|------|
| Cifratura chiave API con password principale vault | FASE 4D |
| Assistente completo per compilazione PSC | FASE 4C |
| Consenso e anteprima trasmissione dati PSC | FASE 4C |
| Output streaming | FASE 4C/4E |
| Sincronizzazione WebDAV | FASE 5 |
