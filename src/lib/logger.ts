// Central loggning. Byt ut reportError mot t.ex. Sentry när appen går live.

type Level = 'debug' | 'info' | 'warn' | 'error';

function write(level: Level, scope: string, message: unknown, extra?: unknown) {
  if (!__DEV__ && level === 'debug') return;
  const prefix = `[ROS:${scope}]`;
  const args = extra === undefined ? [prefix, message] : [prefix, message, extra];
  if (level === 'error') console.error(...args);
  else if (level === 'warn') console.warn(...args);
  else console.log(...args);
}

export const logger = {
  debug: (scope: string, message: unknown, extra?: unknown) => write('debug', scope, message, extra),
  info: (scope: string, message: unknown, extra?: unknown) => write('info', scope, message, extra),
  warn: (scope: string, message: unknown, extra?: unknown) => write('warn', scope, message, extra),
  error: (scope: string, message: unknown, extra?: unknown) => write('error', scope, message, extra),
};

export function reportError(scope: string, error: unknown) {
  logger.error(scope, error);
}
