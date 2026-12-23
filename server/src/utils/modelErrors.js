// Only these identifiers can reach logs. SDK messages and causes may include user data.
const safeNames = new Set([
  'Error', 'TypeError', 'SyntaxError', 'RangeError', 'ReferenceError', 'ApiError',
  'AbortError', 'TimeoutError', 'SocketError', 'ConnectTimeoutError', 'AppError',
]);
const networkCodes = new Set([
  'ECONNRESET', 'ECONNREFUSED', 'ENOTFOUND', 'EPIPE', 'ETIMEDOUT', 'EAI_AGAIN',
  'UND_ERR_SOCKET', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT',
]);

export function modelErrorInfo(error) {
  const cause = error?.cause;
  const status = Number(error?.status || error?.httpStatusCode || error?.statusCode ||
    cause?.status || cause?.httpStatusCode || cause?.statusCode);
  const providerStatus = Number.isInteger(status) && status >= 100 && status <= 599 ? status : null;
  const errorName = safeNames.has(error?.name) ? error.name : 'Error';
  const cancelled = [error, cause].some(e => e?.name === 'AbortError' ||
    ['ABORT_ERR', 'ERR_CANCELED', 'UND_ERR_ABORTED'].includes(e?.code));
  let errorCode = null;
  if (!cancelled && !providerStatus) {
    errorCode = [error?.code, cause?.code].find(code => networkCodes.has(code)) ?? null;
    if (!errorCode && !error?.code && !cause?.code && ['Error', 'TypeError', undefined].includes(error?.name)) {
      const message = error?.message;
      if (message === 'terminated') errorCode = 'TERMINATED';
      if (message === 'fetch failed') errorCode = 'FETCH_FAILED';
      if (message === 'Incomplete JSON segment' || message === 'Incomplete JSON segment at the end') {
        errorCode = 'INCOMPLETE_JSON_SEGMENT';
      }
    }
  }
  return { providerStatus, errorName, errorCode: cancelled ? 'ABORT_ERR' : errorCode, cancelled, dropped: errorCode !== null };
}
