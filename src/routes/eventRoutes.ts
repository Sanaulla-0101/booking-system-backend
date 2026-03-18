import { Router } from 'express';
import * as eventController from '../controllers/eventController';
import {
  asyncHandler,
  handleValidationErrors,
  validateUUID,
  validatePagination,
} from '../middleware';

const router = Router();

/**
 * @swagger
 * /api/events:
 *   get:
 *     summary: Get all events
 *     tags: [Events]
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *         description: Items per page
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [active, cancelled, completed]
 *         description: Filter by status
 *       - in: query
 *         name: upcoming
 *         schema:
 *           type: boolean
 *         description: Only show upcoming events
 *     responses:
 *       200:
 *         description: List of events
 */
router.get(
  '/',
  validatePagination,
  handleValidationErrors,
  asyncHandler(eventController.getAllEvents)
);

/**
 * @swagger
 * /api/events/{id}:
 *   get:
 *     summary: Get event by ID
 *     tags: [Events]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Event details
 *       404:
 *         description: Event not found
 */
router.get(
  '/:id',
  validateUUID('id'),
  handleValidationErrors,
  asyncHandler(eventController.getEventById)
);

/**
 * @swagger
 * /api/events/{id}/seats:
 *   get:
 *     summary: Get seats for an event
 *     tags: [Events]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [available, reserved, booked]
 *     responses:
 *       200:
 *         description: List of seats
 *       404:
 *         description: Event not found
 */
router.get(
  '/:id/seats',
  validateUUID('id'),
  handleValidationErrors,
  asyncHandler(eventController.getEventSeats)
);

/**
 * @swagger
 * /api/events/{id}/available-seats:
 *   get:
 *     summary: Get available seats for an event
 *     tags: [Events]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: List of available seats
 *       404:
 *         description: Event not found
 */
router.get(
  '/:id/available-seats',
  validateUUID('id'),
  handleValidationErrors,
  asyncHandler(eventController.getAvailableSeats)
);

/**
 * @swagger
 * /api/events/{id}/availability:
 *   get:
 *     summary: Get seat availability summary
 *     tags: [Events]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Seat availability summary
 *       404:
 *         description: Event not found
 */
router.get(
  '/:id/availability',
  validateUUID('id'),
  handleValidationErrors,
  asyncHandler(eventController.getSeatAvailability)
);

export default router;
