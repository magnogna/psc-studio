# Privacy e Consenso Trasmissione — OpenPSC Studio (FASE 4C)

Questo documento descrive il sistema di privacy e consenso alla trasmissione dei dati verso OpenRouter implementato nella FASE 4C.

## Stato

Implementazione completata (FASE 4C) per l'architettura. L'interfaccia utente completa per il consenso è predisposta.

---

## 1. Principio di minimizzazione

Prima di ogni invio di dati a OpenRouter, l'applicazione applica il principio di minimizzazione: vengono trasmessi solo i dati strettamente necessari per l'operazione richiesta.

---

## 2. Dati esclusi dalla trasmissione

I seguenti dati sono esclusi dalle trasmissioni a OpenRouter, salvo necessità esplicita e consenso dell'utente:

| Categoria | Esempi |
|-----------|--------|
| Nominativi | Committenti, responsabili, lavoratori, coordinatori |
| Identificativi fiscali | Codici fiscali, Partite IVA |
| Contatti | Numeri telefonici, email, PEC |
| Indirizzi | Indirizzi privati, indirizzi di cantiere dettagliati |
| Firme | Firme digitali o manoscritte |
| Documenti personali | Allegati non pertinenti all'operazione |
| Dati identificativi | Qualsiasi dato che permetta l'identificazione di una persona |

---

## 3. Schermata di anteprima e consenso

Prima di ogni trasmissione, l'utente visualizza:

| Elemento | Descrizione |
|----------|-------------|
| Operazione richiesta | Cosa l'AI deve fare (es. interpretazione intervento, selezione fasi) |
| Modello selezionato | Nome e ID del modello OpenRouter scelto |
| Dati trasmessi | Elenco dei dati del progetto che verranno inviati |
| Sezioni coinvolte | Parti del documento PSC interessate |
| Informazioni escluse | Dati che non saranno trasmessi |
| Dati sensibili rilevati | Eventuali dati personali identificati automaticamente |

L'utente deve fornire un **consenso esplicito** per ogni trasmissione. Il consenso all'invio è **separato** dall'approvazione dei contenuti generati.

---

## 4. File implementati

| Percorso | Descrizione |
|----------|-------------|
| `src/lib/ai/context/context-filter.ts` | Filtro minimizzazione dati |
| `src/lib/ai/context/context-types.ts` | Tipi e opzioni filtro |
| `src/lib/ai/context/context-builder.ts` | Costruttore contesto progetto |

---

## 5. Regole di sicurezza

1. **Nessun invio automatico**: nessun dato del progetto viene trasmesso senza consenso esplicito
2. **Consenso per ogni trasmissione**: una precedente autorizzazione non vale come consenso permanente
3. **Dati minimi**: solo ciò che è strettamente necessario per l'operazione
4. **Modifica del contesto**: l'utente può modificare cosa viene inviato prima di confermare
5. **Trasparenza**: l'utente vede esattamente cosa verrà inviato

---

## 6. File correlati

| Documento | Contenuto |
|-----------|-----------|
| `docs/AI-SECURITY.md` | Sicurezza chiave API e protezione risposte AI |
| `docs/OPENROUTER-SECURITY.md` | Sicurezza integrazione OpenRouter (FASE 4B) |
| `docs/AI-ASSISTANT.md` | Architettura assistente AI generale |
