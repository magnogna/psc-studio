# Integrazione OpenRouter — PSC Studio (FASE 4A)

Questo documento descrive l'architettura tecnica di integrazione con OpenRouter come provider di intelligenza artificiale per PSC Studio.

## Stato

Documento di analisi e progettazione (FASE 4A). Nessuna implementazione del codice AI è stata effettuata in questa fase.

---

## 1. Principi fondamentali

| Principio | Descrizione |
|-----------|-------------|
| **API ufficiali** | Utilizzo esclusivo delle API documentate di OpenRouter. Nessun endpoint, parametro o modello inventato. |
| **Accesso diretto dal browser** | Nessun proxy, nessun backend intermedio, nessun servizio di terze parti. |
| **API key personale** | Ogni utente utilizza la propria chiave OpenRouter. Nessuna chiave condivisa di PSC Studio. |
| **Chiave in memoria volatile** | La chiave non è mai salvata su disco, localStorage, sessionStorage, IndexedDB o cookie. |
| **Nessuna credenziale persistente** | La chiave è cancellata al ricaricamento della pagina o chiusura del tab. |
| **Nessun OAuth inventato** | Non sono implementati flussi OAuth o PKCE proprietari. |
| **CORS diretto** | Richieste browser dirette a OpenRouter. Se non compatibili, si documenta il limite senza proxy insicuro. |

---

## 2. Endpoint OpenRouter previsti

