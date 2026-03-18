import { Request, Response } from 'express';
import eventService from '../services/EventService';
import { AuthenticatedRequest, EventStatus, SeatStatus } from '../types';

/**
 * Event Controller
 * Handles event and seat related HTTP requests
 */

/**
 * Get all events
 * GET /api/events
 */
export const getAllEvents = async (req: Request, res: Response): Promise<void> => {
  const { page, limit, status, upcoming } = req.query;

  const events = await eventService.getAllEvents({
    page: page ? parseInt(page as string, 10) : undefined,
    limit: limit ? parseInt(limit as string, 10) : undefined,
    status: (status as EventStatus) || null,
    upcoming: upcoming === 'true',
  });

  res.status(200).json({
    success: true,
    data: events,
  });
};

/**
 * Get event by ID
 * GET /api/events/:id
 */
export const getEventById = async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;

  const event = await eventService.getEventById(id);

  res.status(200).json({
    success: true,
    data: { event },
  });
};

/**
 * Create a new event (Admin only)
 * POST /api/admin/events
 */
export const createEvent = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { name, description, eventType, venue, startTime, endTime, totalSeats, pricePerSeat } = req.body;

  const event = await eventService.createEvent({
    name,
    description,
    eventType: eventType || 'show',
    venue,
    startTime: new Date(startTime),
    endTime: endTime ? new Date(endTime) : undefined,
    totalSeats,
    pricePerSeat,
    createdBy: req.user?.userId,
  });

  res.status(201).json({
    success: true,
    message: 'Event created successfully',
    data: { event },
  });
};

/**
 * Update an event (Admin only)
 * PUT /api/admin/events/:id
 */
export const updateEvent = async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  const updateData = req.body;

  if (updateData.startTime) {
    updateData.startTime = new Date(updateData.startTime);
  }
  if (updateData.endTime) {
    updateData.endTime = new Date(updateData.endTime);
  }

  const event = await eventService.updateEvent(id, updateData);

  res.status(200).json({
    success: true,
    message: 'Event updated successfully',
    data: { event },
  });
};

/**
 * Cancel an event (Admin only)
 * DELETE /api/admin/events/:id
 */
export const cancelEvent = async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;

  const event = await eventService.cancelEvent(id);

  res.status(200).json({
    success: true,
    message: 'Event cancelled successfully',
    data: { event },
  });
};

/**
 * Get seats for an event
 * GET /api/events/:id/seats
 */
export const getEventSeats = async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  const { status } = req.query;

  const seats = await eventService.getEventSeats(id, { status: (status as SeatStatus) || null });

  res.status(200).json({
    success: true,
    data: { seats },
  });
};

/**
 * Get available seats for an event
 * GET /api/events/:id/available-seats
 */
export const getAvailableSeats = async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;

  const seats = await eventService.getAvailableSeats(id);

  res.status(200).json({
    success: true,
    data: {
      event_id: id,
      available_seats: seats,
      count: seats.length,
    },
  });
};

/**
 * Get seat availability summary
 * GET /api/events/:id/availability
 */
export const getSeatAvailability = async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;

  const summary = await eventService.getSeatAvailabilitySummary(id);

  res.status(200).json({
    success: true,
    data: summary,
  });
};
