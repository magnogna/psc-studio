import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { toast } from "sonner";
import { GanttChart } from "@/components/dsf2/GanttChart";
import { Input } from "@/components/ui/input";
import { addDays, fmtIt, ganttRows, setGanttStart, setGanttDuration } from "@/lib/dsf2/gantt";
import { mutate, useDoc } from "@/lib/dsf2/store";

export const Route = createFileRoute("/documento/gantt")({
  head: () => ({ meta: [{ title: "Cronoprogramma — Cantiere PSC" }, { name: "description", content: "Diagramma di Gantt delle lavorazioni." }, { property: "og:title", content: "Cronoprogramma — Cantiere PSC" }, { property: "og:description", content: "Diagramma di Gantt delle lavorazioni." }] }),
  component: GanttPage,
});

function GanttPage() {
  const { version } = useDoc();
  const data = useMemo(() => ganttRows(), [version]);
  if (!data) return <p className="text-muted-foreground">Questo documento non contiene lavorazioni.</p>;
  const { rows, id } = data;
  const invalid = rows.filter((r) => r.task && !r.folder && ((!r.start && r.task.getAttribute("DtInizio")) || !Number.isFinite(r.days)));
  const update = (task: Element | null, value: string, kind: "start" | "days") => {
    if (!task) return;
    try { mutate(id, () => kind === "start" ? setGanttStart(task, value) : setGanttDuration(task, value)); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Valore non valido"); }
  };
  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">Allegato A</p>
        <h1 className="text-2xl font-semibold tracking-tight">Cronoprogramma dei lavori</h1>
        <p className="mt-1 text-sm text-muted-foreground">Trascina le barre per spostare una fase, il bordo destro per cambiarne la durata.</p>
      </div>
      <GanttChart rows={rows} id={id} />
      {invalid.length > 0 && <p role="alert" className="text-sm text-destructive">Date o durate non valide, mantenute senza correzioni automatiche: {invalid.map((r) => `${r.title} (${r.task?.getAttribute("DtInizio") ?? ""}; giorni ${r.task?.getAttribute("Durata") ?? ""})`).join("; ")}</p>}
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs text-muted-foreground"><tr><th className="p-2">Lavorazione</th><th className="p-2 w-36">Inizio</th><th className="p-2 w-24">Giorni</th><th className="p-2 w-28">Fine</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-border">
                <td className="p-2" style={{ paddingLeft: 8 + r.depth * 14 }}><span className={r.folder ? "font-semibold" : ""}>{r.title}</span></td>
                <td className="p-1">{r.task && !r.folder && (
                  <Input type="date" className="h-8" value={r.start ? r.start.toISOString().slice(0, 10) : ""}
                    aria-label={`Inizio: ${r.title}`} onChange={(e) => update(r.task, e.target.value, "start")} />)}</td>
                <td className="p-1">{r.task && !r.folder && (
                  <Input type="number" min={1} step={1} className="h-8" value={r.task.getAttribute("Durata") ?? "1"}
                    aria-label={`Giorni: ${r.title}`} onChange={(e) => update(r.task, e.target.value, "days")} />)}</td>
                <td className="p-2 font-mono text-xs text-muted-foreground">{r.start && !r.folder && Number.isFinite(r.days) ? fmtIt(addDays(r.start, r.days - 1)) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
