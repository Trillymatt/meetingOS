interface ErrorDetails {
  rawMessage: string;
  code?: string;
  status?: number;
  hint?: string;
  details?: string;
}

interface FormatErrorOptions {
  action?: string;
  fallback?: string;
}

function safeString(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (value == null) return '';
  return String(value).trim();
}

function extractErrorDetails(error: unknown): ErrorDetails {
  if (typeof error === 'string') {
    return { rawMessage: error };
  }

  if (error instanceof Error) {
    const candidate = error as Error & {
      code?: string;
      status?: number;
      hint?: string;
      details?: string;
    };
    return {
      rawMessage: safeString(candidate.message),
      code: safeString(candidate.code) || undefined,
      status: typeof candidate.status === 'number' ? candidate.status : undefined,
      hint: safeString(candidate.hint) || undefined,
      details: safeString(candidate.details) || undefined,
    };
  }

  if (error && typeof error === 'object') {
    const record = error as Record<string, unknown>;
    const message =
      safeString(record.message) ||
      safeString(record.error_description) ||
      safeString(record.error) ||
      'Unknown error';
    return {
      rawMessage: message,
      code: safeString(record.code) || undefined,
      status: typeof record.status === 'number' ? record.status : undefined,
      hint: safeString(record.hint) || undefined,
      details: safeString(record.details) || undefined,
    };
  }

  return { rawMessage: 'Unknown error' };
}

function inferFriendlyHint(message: string): string | null {
  const lower = message.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Email or password is incorrect.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Your email is not confirmed yet. Check your inbox and spam folder.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many requests in a short time. Wait a minute and try again.';
  }
  if (
    lower.includes('permission') ||
    lower.includes('notallowederror') ||
    lower.includes('denied')
  ) {
    return 'Permission was denied. Verify system permissions and retry.';
  }
  if (
    lower.includes('networkerror') ||
    lower.includes('failed to fetch') ||
    lower.includes('network request failed') ||
    lower.includes('econnrefused') ||
    lower.includes('timeout')
  ) {
    return 'Network request failed. Confirm internet access and service availability.';
  }
  if (lower.includes('jwt') || lower.includes('token') || lower.includes('unauthorized')) {
    return 'Session appears invalid or expired. Sign in again and retry.';
  }

  return null;
}

export function formatAppError(error: unknown, options: FormatErrorOptions = {}): string {
  const details = extractErrorDetails(error);
  const fallback = options.fallback || (options.action ? `Failed to ${options.action}.` : 'Something went wrong.');
  const friendlyHint = inferFriendlyHint(details.rawMessage);

  let message = fallback;
  if (friendlyHint) {
    message += ` ${friendlyHint}`;
  } else if (details.rawMessage && details.rawMessage.toLowerCase() !== 'unknown error') {
    message += ` ${details.rawMessage}`;
  }

  const technicalParts = [
    details.rawMessage,
    details.code ? `code=${details.code}` : '',
    typeof details.status === 'number' ? `status=${details.status}` : '',
    details.hint ? `hint=${details.hint}` : '',
    details.details ? `details=${details.details}` : '',
  ].filter(Boolean);

  if (technicalParts.length > 0) {
    const technicalLine = technicalParts.join(' | ');
    if (!message.includes(technicalLine)) {
      message += ` Technical details: ${technicalLine}.`;
    }
  }

  return message;
}
