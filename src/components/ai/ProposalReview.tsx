"use client";

import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Proposal } from "@/lib/ai/proposals/proposal-types";

interface ProposalReviewProps {
  proposals: Proposal[];
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onModify: (id: string, modifiedData: unknown) => void;
  onApproveModified: (id: string) => void;
  onRequestRevision: (id: string) => void;
  analyzing: boolean;
}

interface ProposalCardProps {
  proposal: Proposal;
  onApprove: () => void;
  onReject: () => void;
  onModify: () => void;
  onApproveModified: () => void;
  onRequestRevision: () => void;
  analyzing: boolean;
}

function ProposalCard({
  proposal,
  onApprove,
  onReject,
  onModify,
  onApproveModified,
  onRequestRevision,
  analyzing,
}: ProposalCardProps) {
  const sourceBadge = (source: string) => {
    switch (source) {
      case "catalog":
        return <Badge variant="outline" size="xs">Catalogo</Badge>;
      case "user":
        return <Badge variant="secondary" size="xs">Utente</Badge>;
      case "ai":
        return <Badge variant="destructive" size="xs">AI</Badge>;
      default:
        return null;
    }
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return <Badge variant="secondary" size="xs">In attesa</Badge>;
      case "approved":
        return <Badge variant="secondary" size="xs">Approvato</Badge>;
      case "rejected":
        return <Badge variant="destructive" size="xs">Rifiutato</Badge>;
      case "modified":
        return <Badge variant="warning" size="xs">Modificato</Badge>;
      case "superseded":
        return <Badge variant="outline" size="xs">Superato</Badge>;
      default:
        return null;
    }
  };

  return (
    <Card className="border-[1px] p-4">
      <CardHeader className="flex items-center justify-between p-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">{proposal.type}</span>
          {sourceBadge(proposal.source)}
          {statusBadge(proposal.status)}
        </div>
      </CardHeader>
      <CardContent className="p-3 space-y-3">
        <div className="text-sm">
          {typeof proposal.data === "string" ? (
            <p className="whitespace-pre-wrap">{proposal.data}</p>
          ) : (
            <pre className="text-xs overflow-x-auto whitespace-pre-wrap bg-muted/50 p-2 rounded">
              {JSON.stringify(proposal.data, null, 2)}
            </pre>
          )}
        </div>
        {proposal.justification && (
          <div className="text-sm text-muted-foreground">
            <span className="font-semibold">Giustificazione:</span> {proposal.justification}
          </div>
        )}
        {proposal.sources?.length && (
          <div className="text-xs text-muted-foreground">
            <span className="font-semibold">Fonti:</span>
            <ul className="list-disc list-inside space-y-1 mt-1">
              {proposal.sources.map((s, i) => (
                <li key={i}>
                  {s.authority} - {s.title}{s.verified ? " (verificata)" : ""}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex justify-end gap-2">
          {proposal.status === "pending" ? (
            <>
              <Button variant="outline" size="sm" onClick={onReject} disabled={analyzing}>
                Rifiuta
              </Button>
              <Button size="sm" onClick={onApprove} disabled={analyzing}>
                Approva
              </Button>
              <Button variant="outline" size="sm" onClick={onModify}>
                Modifica
              </Button>
            </>
          ) : proposal.status === "modified" ? (
            <>
              <Button variant="outline" size="sm" onClick={onReject} disabled={analyzing}>
                Rifiuta
              </Button>
              <Button size="sm" onClick={onApproveModified} disabled={analyzing}>
                Approva modifica
              </Button>
              <Button variant="outline" size="sm" onClick={onRequestRevision}>
                Richiedi revisione
              </Button>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={onRequestRevision}>
              Richiedi revisione
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function ProposalReview({
  proposals,
  onApprove,
  onReject,
  onModify,
  onApproveModified,
  onRequestRevision,
  analyzing,
}: ProposalReviewProps) {
  const pending = proposals.filter((p) => p.status === "pending");
  const modified = proposals.filter((p) => p.status === "modified");
  const approved = proposals.filter((p) => p.status === "approved");
  const rejected = proposals.filter((p) => p.status === "rejected");

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Proposte AI</h2>

      {pending.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>In attesa di approvazione ({pending.length})</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {pending.map((p) => (
              <ProposalCard
                key={p.id}
                proposal={p}
                onApprove={() => onApprove(p.id)}
                onReject={() => onReject(p.id)}
                onModify={() => onModify(p.id, p.data)}
                onApproveModified={() => onApproveModified(p.id)}
                onRequestRevision={() => onRequestRevision(p.id)}
                analyzing={analyzing}
              />
            ))}
          </CardContent>
        </Card>
      )}

      {modified.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Modifiche da approvare ({modified.length})</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {modified.map((p) => (
              <ProposalCard
                key={p.id}
                proposal={p}
                onApprove={() => onApproveModified(p.id)}
                onReject={() => onReject(p.id)}
                onModify={() => onModify(p.id, p.data)}
                onApproveModified={() => onApproveModified(p.id)}
                onRequestRevision={() => onRequestRevision(p.id)}
                analyzing={analyzing}
              />
            ))}
          </CardContent>
        </Card>
      )}

      {approved.length > 0 && (
        <Card className="border-l-2 border-green-500">
          <CardHeader>
            <CardTitle>Approvate ({approved.length})</CardTitle>
          </CardHeader>
          <CardContent className="p-3">
            <p className="text-sm text-muted-foreground">
              {approved.map((p) => p.type).join(", ")}
            </p>
          </CardContent>
        </Card>
      )}

      {rejected.length > 0 && (
        <Card className="border-l-2 border-red-500">
          <CardHeader>
            <CardTitle>Rifiutate ({rejected.length})</CardTitle>
          </CardHeader>
          <CardContent className="p-3">
            <p className="text-sm text-muted-foreground">
              {rejected.map((p) => p.type).join(", ")}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
