import { Router } from 'express';
import * as bookingController from '../controllers/bookingController';
import {
  asyncHandler,
  authenticate,
  bookingLimiter,
  handleValidationErrors,
  validateCreateBooking,
  validateUUID,
  validatePagination,
} from '../middleware';

const router = Router();

// All booking routes require authentication
router.use(authenticate);

/**
 * @swagger
 * /api/bookings:
 *   post:
 *     summary: Create a new booking
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - event_id
 *               - seat_ids
 *             properties:
 *               event_id:
 *                 type: string
 *                 format: uuid
 *               seat_ids:
 *                 type: array
 *                 items:
 *                   type: string
 *                   format: uuid
 *     responses:
 *       201:
 *         description: Booking created
 *       400:
 *         description: Validation error
 *       409:
 *         description: Seats not available
 */
router.post(
  '/',
  bookingLimiter,
  validateCreateBooking,
  handleValidationErrors,
  asyncHandler(bookingController.createBooking)
);

/**
 * @swagger
 * /api/bookings:
 *   get:
 *     summary: Get user's bookings
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [pending, confirmed, cancelled, failed]
 *     responses:
 *       200:
 *         description: List of bookings
 */
router.get(
  '/',
  validatePagination,
  handleValidationErrors,
  asyncHandler(bookingController.getUserBookings)
);

/**
 * @swagger
 * /api/bookings/{id}:
 *   get:
 *     summary: Get booking by ID
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Booking details
 *       404:
 *         description: Booking not found
 */
router.get(
  '/:id',
  validateUUID('id'),
  handleValidationErrors,
  asyncHandler(bookingController.getBookingById)
);

/**
 * @swagger
 * /api/bookings/{id}/confirm:
 *   post:
 *     summary: Confirm a pending booking
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Booking confirmed
 *       400:
 *         description: Cannot confirm booking
 *       404:
 *         description: Booking not found
 */
router.post(
  '/:id/confirm',
  validateUUID('id'),
  handleValidationErrors,
  asyncHandler(bookingController.confirmBooking)
);

/**
 * @swagger
 * /api/bookings/{id}:
 *   delete:
 *     summary: Cancel a booking
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Booking cancelled
 *       400:
 *         description: Cannot cancel booking
 *       404:
 *         description: Booking not found
 */
router.delete(
  '/:id',
  validateUUID('id'),
  handleValidationErrors,
  asyncHandler(bookingController.cancelBooking)
);

export default router;
