"use client";

import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";

interface DocumentTemplate {
  id: string;
  code: string;
  title: string;
  role: string;
  category: string;
  description: string;
  version: string;
  status: "draft" | "published" | "archived";
}

interface DocumentCatalogProps {
  templates: DocumentTemplate[];
  onSelectTemplate: (template: DocumentTemplate) => void;
  loading: boolean;
}

export function DocumentCatalog({
  templates,
  onSelectTemplate,
  loading,
}: DocumentCatalogProps) {
  const [filter, setFilter] = React.useState<string>("");

  const filteredTemplates = templates.filter((t) =>
    t.title.toLowerCase().includes(filter.toLowerCase()) ||
    t.category.toLowerCase().includes(filter.toLowerCase()) ||
    t.role.toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Catalogo modelli documentali</h2>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {}}
          disabled={loading}
        >
          <Plus className="mr-2 h-4 w-4" />
          Nuovo modello
        </Button>
      </div>

      <div className="relative">
        <input
          type="text"
          placeholder="Cerca modelli..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="w-full h-9 rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filteredTemplates.length === 0 ? (
          <div className="col-span-3 text-center py-8 text-muted-foreground">
            Nessun modello trovato
          </div>
        ) : (
          filteredTemplates.map((template) => (
            <Card
              key={template.id}
              onClick={() => onSelectTemplate(template)}
              className="cursor-pointer hover:border-primary/50 transition-colors"
            >
              <CardHeader>
                <CardTitle className="text-sm font-medium">{template.title}</CardTitle>
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Badge variant="outline" size="xs">{template.role}</Badge>
                  <Badge variant="outline" size="xs">{template.category}</Badge>
                  <Badge
                    variant={template.status === "published" ? "secondary" : "outline"}
                    size="xs"
                  >
                    {template.status === "published" ? "Pubblicato" : "Bozza"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground mb-2">
                  {template.description}
                </p>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Versione {template.version}</span>
                  <span>Codice: {template.code}</span>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
