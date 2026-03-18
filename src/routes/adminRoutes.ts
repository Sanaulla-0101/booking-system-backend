import { Router } from 'express';
import * as eventController from '../controllers/eventController';
import * as bookingController from '../controllers/bookingController';
import {
  asyncHandler,
  authenticate,
  authorize,
  handleValidationErrors,
  validateCreateEvent,
  validateUpdateEvent,
  validateUUID,
  validatePagination,
} from '../middleware';

const router = Router();

// All admin routes require authentication and admin role
router.use(authenticate, authorize('admin'));

/**
 * @swagger
 * /api/admin/events:
 *   post:
 *     summary: Create a new event
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - venue
 *               - event_date
 *               - total_seats
 *               - price_per_seat
 *             properties:
 *               name:
 *                 type: string
 *               description:
 *                 type: string
 *               venue:
 *                 type: string
 *               event_date:
 *                 type: string
 *                 format: date-time
 *               total_seats:
 *                 type: integer
 *               price_per_seat:
 *                 type: number
 *     responses:
 *       201:
 *         description: Event created
 *       400:
 *         description: Validation error
 *       403:
 *         description: Forbidden
 */
router.post(
  '/events',
  validateCreateEvent,
  handleValidationErrors,
  asyncHandler(eventController.createEvent)
);

/**
 * @swagger
 * /api/admin/events/{id}:
 *   put:
 *     summary: Update an event
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               description:
 *                 type: string
 *               venue:
 *                 type: string
 *               event_date:
 *                 type: string
 *                 format: date-time
 *               status:
 *                 type: string
 *                 enum: [active, cancelled, completed]
 *     responses:
 *       200:
 *         description: Event updated
 *       404:
 *         description: Event not found
 */
router.put(
  '/events/:id',
  validateUUID('id'),
  validateUpdateEvent,
  handleValidationErrors,
  asyncHandler(eventController.updateEvent)
);

/**
 * @swagger
 * /api/admin/events/{id}:
 *   delete:
 *     summary: Cancel an event
 *     tags: [Admin]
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
 *         description: Event cancelled
 *       404:
 *         description: Event not found
 */
router.delete(
  '/events/:id',
  validateUUID('id'),
  handleValidationErrors,
  asyncHandler(eventController.cancelEvent)
);

/**
 * @swagger
 * /api/admin/bookings:
 *   get:
 *     summary: Get all bookings
 *     tags: [Admin]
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
 *         description: List of all bookings
 */
router.get(
  '/bookings',
  validatePagination,
  handleValidationErrors,
  asyncHandler(bookingController.getAllBookings)
);

/**
 * @swagger
 * /api/admin/bookings/{id}:
 *   delete:
 *     summary: Admin cancel a booking
 *     tags: [Admin]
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
 *       404:
 *         description: Booking not found
 */
router.delete(
  '/bookings/:id',
  validateUUID('id'),
  handleValidationErrors,
  asyncHandler(bookingController.adminCancelBooking)
);

export default router;