In base alla documentazione pubblica di OpenRouter (https://openrouter.ai/docs), le operazioni previste sono:

| Operazione | Endpoint | Metodo | Scopo |
|------------|----------|--------|-------|
| Lista modelli | `/api/v1/models` | GET | Recupero dinamico modelli disponibili |
| Chat completions | `/api/v1/chat/completions` | POST | Richieste di generazione AI |
| Structured output | `/api/v1/chat/completions` | POST | Output JSON strutturato (quando supportato) |

**Nota**: prima dell'implementazione (FASE 4B+), verificare la documentazione aggiornata di OpenRouter per endpoint, header richiesti, autenticazione, rate limits, errori e limiti dei modelli.

---

## 3. Client OpenRouter (`src/lib/ai/openrouter/openrouter-client.ts`)

Il client è responsabile delle chiamate HTTP dirette verso OpenRouter tramite l'API `fetch` nativa del browser.

### 3.1 Responsabilità

- Costruzione delle richieste HTTP verso gli endpoint OpenRouter.
- Inserimento della chiave API nell'header `Authorization: Bearer <chiave>`.
- Gestione timeout, abort, rate limit (HTTP 429), errori HTTP.
- Parsing delle risposte.
- Restituzione di errori tipizzati al chiamante.

### 3.2 Esempio di richiesta (illustrativo)

```http
POST https://openrouter.ai/api/v1/chat/completions
Authorization: Bearer <chiave_in_memoria>
Content-Type: application/json

{
  "model": "<id_modello_selezionato>",
  "messages": [
    { "role": "system", "content": "..." },
    { "role": "user", "content": "..." }
  ],
  "response_format": { "type": "json_object" },
  "temperature": 0.2
}
```

**Nota**: il payload effettivo dipende dalle capacità del modello selezionato. Se il modello non supporta `response_format`, si usa fallback con prompt che richiede JSON e validazione locale.

### 3.3 Gestione errori

| Errore | Gestione |
|--------|----------|
| 401 Unauthorized | Chiave non valida. Richiesta di reinserimento. |
| 429 Rate limit | Errore mostrato all'utente. Nessun retry automatico. |
| Timeout | Abort richiesta. Errore mostrato. |
| Rete non disponibile | Errore mostrato. Nessuna modifica al progetto. |
| Output non valido | Rifiuto output. Nessuna modifica al progetto. |

Nessun retry automatico che possa generare costi senza autorizzazione esplicita.

---

## 4. Servizio modelli (`src/lib/ai/openrouter/models-service.ts`)

### 4.1 Recupero dinamico

L'applicazione recupera dinamicamente la lista dei modelli disponibili tramite l'endpoint `GET /api/v1/models`.

Non sono hardcodati identificativi di modelli. L'utente sceglie manualmente il modello tra quelli restituiti da OpenRouter.

### 4.2 Informazioni visualizzate

Per ogni modello, quando disponibili:

| Campo | Descrizione |
|-------|-------------|
| Nome | Nome leggibile del modello. |
| Provider | Fornitore del modello. |
| Identificativo | ID utilizzato nelle richieste API. |
| Costo input | Prezzo per token di input (quando disponibile). |
| Costo output | Prezzo per token di output (quando disponibile). |
| Contesto massimo | Numero massimo di token di contesto. |
| Capacità | Capacità dichiarate (es. output strutturato, JSON). |
| Supporto JSON | Se il modello supporta output JSON strutturato. |

### 4.3 Gestione modelli rimossi

Se un modello precedentemente selezionato non è più disponibile, l'applicazione segnala all'utente e consente di selezionare un modello diverso.

---

## 5. Output strutturati

### 5.1 Preferenza JSON

L'integrazione privilegia output strutturati in formato JSON validabile.

### 5.2 Verifica capacità

Prima di richiedere output strutturato, l'applicazione verifica che il modello selezionato supporti tale capacità (tramite i dati restituiti da OpenRouter o tramite test di funzionalità).

### 5.3 Fallback

Se il modello non supporta output strutturato nativo, si prevede:
- Prompt che richiede esplicitamente JSON;
- Parsing e validazione locale del risultato;
- Rifiuto dell'output se non valido.

### 5.4 Validazione locale obbligatoria

Ogni output di OpenRouter è trattato come dato non attendibile. Viene validato localmente (JSON Schema, Zod) prima di essere utilizzato nel progetto.

---

## 6. Configurazione (`src/lib/ai/ai-config.ts`)

### 6.1 Configurazione AI

```typescript
interface AIConfig {
  provider: "openrouter";
  apiKey?: string;           // Solo in memoria volatile
  modelId?: string;          // ID modello selezionato dall'utente
  baseUrl: string;           // https://openrouter.ai/api/v1
  timeoutMs: number;         // Timeout richieste
  maxArchiveSizeBytes: number; // Limite dimensione payload
}
```

### 6.2 Selezione modello

La selezione del modello è modificabile senza cambiare codice. Non è fissato un singolo modello come dipendenza permanente.

---

## 7. Sessione AI (`src/lib/ai/ai-session.ts`)

### 7.1 Ciclo di vita

1. Utente inserisce chiave API OpenRouter (campo mascherato).
2. Chiave memorizzata in variabile JavaScript (memoria volatile).
3. Test di connessione opzionale (recupero modelli).
4. Sessione AI attiva.
5. Al ricaricamento o chiusura: chiave cancellata automaticamente.

### 7.2 Cosa non viene mai salvato

- localStorage
- sessionStorage
- IndexedDB
- Cookie
- Backup
- Bundle JavaScript
- Variabili VITE_
- URL
- Log o sistemi di segnalazione errori

---

## 8. Flussi di richiesta (sintesi)

Per ogni operazione AI:

```
1. Utente richiede operazione (es. selezione fasi, proposta rischi).
2. Applicazione costruisce contesto minimizzato (solo dati necessari).
3. Schermata anteprima trasmissione:
   - operazione richiesta
   - modello selezionato
   - dati che verranno inviati
   - consenso esplicito richiesto
4. Se utente conferma:
   fetch POST a OpenRouter con chiave in memoria
5. Validazione locale della risposta.
6. Se valida: proposta resa disponibile all'utente per approvazione.
7. Se non valida: errore, nessuna modifica al progetto.
```

---

## 8. Consenso e privacy

Prima di ogni invio a OpenRouter:

- Schermata di anteprima con operazione, modello, dati trasmessi, sezioni coinvolte, informazioni escluse.
- Consenso esplicito richiesto per ogni trasmissione.
- Consenso all'invio separato dall'approvazione dei contenuti generati.
- Minimizzazione dei dati: esclusi nominativi, codici fiscali, numeri telefonici, indirizzi privati, firme, allegati non pertinenti.

---

## 9. Limitazioni note (da verificare in FASE 4B+)

| Limitazione | Descrizione |
|-------------|-------------|
| CORS | Le richieste browser dirette a OpenRouter potrebbero essere bloccate. Se incompatibile, documentare il limite senza proxy insicuro. |
| Chiave in memoria | La chiave è visibile negli strumenti di sviluppo e nelle richieste di rete durante l'utilizzo. Documentare il limite. |
| Costi AI | Stima dei costi solo quando supportata dai dati restituiti da OpenRouter. Nessun retry automatico a pagamento. |

---

## 10. File correlati

| Documento | Contenuto |
|-----------|-----------|
| `docs/AI-ARCHITECTURE.md` | Architettura di alto livello, moduli, principi |
| `docs/AI-DATA-FLOW.md` | Flussi dati tra applicazione, utente e OpenRouter |
| `docs/AI-PRIVACY-SECURITY.md` | Sicurezza, chiave API, consenso, privacy |
| `docs/AI-APPROVAL-WORKFLOW.md` | Checkpoint obbligatorio, stati proposte, dipendenze |
| `docs/AI-OPENROUTER-INTEGRATION.md` | Questo documento |

---

## 11. Conferma perimetro FASE 4A

Questo documento descrive solo l'integrazione tecnica prevista con OpenRouter. Nessuna implementazione del client, nessuna chiave gestita, nessun dato inviato a servizi esterni.
