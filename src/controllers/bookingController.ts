import { Request, Response } from "express";
import bookingService from "../services/BookingService";
import { AuthenticatedRequest, BookingStatus } from "../types";

/**
 * Booking Controller
 * Handles booking related HTTP requests
 */

/**
 * Create a new booking
 * POST /api/bookings
 */
export const createBooking = async (
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> => {
  const userId = req.user!.userId;
  const { event_id, seat_ids } = req.body;

  const booking = await bookingService.createBooking({
    userId,
    eventId: event_id,
    seatIds: seat_ids,
  });

  res.status(201).json({
    success: true,
    message:
      "Booking created successfully. Please confirm within the expiry time.",
    data: { booking },
  });
};

/**
 * Confirm a booking
 * POST /api/bookings/:id/confirm
 */
export const confirmBooking = async (
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> => {
  const userId = req.user!.userId;
  const { id } = req.params;

  const booking = await bookingService.confirmBooking(id, userId);

  res.status(200).json({
    success: true,
    message: "Booking confirmed successfully",
    data: { booking },
  });
};

/**
 * Cancel a booking
 * DELETE /api/bookings/:id
 */
export const cancelBooking = async (
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> => {
  const userId = req.user!.userId;
  const isAdmin = req.user!.role === "admin";
  const { id } = req.params;

  const booking = await bookingService.cancelBooking(id, userId, isAdmin);

  res.status(200).json({
    success: true,
    message: "Booking cancelled successfully",
    data: { booking },
  });
};

/**
 * Get booking by ID
 * GET /api/bookings/:id
 */
export const getBookingById = async (
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> => {
  const userId = req.user!.userId;
  const isAdmin = req.user!.role === "admin";
  const { id } = req.params;

  const booking = await bookingService.getBookingById(id, userId, isAdmin);

  res.status(200).json({
    success: true,
    data: { booking },
  });
};

/**
 * Get user's bookings
 * GET /api/bookings
 */
export const getUserBookings = async (
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> => {
  const userId = req.user!.userId;
  const { page, limit, status } = req.query;

  const bookings = await bookingService.getUserBookings(userId, {
    page: page ? parseInt(page as string, 10) : undefined,
    limit: limit ? parseInt(limit as string, 10) : undefined,
    status: (status as BookingStatus) || null,
  });

  res.status(200).json({
    success: true,
    data: bookings,
  });
};

/**
 * Get all bookings (Admin only)
 * GET /api/admin/bookings
 */
export const getAllBookings = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const { page, limit, status } = req.query;

  const bookings = await bookingService.getAllBookings({
    page: page ? parseInt(page as string, 10) : undefined,
    limit: limit ? parseInt(limit as string, 10) : undefined,
    status: (status as BookingStatus) || null,
  });

  res.status(200).json({
    success: true,
    data: bookings,
  });
};

/**
 * Admin cancel booking
 * DELETE /api/admin/bookings/:id
 */
export const adminCancelBooking = async (
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> => {
  const { id } = req.params;

  const booking = await bookingService.cancelBooking(id, "", true);

  res.status(200).json({
    success: true,
    message: "Booking cancelled by admin",
    data: { booking },
  });
};
