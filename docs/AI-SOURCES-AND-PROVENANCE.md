# Fonti e Provenienza — OpenPSC Studio (FASE 4C)

Questo documento descrive il sistema di tracciamento delle fonti e provenienza dei contenuti generati dall'AI in OpenPSC Studio.

## Stato

Implementazione completata (FASE 4C).

---

## 1. Principio

Ogni contenuto tecnico generato dall'AI deve poter essere ricondotto a fonti identificabili e verificabili. Il sistema distingue tra:

- **Informazioni fornite dall'utente** (provenienza: `user`)
- **Informazioni provenienti dagli archivi condivisi** (provenienza: `catalog`)
- **Informazioni generate dall'AI** (provenienza: `ai`)

---

## 2. Fonti prioritarie ammesse

| Fonte | Utilizzo consentito |
|-------|---------------------|
| Normattiva | Riferimenti normativi per PSC |
| INAIL | Prevenzione e sicurezza sul lavoro |
| Ministeri e amministrazioni pubbliche | Riferimenti istituzionali |
| Regione Lombardia e altri enti regionali | Prezzari, descrizioni lavorazioni, informazioni economiche |
| Documentazione ufficiale dei produttori | Caratteristiche tecniche macchine e attrezzature |
| Altre fonti istituzionali identificabili | Riferimenti pertinenti |

---

## 3. Fonti NON ammesse come autorevoli

- Forum, blog, siti commerciali
- Fonti non verificabili
- Fonti con copyright non chiaro (senza verifica licenza)

---

## 4. Registro fonti

Per ogni contenuto tecnico generato, il sistema registra:

| Campo | Descrizione |
|-------|-------------|
| `authority` | Ente o autore (es. INAIL, Normattiva, Produttore X) |
| `title` | Titolo del documento o norma |
| `url` | URL di riferimento, se disponibile |
| `version` | Versione della norma o documento |
| `accessedAt` | Data di consultazione |
| `pageOrSection` | Pagina o paragrafo di riferimento |
| `contentSupported` | Descrizione del contenuto supportato dalla fonte |
| `license` | Licenza e condizioni di riutilizzo |
| `verified` | Booleano: fonte verificabile o meno |

---

## 5. File implementati

| Percorso | Descrizione |
|----------|-------------|
| `src/lib/ai/sources/source-registry.ts` | Registro fonti e tracciamento associazioni |
| `src/lib/ai/sources/index.ts` | Esportazioni modulo fonti |

---

## 6. Regole di utilizzo

1. **Non inventare riferimenti normativi**: non citare leggi, articoli o pagine che non sono state realmente consultate
2. **Non presumere copyright libero**: una fonte istituzionale non è automaticamente libera da copyright
3. **Segnalare fonti non verificabili**: se una fonte non può essere verificata, il sistema deve segnalarlo esplicitamente
4. **Distinguere fonte consultata da conoscenza generale**: l'AI deve distinguere tra informazioni derivanti da fonti effettivamente consultate e conoscenza generale del modello
5. **Tracciabilità**: ogni proposta generata dall'AI deve contenere i riferimenti alle fonti utilizzate

---

## 6. File correlati

| Documento | Contenuto |
|-----------|-----------|
| `docs/AI-ASSISTANT.md` | Architettura assistente AI generale |
| `docs/AI-CONTEXT-PRIVACY.md` | Privacy e minimizzazione dati |
