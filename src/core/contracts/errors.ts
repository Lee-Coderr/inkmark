export type AppErrorCode =
  | 'BAD_REQUEST'
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNSUPPORTED_VERSION'
  | 'INTERNAL';

export class AppError extends Error {
  constructor(
    public readonly code: AppErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const HTTP_STATUS: Record<AppErrorCode, number> = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_VERSION: 500,
  INTERNAL: 500,
};

export function validateVaultPath(file: string): void {
  if (
    typeof file !== 'string' ||
    !file.endsWith('.md') ||
    file.includes('..') ||
    file.startsWith('/') ||
    file.includes('\\')
  ) {
    throw new AppError('BAD_REQUEST', 'file must be a relative markdown path inside the vault');
  }
}
