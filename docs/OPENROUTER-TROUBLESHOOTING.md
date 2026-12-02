# Risoluzione problemi OpenRouter — OpenPSC Studio (FASE 4B)

Questo documento raccoglie i problemi comuni e le relative soluzioni per l'integrazione OpenRouter di OpenPSC Studio.

## Stato

Implementazione completata (FASE 4B).

---

## 1. Chiave API non configurata

**Sintomi**: Il test di connessione restituisce errore `api-key-missing`. Le funzioni AI non sono disponibili.

**Causa**: L'utente non ha ancora inserito la propria API key OpenRouter.

**Soluzione**: Inserire la chiave API nel campo mascherato delle impostazioni AI e premere "Salva" o "Applica". La chiave è mantenuta solo in memoria per la sessione corrente.

---

## 2. Chiave API non valida (errore 401)

**Sintomi**: Il test di connessione o una richiesta di completamento fallisce con codice `api-key-invalid` o status HTTP 401.

**Causa**: La chiave API inserita è errata, scaduta o revocata.

**Soluzione**: Verificare la chiave API sul pannello di OpenRouter (https://openrouter.ai/keys). Inserire nuovamente la chiave corretta e ripetere il test di connessione.

---

## 3. Errore 403 (accesso non autorizzato)

**Sintomi**: Richiesta rifiutata con codice `forbidden`.

**Causa**: La chiave è valida ma non ha i permessi necessari per il modello richiesto o per l'operazione.

**Soluzione**: Verificare i permessi della chiave sul pannello OpenRouter. Se necessario, generare una nuova chiave con i permessi appropriati.

---

## 4. Limite di richieste superato (errore 429)

**Sintomi**: Errore `rate-limited` con messaggio "Limite di richieste superato".

**Causa**: Superato il rate limit della chiave API o del modello.

**Soluzione**: Attendere prima di ripetere la richiesta. Non effettuare retry automatici. Verificare i limiti di quota sul pannello OpenRouter.

---

## 5. Modello non disponibile

**Sintomi**: Il modello selezionato non appare nell'elenco o la richiesta fallisce con `model-not-available`.

**Causa**: Il modello è stato rimosso da OpenRouter o non è accessibile con la chiave corrente.

**Soluzione**: Ricaricare l'elenco modelli e selezionare un modello diverso. Non viene effettuata selezione automatica.

---

## 6. Errore di rete o CORS

**Sintomi**: Errore `network-error` o `cors-error`. Il browser non riesce a contattare OpenRouter.

**Causa**: Mancanza di connessione internet, blocco firewall, oppure il server OpenRouter non consente richieste CORS dall'origine dell'applicazione.

**Soluzione**:
- Verificare la connessione internet
- Se il problema è CORS, l'applicazione non può utilizzare proxy o intermediari non controllati. Il limite deve essere documentato e l'utente informato che la funzione AI non è disponibile in quella configurazione di rete.

---

## 7. Risposta JSON non valida

**Sintomi**: Errore `invalid-json` o `schema-validation-failed`.

**Causa**: Il modello ha restituito una risposta non parsabile o non conforme allo schema atteso.

**Soluzione**: Riprovare la richiesta con un prompt più chiaro o un modello diverso. L'output non valido non viene mai inserito nei dati del progetto.

---

## 8. Risposta incompleta

**Sintomi**: Errore `incomplete-response`.

**Causa**: Il modello ha restituito una risposta vuota o interrotta.

**Soluzione**: Riprovare la richiesta. Verificare che il modello selezionato supporti la lunghezza di output richiesta.

---

## 9. Errore server (5xx)

**Sintomi**: Errore `server-error` con status 500, 502, 503, 504.

**Causa**: Problema temporaneo sui server di OpenRouter.

**Soluzione**: Attendere e riprovare. Non effettuare retry automatici a pagamento.

---

## 10. Chiave visibile in DevTools

**Sintomi**: La chiave API è visibile negli strumenti di sviluppo del browser o nelle richieste di rete.

**Causa**: Limite architetturale delle applicazioni browser-only: la chiave deve essere inviata nell'header della richiesta HTTP.

**Soluzione**: Questo è un comportamento atteso, non un bug. L'utente deve essere consapevole che la chiave è osservabile durante l'uso autorizzato. Non inserire la chiave su dispositivi condivisi o non sicuri.

---

## 11. Nessun modello visualizzato

**Sintomi**: L'elenco modelli è vuoto o non si carica.

**Causa**: Errore di rete, chiave non valida, o OpenRouter non restituisce modelli per la chiave corrente.

**Soluzione**: Eseguire il test di connessione. Se fallisce, verificare la chiave API. Se riesce ma l'elenco è vuoto, verificare sul pannello OpenRouter che la chiave abbia accesso a modelli.

---

## 12. Costi non visualizzati

**Sintomi**: I campi di costo sono vuoti o mostrano "non disponibile".

**Causa**: Il modello o la risposta non include informazioni di prezzo.

**Soluzione**: I costi sono mostrati solo quando OpenRouter li restituisce. Non vengono inventate stime. Verificare sul pannello OpenRouter i prezzi dei modelli.

---

## 13. Richiesta annullata

**Sintomi**: Errore `request-aborted`.

**Causa**: L'utente ha annullato la richiesta o il timeout è scaduto.

**Soluzione**: Riprovare la richiesta. Il timeout predefinito è 30 secondi, configurabile.

---

## 14. File di riferimento

| Documento | Contenuto |
|-----------|-----------|
| `docs/OPENROUTER-IMPLEMENTATION.md` | Architettura implementata |
| `docs/OPENROUTER-MODELS.md` | Gestione modelli dinamici |
| `docs/OPENROUTER-SECURITY.md` | Sicurezza chiave API e privacy |
| `docs/AI-PRIVACY-SECURITY.md` | Strategia sicurezza e privacy generale |
