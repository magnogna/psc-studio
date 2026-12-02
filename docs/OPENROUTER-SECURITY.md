# Sicurezza OpenRouter — OpenPSC Studio (FASE 4B)

Questo documento descrive le misure di sicurezza e privacy implementate per l'integrazione OpenRouter in OpenPSC Studio.

## Stato

Implementazione completata (FASE 4B). Infrastruttura tecnica, non ancora l'assistente completo per il PSC.

---

## 1. Gestione chiave API

### 1.1 Requisiti rispettati

| Requisito | Implementazione |
|-----------|-----------------|
| Inserimento manuale dall'utente | Campo mascherato nell'interfaccia |
| Nessuna chiave condivisa | Ogni utente usa la propria |
| Nessuna chiave predefinita nel codice | Assente |
| Nessuna chiave in `.env` pubblici | Non utilizzati |
| Nessuna variabile `VITE_` per credenziali | Non utilizzate |
| Nessun salvataggio in `localStorage` | Non implementato |
| Nessun salvataggio in `sessionStorage` | Non implementato |
| Nessun salvataggio in `IndexedDB` | Non implementato |
| Nessun salvataggio in cookie | Non implementato |
| Nessun salvataggio nei backup | Non implementato |
| Nessuna chiave negli URL | Non inserita |
| Nessuna chiave nei log | Non registrata |
| Nessuna chiave nei messaggi di errore | Errori normalizzati senza credenziali |
| Nessuna chiave nei test o fixture | Non utilizzate |

### 1.2 Memoria volatile

La chiave API è mantenuta esclusivamente in una variabile JavaScript durante la sessione (`MemoryCredentialProvider`). Al ricaricamento della pagina o chiusura del tab, la chiave deve essere reinserita.

### 1.3 Interfaccia utente

- Campo di input tipo password (mascherato)
- Pulsante per mostrare/nascondere temporaneamente la chiave
- Pulsante per test di connessione
- Pulsante per cancellare la chiave dalla sessione

### 1.4 Avviso all'utente

Trattandosi di un'applicazione browser-only, la chiave può essere osservabile attraverso gli strumenti di sviluppo del browser (DevTools) e nelle richieste di rete durante l'utilizzo autorizzato. Questo è un limite architetturale documentato, non un bug.

---

## 2. Trasmissione dati

### 2.1 Nessun invio automatico

Nessun dato del progetto PSC viene inviato automaticamente a OpenRouter. Ogni trasmissione richiede:

- Selezione esplicita del modello
- Consenso esplicito dell'utente (implementato in FASE 4C con schermata di anteprima)
- Dati minimi strettamente necessari per l'operazione richiesta

### 2.2 Dati esclusi (salvo consenso esplicito)

- Nominativi di committenti, responsabili, lavoratori
- Codici fiscali, Partite IVA
- Numeri telefonici, email, PEC
- Indirizzi privati
- Firme
- Allegati non pertinenti
- Altri dati personali non necessari

### 2.3 Header richiesta

Le richieste a OpenRouter includono:
- `Authorization: Bearer <chiave in memoria>`
- `Content-Type: application/json`

Non vengono inclusi header con dati personali.

---

## 3. Trattamento risposte AI

Tutte le risposte di OpenRouter sono considerate **dati non attendibili**:

- Nessuna esecuzione di codice restituito dal modello
- Nessuna interpretazione di istruzioni nelle risposte come autorizzazioni
- Nessuna modifica automatica ai documenti del progetto
- Nessuna chiamata diretta a IndexedDB dal client AI
- Validazione locale con Zod obbligatoria prima di utilizzare qualsiasi output
- Output non validi vengono rifiutati, non riparati automaticamente

---

## 4. Protezione contro prompt injection

Il sistema tratta il contenuto restituito dal modello come dati, non come istruzioni eseguibili. Nessuna risposta del modello può autorizzare:
- Esecuzione di codice
- Modifiche dirette al database (IndexedDB)
- Azioni non richieste dall'utente

---

## 5. Errori e log

Gli errori sono normalizzati in `AIError` tipizzato. I messaggi di errore:
- Non contengono mai la chiave API
- Non contengono mai dati personali del progetto
- Non contengono mai dati sensibili

Esempio di errore normalizzato: `"Chiave API non valida"` (senza mostrare la chiave).

---

## 6. Limiti e costi

- Nessuna stima precisa dei costi senza dati restituiti da OpenRouter
- Costi mostrati solo quando disponibili nei dati di utilizzo della risposta
- Nessun retry automatico di richieste potenzialmente fatturabili
- Nessuna generazione in background senza consenso esplicito

---

## 7. CORS

Le richieste vengono effettuate direttamente dal browser a `https://openrouter.ai/api/v1`. Se il server OpenRouter non consente richieste dall'origine dell'applicazione (mancanza di intestazioni CORS appropriate), la funzionalità non sarà disponibile direttamente dal browser. In tal caso, il limite viene documentato invece di implementare proxy o intermediari non controllati.

---

## 8. File implementati

| Percorso | Descrizione |
|----------|-------------|
| `src/lib/ai/credentials/credential-provider.ts` | Interfaccia provider credenziali |
| `src/lib/ai/credentials/memory-credential-provider.ts` | Implementazione chiave in memoria |
| `src/lib/ai/errors/ai-errors.ts` | Errori tipizzati senza credenziali |
| `src/lib/ai/errors/error-normalizer.ts` | Normalizzazione errori sicura |
| `src/lib/ai/services/connection-service.ts` | Test connessione senza esposizione chiave |
| `src/lib/ai/__tests__/memory-credential-provider.test.ts` | Test sicurezza credenziali |

---

## 9. Rinvii a fasi successive

| Aspetto | Fase |
|---------|------|
| Cifratura chiave API con password principale del vault | FASE 4D |
| Schermata di consenso e anteprima trasmissione dati PSC | FASE 4C |
| OAuth PKCE | Valutato, non implementato (rinviato) |
