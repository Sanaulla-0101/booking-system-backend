/**
 * Custom Error Classes
 * Provides structured error handling throughout the application
 */

interface ErrorDetails {
  field?: string;
  message: string;
  value?: unknown;
}

/**
 * Base Application Error
 * All custom errors extend this class
 */
export class AppError extends Error {
  public statusCode: number;
  public code: string;
  public isOperational: boolean;
  public details?: unknown;

  constructor(message: string, statusCode: number = 500, code: string | null = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code || this.constructor.name;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }

  toJSON(): object {
    return {
      error: {
        code: this.code,
        message: this.message,
        statusCode: this.statusCode
      }
    };
  }
}

/**
 * Validation Error
 * Used for input validation failures
 */
export class ValidationError extends AppError {
  public errors: ErrorDetails[];

  constructor(message: string, errors: ErrorDetails[] = []) {
    super(message, 400, 'VALIDATION_ERROR');
    this.errors = errors;
  }

  toJSON(): object {
    return {
      error: {
        code: this.code,
        message: this.message,
        statusCode: this.statusCode,
        details: this.errors
      }
    };
  }
}

/**
 * Authentication Error
 * Used when authentication fails
 */
export class AuthenticationError extends AppError {
  constructor(message: string = 'Authentication failed') {
    super(message, 401, 'AUTHENTICATION_ERROR');
  }
}

/**
 * Authorization Error
 * Used when user lacks permission
 */
export class AuthorizationError extends AppError {
  constructor(message: string = 'Not authorized to perform this action') {
    super(message, 403, 'AUTHORIZATION_ERROR');
  }
}

/**
 * Not Found Error
 * Used when a resource is not found
 */
export class NotFoundError extends AppError {
  public resource: string;

  constructor(resource: string = 'Resource') {
    super(`${resource} not found`, 404, 'NOT_FOUND');
    this.resource = resource;
  }
}

/**
 * Conflict Error
 * Used for resource conflicts (e.g., duplicate entries)
 */
export class ConflictError extends AppError {
  constructor(message: string = 'Resource conflict') {
    super(message, 409, 'CONFLICT_ERROR');
  }
}

/**
 * Concurrency Error
 * Used when concurrent modification conflicts occur
 * Critical for booking system race conditions
 */
export class ConcurrencyError extends AppError {
  public retryable: boolean;

  constructor(message: string = 'Concurrent modification detected. Please retry.') {
    super(message, 409, 'CONCURRENCY_ERROR');
    this.retryable = true;
  }
}

/**
 * Rate Limit Error
 * Used when rate limit is exceeded
 */
export class RateLimitError extends AppError {
  constructor(message: string = 'Too many requests. Please try again later.') {
    super(message, 429, 'RATE_LIMIT_ERROR');
  }
}

/**
 * Database Error
 * Used for database operation failures
 */
export class DatabaseError extends AppError {
  public originalError: Error | null;

  constructor(message: string = 'Database operation failed', originalError: Error | null = null) {
    super(message, 500, 'DATABASE_ERROR');
    this.originalError = originalError;
  }
}

/**
 * Unauthorized Error (alias for AuthenticationError)
 * Used when user is not authenticated
 */
export class UnauthorizedError extends AppError {
  constructor(message: string = 'Unauthorized') {
    super(message, 401, 'UNAUTHORIZED');
  }
}

/**
 * Forbidden Error (alias for AuthorizationError)
 * Used when user lacks permission
 */
export class ForbiddenError extends AppError {
  constructor(message: string = 'Forbidden') {
    super(message, 403, 'FORBIDDEN');
  }
}

/**
 * Bad Request Error
 * Used for invalid request data
 */
export class BadRequestError extends AppError {
  constructor(message: string = 'Bad request') {
    super(message, 400, 'BAD_REQUEST');
  }
}
