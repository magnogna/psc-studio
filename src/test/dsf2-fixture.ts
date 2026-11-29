import { deflate } from "pako";
import { BASE, PAYLOAD, SECTOR } from "@/lib/dsf2/container";

const CHUNK = 1 << 20;

/** Synthetic sectors for parser regression tests, not an ACCA-compatible file generator. */
export function syntheticDsf2(xmls: string[]): Uint8Array {
  const encoder = new TextEncoder();
  const bodies = xmls.map((xml) => {
    const bytes = encoder.encode(xml);
    const chunks: Uint8Array[] = [];
    for (let p = 0; p < bytes.length; p += CHUNK) chunks.push(deflate(bytes.subarray(p, p + CHUNK)));
    const body = new Uint8Array(0x80 + chunks.reduce((n, chunk) => n + 16 + chunk.length, 0));
    body.set(encoder.encode("AACS"));
    const view = new DataView(body.buffer);
    view.setUint32(12, chunks.length, true);
    let offset = 0x80;
    chunks.forEach((chunk, i) => {
      view.setUint32(offset, chunk.length, true);
      view.setUint32(offset + 4, Math.min(CHUNK, bytes.length - i * CHUNK), true);
      view.setUint32(offset + 8, 0, true); // deliberately unknown control field
      view.setUint32(offset + 12, chunk.length + 16, true);
      body.set(chunk, offset + 16);
      offset += chunk.length + 16;
    });
    return body;
  });
  const total = 1 + bodies.reduce((n, body) => n + 1 + Math.ceil(body.length / PAYLOAD), 0);
  const raw = new Uint8Array(BASE + total * SECTOR);
  raw.set(encoder.encode("AAMVHFSS"));
  const view = new DataView(raw.buffer);
  let sector = 1;
  for (const body of bodies) {
    const count = Math.ceil(body.length / PAYLOAD);
    if (count > 504) throw new Error("Synthetic fixture exceeds one index sector");
    const index = sector++;
    for (let i = 0; i < count; i++) {
      view.setUint32(BASE + index * SECTOR + i * 4, sector, true);
      raw.set(body.subarray(i * PAYLOAD, (i + 1) * PAYLOAD), BASE + sector * SECTOR);
      sector++;
    }
  }
  return raw;
}

export const sampleXml = [
  '<CollectionComm Titolo="Committenti"><CollectionCommittenti CountId="3"><ItemCommittenti IdND="1" Tp="2" IsRoot="true"/><ItemCommittenti IdND="2" Tp="2" IsRoot="false" Indir="Via Sintetica 1" Fax=""/></CollectionCommittenti></CollectionComm>',
  '<CollectionLavorazioni Titolo="LAVORAZIONI"><CollectionLavorazioni CountId="4"><ItemLavorazione IdND="1" Tp="31" IsRoot="true"/><ItemLavorazione IdND="2" Tp="31" IdPrnt="1" TpPrnt="31" IsRoot="false" IsCartella="true" Titolo="Cartella sintetica"/><ItemLavorazione IdND="3" Tp="31" IdPrnt="2" TpPrnt="31" IsRoot="false" Titolo="Fase sintetica"><CollectionLvTaskGantt><ItemLvTaskGantt DtInizio="01/01/2026" Durata="2"/></CollectionLvTaskGantt></ItemLavorazione></CollectionLavorazioni></CollectionLavorazioni>',
  '<CollectionLavoratori><CollectionLavoratori CountId="3"><ItemLavoratore IdND="2" Tp="32" IdPrnt="3" TpPrnt="31" IsRoot="false" Titolo="Addetto sintetico"/></CollectionLavoratori></CollectionLavoratori>',
  '<CollectionRischi><CollectionRischi CountId="3"><ItemRischio IdND="2" Tp="12" IdPrnt="2" TpPrnt="32" IsRoot="false" Titolo="Rischio sintetico" DannoPro="1" DannoEnt="2"/></CollectionRischi></CollectionRischi>',
  '<GanttLavorazioni Titolo="Cronoprogramma"/>',
];

export const sampleDsf2 = () => syntheticDsf2(sampleXml);