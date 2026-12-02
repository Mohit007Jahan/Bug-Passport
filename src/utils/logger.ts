type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const MAX_LOG_LENGTH = 300;

function sanitizeMessage(msg: string): string {
  const truncated =
    msg.length > MAX_LOG_LENGTH
      ? `${msg.slice(0, MAX_LOG_LENGTH)}...[truncated]`
      : msg;
  return truncated
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/(password|token|secret|api_key)=([^\s&]+)/gi, '$1=[REDACTED]');
}

function emit(level: LogLevel, scope: string, message: string) {
  if (!__DEV__ && level === 'debug') {
    return;
  }
  const safe = sanitizeMessage(message);
  const line = `[BugPassport:${scope}] ${safe}`;
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else if (level === 'info') {
    console.info(line);
  } else {
    console.log(line);
  }
}

export const appLogger = {
  debug: (scope: string, message: string) => emit('debug', scope, message),
  info: (scope: string, message: string) => emit('info', scope, message),
  warn: (scope: string, message: string) => emit('warn', scope, message),
  error: (scope: string, message: string) => emit('error', scope, message),
};
