// ============================================================
// MeetingOS — Anthropic Client Module
// ============================================================
// REST API client for Claude using fetch() — works in both
// Node.js and browser (Electron renderer) environments.
// ============================================================

const DEFAULT_MODEL = 'claude-sonnet-4-5';
const MAX_JSON_RETRIES = 3;
const API_URL = 'https://api.anthropic.com/v1/messages';

const PRICING: Record<string, { input: number; output: number }> = {
  'claude-sonnet-4-5': { input: 3 / 1_000_000, output: 15 / 1_000_000 },
};

// ---------------------------------------------------------------------------
// API Key
// ---------------------------------------------------------------------------

const apiKey =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_ANTHROPIC_API_KEY) ||
  (typeof process !== 'undefined' && process.env?.ANTHROPIC_API_KEY) ||
  '';

export const ANTHROPIC_AVAILABLE = !!apiKey;

// ---------------------------------------------------------------------------
// Custom Error
// ---------------------------------------------------------------------------

export class AnthropicError extends Error {
  readonly kind: 'auth' | 'rate_limit' | 'overloaded' | 'invalid_request' | 'network' | 'unknown';
  readonly status: number | undefined;
  readonly cause: unknown;

  constructor(message: string, kind: AnthropicError['kind'], status?: number, cause?: unknown) {
    super(message);
    this.name = 'AnthropicError';
    this.kind = kind;
    this.status = status;
    this.cause = cause;
  }
}

// ---------------------------------------------------------------------------
// Core fetch wrapper
// ---------------------------------------------------------------------------

interface ClaudeMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface ClaudeRequestParams {
  system?: string;
  messages: ClaudeMessage[];
  model?: string;
  maxTokens?: number;
  temperature?: number;
}

interface ClaudeResponse {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

async function callClaudeAPI(params: ClaudeRequestParams): Promise<ClaudeResponse> {
  if (!apiKey) {
    throw new AnthropicError(
      'ANTHROPIC_API_KEY is not set — cannot use the Anthropic client.',
      'auth',
    );
  }

  const model = params.model ?? DEFAULT_MODEL;

  const body: Record<string, unknown> = {
    model,
    max_tokens: params.maxTokens ?? 4096,
    messages: params.messages,
  };

  if (params.system) body.system = params.system;
  if (params.temperature !== undefined) body.temperature = params.temperature;

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorText = await response.text();
      const status = response.status;

      if (status === 401 || status === 403) {
        throw new AnthropicError('Authentication failed — check your API key.', 'auth', status);
      }
      if (status === 429) {
        throw new AnthropicError('Rate limit exceeded — back off and retry.', 'rate_limit', status);
      }
      if (status === 529) {
        throw new AnthropicError('Anthropic API is temporarily overloaded.', 'overloaded', status);
      }
      throw new AnthropicError(`API error (${status}): ${errorText}`, 'unknown', status);
    }

    const data = await response.json();
    const text = data.content
      ?.filter((block: any) => block.type === 'text')
      .map((block: any) => block.text)
      .join('') ?? '';

    return {
      text,
      inputTokens: data.usage?.input_tokens ?? 0,
      outputTokens: data.usage?.output_tokens ?? 0,
    };
  } catch (err) {
    if (err instanceof AnthropicError) throw err;
    if (err instanceof TypeError || (err instanceof Error && err.message.includes('fetch'))) {
      throw new AnthropicError(`Network error: ${(err as Error).message}`, 'network', undefined, err);
    }
    throw new AnthropicError(`Unexpected error: ${err}`, 'unknown', undefined, err);
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface MessageParams {
  system?: string;
  messages: ClaudeMessage[];
  model?: string;
  maxTokens?: number;
  temperature?: number;
  usageLabel?: string;
}

export interface SendMessageResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

export async function sendMessage(params: MessageParams): Promise<SendMessageResult> {
  return callClaudeAPI(params);
}

// ---------------------------------------------------------------------------
// extractJSON
// ---------------------------------------------------------------------------

export interface ExtractJSONParams<T> extends MessageParams {
  validate?: (raw: unknown) => T | null;
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*\n?([\s\S]*?)\n?\s*```$/);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

export async function extractJSON<T = unknown>(params: ExtractJSONParams<T>): Promise<T> {
  const messages = [...params.messages];
  let lastError: string | undefined;
  let lastOutput: string | undefined;

  for (let attempt = 1; attempt <= MAX_JSON_RETRIES; attempt++) {
    if (attempt > 1 && lastOutput !== undefined && lastError !== undefined) {
      messages.push(
        { role: 'assistant', content: lastOutput },
        {
          role: 'user',
          content: `The JSON you returned could not be parsed. Error: ${lastError}\n\nPlease return ONLY valid JSON with no markdown fences, no trailing commas, and no commentary.`,
        },
      );
    }

    const result = await sendMessage({ ...params, messages });
    lastOutput = result.text;

    try {
      const cleaned = stripCodeFences(result.text);
      const parsed: unknown = JSON.parse(cleaned);

      if (params.validate) {
        const validated = params.validate(parsed);
        if (validated === null) {
          lastError = 'Validation returned null — the shape did not match expectations.';
          continue;
        }
        return validated;
      }

      return parsed as T;
    } catch (parseErr) {
      lastError = parseErr instanceof Error ? parseErr.message : String(parseErr);
      if (attempt === MAX_JSON_RETRIES) {
        throw new AnthropicError(
          `Failed to extract valid JSON after ${MAX_JSON_RETRIES} attempts. Last error: ${lastError}`,
          'invalid_request',
          undefined,
          parseErr,
        );
      }
    }
  }

  throw new AnthropicError('Exhausted retries', 'unknown');
}
