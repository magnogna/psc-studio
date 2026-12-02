/**
 * Tipi per i generatori di contenuti AI.
 */

export interface GeneratorInput {
  stepId: string;
  context: Record<string, unknown>;
  modelId: string;
  signal?: AbortSignal;
  checkpointApproved?: boolean;
}

export interface GeneratorOutput<T = unknown> {
  content: T;
  justification: string;
  sources: Array<{
    authority: string;
    title: string;
    url?: string;
    verified: boolean;
  }>;
}

export interface BaseGenerator<T = unknown> {
  generate(input: GeneratorInput): Promise<GeneratorOutput<T>>;
  validateInput(input: GeneratorInput): boolean;
}
