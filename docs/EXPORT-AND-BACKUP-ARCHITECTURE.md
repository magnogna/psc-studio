# Esportazione e Backup — PSC Studio (FASE 4A)

Questo documento descrive l'architettura di esportazione dei documenti professionali e di backup del sistema PSC Studio, distinguendo chiaramente tra file esportati non cifrati e backup cifrati.

## Stato

Documento di analisi e progettazione (FASE 4A). Nessuna implementazione di esportazione o backup è stata modificata in questa fase.

---

## 1. Separazione fondamentale

| Tipo di file | Cifratura | Scopo | Leggibilità |
|--------------|-----------|-------|-------------|
| **PDF esportato** | No | Condivisione, stampa, consegna a committenti | Standard, senza password |
| **DOCX esportato** | No | Modifica, elaborazione ulteriore | Standard Office Open XML |
| **DSF2 esportato** | No | Interoperabilità con ACCA CerTus | Standard DSF2 |
| **Backup PSC Studio** | Sì | Ripristino archivio personale | Solo con password corretta |

La cifratura interna di PSC Studio non deve mai essere applicata automaticamente ai documenti esportati destinati all'interoperabilità o alla condivisione professionale.

---

## 2. Esportazione PDF

### 2.1 Caratteristiche

- Generato in formato PDF standard.
- Leggibile senza password.
- Non cifrato automaticamente da PSC Studio.
- Normalmente condivisibile e stampabile.
- Non richiede chiave PSC Studio per essere aperto.

### 2.2 Avviso all'utente

Prima di generare un PDF, mostrare avviso chiaro:

> "Il file esportato non sarà cifrato e potrà essere letto da chiunque ne entri in possesso."

L'esportazione deve essere esplicitamente richiesta dall'utente.

### 2.3 Protezione facoltativa

L'eventuale protezione mediante password del singolo PDF è una funzione separata, facoltativa e non attiva per impostazione predefinita. Non fa parte della cifratura interna di PSC Studio.

---

## 3. Esportazione DOCX

### 3.1 Caratteristiche

- Generato in formato Office Open XML standard.
- Normalmente modificabile.
- Non cifrato automaticamente.
- Non richiede password per l'apertura.

### 3.2 Avviso all'utente

Stesso avviso del PDF: il file non sarà cifrato.

---

## 4. Esportazione DSF2

### 4.1 Obiettivo

Mantenere l'interoperabilità con utenti che utilizzano ACCA CerTus. I file DSF2 esportati devono essere generati senza cifratura aggiuntiva introdotta da PSC Studio.

### 4.2 Flusso di esportazione

```
1. Dati personali decifrati in memoria dal contenitore locale cifrato.
2. Conversione nel formato DSF2 previsto dal motore esistente (src/lib/dsf2/).
3. Generazione del file DSF2 non cifrato.
4. Download del file da parte dell'utente.
5. Possibilità di trasferire il file a un altro professionista.
6. Possibilità di importare il file in un'installazione compatibile di CerTus, nei limiti della compatibilità effettivamente verificata.
```

### 4.3 Importazione DSF2 in PSC Studio

- Validazione del file DSF2 importato.
- Conservazione dei dati nel contenitore locale cifrato (se l'archivio locale è sbloccato).
- La cifratura interna non altera il formato DSF2.

### 4.4 Compatibilità CerTus

- Non dichiarare compatibilità CerTus senza prove reali.
- La verifica reale richiede file DSF2 e versioni specifiche di CerTus.
- Il motore DSF2 esistente non è modificato in questa fase.

---

## 5. Backup PSC Studio (cifrati)

### 5.1 Scopo

I backup consentono il ripristino completo dell'archivio personale dell'utente su lo stesso o un altro dispositivo.

### 5.2 Contenuto

| Incluso | Escluso |
|---------|---------|
| Progetti, cantieri, PSC, POS | Password principale in chiaro |
| Documenti e allegati personali | Chiave del vault in chiaro |
| Modifiche e annotazioni | Cataloghi pubblici JSON (scaricabili da Codeberg Pages) |
| Archivi personalizzati e copie locali | API key OpenRouter in chiaro (cifrata se presente) |
| Metadati di versione e sincronizzazione | Dati non personali dell'applicazione |
| Versione protetta della chiave del vault | |

### 5.3 Proprietà

| Proprietà | Descrizione |
|-----------|-------------|
| Cifratura | Tutti i dati personali cifrati prima del salvataggio. |
| Versionamento | Formato versionato per future migrazioni. |
| Integrità | Verifica crittografica di integrità e autenticità. |
| Ripristino | Con password corretta o chiave di recupero. |
| Portabilità | Trasferibile su altro dispositivo. |

### 5.4 Distinzione dai file esportati

I backup PSC Studio sono distinti da PDF, DOCX e DSF2:
- I backup sono per il ripristino del sistema PSC Studio.
- PDF/DOCX/DSF2 sono per condivisione professionale e interoperabilità.
- I backup non possono essere aperti come documenti professionali.
- PDF/DOCX/DSF2 non possono essere usati per ripristinare PSC Studio.

---

## 6. Operazioni di backup e ripristino

| Operazione | Descrizione |
|------------|-------------|
| Esportazione backup | Crea file cifrato con tutti i dati personali. |
| Conservazione | L'utente conserva il file backup. |
| Trasferimento | Il file può essere copiato su altro dispositivo. |
| Ripristino | Decifra il backup con la password corretta e ripristina i dati. |
| Verifica integrità | Controllo crittografico prima del ripristino. |

---

## 7. Limitazioni e avvertenze

| Avvertenza | Descrizione |
|------------|-------------|
| Perdita password | Senza password e senza chiave di recupero, i dati cifrati non sono recuperabili. |
| Nessun recupero magico | PSC Studio non può recuperare una password dimenticata. |
| Backup non cifrati non esistono | Tutti i backup PSC Studio sono cifrati. |
| File esportati non protetti | PDF, DOCX, DSF2 non hanno protezione PSC Studio. |

---

## 8. File correlati

| Documento | Contenuto |
|-----------|-----------|
| `docs/LOCAL-ENCRYPTION-ARCHITECTURE.md` | Architettura cifratura, gerarchia chiavi, password |
| `docs/LOCAL-DATA-MIGRATION.md` | Migrazione dati verso contenitore cifrato |
| `docs/AI-PRIVACY-SECURITY.md` | Sicurezza chiave API OpenRouter |
| `docs/DATA-ARCHITECTURE.md` | Modello dati canonico e archivi JSON condivisi |

---

## 9. Conferma perimetro FASE 4A

Questo documento descrive solo l'architettura di esportazione e backup progettata. Nessuna modifica al motore DSF2, nessuna generazione di backup, nessuna esportazione implementata, nessun dato cifrato o decifrato.
