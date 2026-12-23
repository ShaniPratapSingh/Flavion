import type { Prisma, ToolChannel, ToolExecutionStatus } from '@prisma/client';
import { prisma } from '../db/client.js';

const SENSITIVE_KEY_PATTERN = /token|password|secret|authorization|cookie/i;

export function sanitizeToolInput(input: unknown): Prisma.InputJsonValue {
  if (input === null || input === undefined) {
    return {};
  }
  if (typeof input !== 'object') {
    return { value: String(input) };
  }
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeToolInput(item));
  }
  const out: Record<string, Prisma.InputJsonValue | null> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      out[key] = '[REDACTED]';
    } else if (key === 'confirmation_id' && typeof value === 'string') {
      out[key] = `${value.slice(0, 8)}…[REDACTED]`;
    } else if (value === undefined) {
      continue;
    } else if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      out[key] = value;
    } else {
      out[key] = sanitizeToolInput(value);
    }
  }
  return out as Prisma.InputJsonValue;
}

export async function recordToolExecution(params: {
  userId: string | null;
  channel: ToolChannel;
  toolName: string;
  input: unknown;
  status: ToolExecutionStatus;
  errorCode?: string | null;
  durationMs: number;
}): Promise<void> {
  try {
    await prisma.toolExecutionLog.create({
      data: {
        userId: params.userId,
        channel: params.channel,
        toolName: params.toolName,
        inputSanitized: sanitizeToolInput(params.input),
        status: params.status,
        errorCode: params.errorCode ?? null,
        durationMs: Math.max(0, Math.round(params.durationMs)),
      },
    });
  } catch {
    // Audit log failure must not crash primary tool response handling
  }
}
