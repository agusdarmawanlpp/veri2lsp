export type AuthLogLevel = 'info' | 'warn' | 'error';

export interface AuthDiagnosticEntry {
  timestamp: string;
  stage: string;
  level: AuthLogLevel;
  message: string;
  details: Record<string, unknown>;
}

const MAX_LOG_ENTRIES = 60;
const recentLogs: AuthDiagnosticEntry[] = [];

const SENSITIVE_KEY_PATTERN = /(password|token|secret|private.?key|credential|hash)/i;

const sanitizeDetails = (raw?: Record<string, unknown>): Record<string, unknown> => {
  if (!raw) return {};
  const clean: Record<string, unknown> = {};
  Object.entries(raw).forEach(([key, value]) => {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      clean[key] = '[REDACTED]';
      return;
    }
    if (value === undefined) return;
    if (value instanceof Error) {
      clean[key] = value.message;
      return;
    }
    if (typeof value === 'string' && value.length > 300) {
      clean[key] = `${value.slice(0, 300)}...`;
      return;
    }
    clean[key] = value;
  });
  return clean;
};

export const logAuthEvent = (
  level: AuthLogLevel,
  stage: string,
  message: string,
  details?: Record<string, unknown>
): void => {
  const safeDetails = sanitizeDetails(details);
  const entry: AuthDiagnosticEntry = {
    timestamp: new Date().toISOString(),
    stage,
    level,
    message,
    details: safeDetails
  };

  recentLogs.unshift(entry);
  if (recentLogs.length > MAX_LOG_ENTRIES) {
    recentLogs.length = MAX_LOG_ENTRIES;
  }

  const prefix = `[LSP-AUTH][${stage}] ${message}`;
  if (level === 'error') {
    console.error(prefix, safeDetails);
  } else if (level === 'warn') {
    console.warn(prefix, safeDetails);
  } else {
    console.info(prefix, safeDetails);
  }
};

export const getRecentAuthDiagnostics = (): AuthDiagnosticEntry[] => [...recentLogs];
