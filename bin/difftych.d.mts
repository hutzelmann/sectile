export function findDifftych(option?: string | null, env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform): Promise<{ program: string | null; reason: string | null; line: string }>;

export interface Answer { status: number; bytes?: Buffer; reason?: string }

export function difftychRunner(options: {
  program: string; limit?: number; grace?: number; maxOutput?: number; log?: (line: string) => void;
}): {
  compare(job: { name: string; key: string; before: string; after: string }, answer: (answer: Answer) => void): () => void;
  superseded(name: string): void;
  stop(): void;
};
