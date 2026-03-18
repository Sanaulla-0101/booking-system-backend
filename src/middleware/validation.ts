import { Request, Response, NextFunction } from 'express';
import { body, param, query, ValidationChain, validationResult } from 'express-validator';
import { ValidationError } from '../utils/errors';

interface ValidationErrorItem {
  field: string;
  message: string;
  value?: unknown;
}

/**
 * Middleware to handle validation results
 */
export const handleValidationErrors = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const errors = validationResult(req);
  
  if (!errors.isEmpty()) {
    const formattedErrors: ValidationErrorItem[] = errors.array().map((error) => ({
      field: 'path' in error ? error.path : 'unknown',
      message: error.msg,
      value: 'value' in error ? error.value : undefined,
    }));

    throw new ValidationError('Validation failed', formattedErrors);
  }

  next();
};

/**
 * User registration validation
 */
export const validateRegister: ValidationChain[] = [
  body('email')
    .isEmail()
    .withMessage('Please provide a valid email')
    .normalizeEmail(),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must contain at least one uppercase letter, one lowercase letter, and one number'),
  body('name')
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters'),
];

/**
 * User login validation
 */
export const validateLogin: ValidationChain[] = [
  body('email')
    .isEmail()
    .withMessage('Please provide a valid email')
    .normalizeEmail(),
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
];

/**
 * Event creation validation
 */
export const validateCreateEvent: ValidationChain[] = [
  body('name')
    .trim()
    .isLength({ min: 3, max: 200 })
    .withMessage('Event name must be between 3 and 200 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 2000 })
    .withMessage('Description cannot exceed 2000 characters'),
  body('venue')
    .trim()
    .isLength({ min: 3, max: 200 })
    .withMessage('Venue must be between 3 and 200 characters'),
  body('event_date')
    .isISO8601()
    .withMessage('Please provide a valid date')
    .custom((value: string) => {
      const eventDate = new Date(value);
      if (eventDate <= new Date()) {
        throw new Error('Event date must be in the future');
      }
      return true;
    }),
  body('total_seats')
    .isInt({ min: 1, max: 10000 })
    .withMessage('Total seats must be between 1 and 10000'),
  body('price_per_seat')
    .isFloat({ min: 0 })
    .withMessage('Price per seat must be a positive number'),
];

/**
 * Event update validation
 */
export const validateUpdateEvent: ValidationChain[] = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 3, max: 200 })
    .withMessage('Event name must be between 3 and 200 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 2000 })
    .withMessage('Description cannot exceed 2000 characters'),
  body('venue')
    .optional()
    .trim()
    .isLength({ min: 3, max: 200 })
    .withMessage('Venue must be between 3 and 200 characters'),
  body('event_date')
    .optional()
    .isISO8601()
    .withMessage('Please provide a valid date'),
  body('status')
    .optional()
    .isIn(['active', 'cancelled', 'completed'])
    .withMessage('Invalid status'),
];

/**
 * Booking creation validation
 */
export const validateCreateBooking: ValidationChain[] = [
  body('event_id')
    .isUUID()
    .withMessage('Please provide a valid event ID'),
  body('seat_ids')
    .isArray({ min: 1, max: 10 })
    .withMessage('Please select between 1 and 10 seats'),
  body('seat_ids.*')
    .isUUID()
    .withMessage('Invalid seat ID'),
];

/**
 * UUID parameter validation
 */
export const validateUUID = (paramName: string): ValidationChain[] => [
  param(paramName)
    .isUUID()
    .withMessage(`Invalid ${paramName}`),
];

/**
 * Pagination query validation
 */
export const validatePagination: ValidationChain[] = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer')
    .toInt(),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100')
    .toInt(),
];

/**
 * Refresh token validation
 */
export const validateRefreshToken: ValidationChain[] = [
  body('refreshToken')
    .notEmpty()
    .withMessage('Refresh token is required'),
];
