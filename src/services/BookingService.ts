import { PrismaClient, Prisma } from '@prisma/client';
import bookingRepository from '../repositories/BookingRepository';
import seatRepository from '../repositories/SeatRepository';
import eventRepository from '../repositories/EventRepository';
import prisma, { withTransaction } from '../database/prisma';
import {
  Booking,
  PaginatedResult,
} from '../types';
import {
  NotFoundError,
  BadRequestError,
  ConflictError,
} from '../utils/errors';
import logger from '../utils/logger';
import config from '../config';

type TransactionClient = Omit<PrismaClient, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>;

interface CreateBookingDTO {
  userId: string;
  eventId: string;
  seatIds: string[];
}

interface BookingQueryOptions {
  page?: number;
  limit?: number;
  status?: 'pending' | 'confirmed' | 'failed' | 'cancelled' | null;
}

interface BookingWithDetails extends Omit<Booking, 'totalAmount'> {
  totalAmount: Prisma.Decimal | number;
  items?: Array<{
    id: string;
    seatId: string;
    price: Prisma.Decimal | number;
    seat?: { seatNumber: string };
  }>;
  event?: {
    name: string;
    venue: string | null;
    startTime: Date;
  } | null;
  user?: {
    email: string;
    name: string;
  };
  seatCount?: number;
}

/**
 * Booking Service
 * Handles high-concurrency booking operations with race condition prevention
 */
class BookingService {
  /**
   * Create a new booking with pessimistic locking
   * Uses SELECT FOR UPDATE to prevent race conditions
   */
  async createBooking(dto: CreateBookingDTO): Promise<BookingWithDetails> {
    const { userId, eventId, seatIds } = dto;

    // Validate seat IDs
    if (!seatIds || seatIds.length === 0) {
      throw new BadRequestError('At least one seat must be selected');
    }

    if (seatIds.length > config.booking.maxSeatsPerBooking) {
      throw new BadRequestError(
        `Maximum ${config.booking.maxSeatsPerBooking} seats per booking allowed`
      );
    }

    // Check if event is bookable
    const isBookable = await eventRepository.isEventActive(eventId);
    if (!isBookable) {
      throw new BadRequestError('Event is not available for booking');
    }

    // Check for duplicate booking
    const hasExistingBooking = await bookingRepository.hasActiveBookingForEvent(
      userId,
      eventId
    );
    if (hasExistingBooking) {
      throw new ConflictError('You already have an active booking for this event');
    }

    // Use serializable transaction for highest isolation
    return withTransaction(async (tx: TransactionClient) => {
      // Lock seats with SELECT FOR UPDATE NOWAIT
      // This will throw an error if seats are locked by another transaction
      let lockedSeats;
      try {
        lockedSeats = await seatRepository.lockSeatsForUpdate(tx, seatIds, eventId);
      } catch (error: unknown) {
        if (
          error &&
          typeof error === 'object' &&
          'code' in error &&
          (error as { code: string }).code === '55P03'
        ) {
          // Lock not available
          throw new ConflictError(
            'Some seats are currently being booked by another user. Please try again.'
          );
        }
        throw error;
      }

      // Verify all requested seats are available
      if (lockedSeats.length !== seatIds.length) {
        const lockedIds = new Set(lockedSeats.map((s) => s.id));
        const unavailableIds = seatIds.filter((id) => !lockedIds.has(id));
        throw new ConflictError(
          `Some seats are no longer available: ${unavailableIds.join(', ')}`
        );
      }

      // Get event to calculate price
      const event = await tx.event.findUnique({
        where: { id: eventId },
      });

      if (!event) {
        throw new NotFoundError('Event not found');
      }

      // Calculate total amount
      const pricePerSeat = Number(event.pricePerSeat);
      const totalAmount = pricePerSeat * seatIds.length;

      // Set expiry time
      const expiresAt = new Date(Date.now() + config.booking.expiryMinutes * 60 * 1000);

      // Reserve seats
      const reservedSeats = await seatRepository.reserveSeats(tx, seatIds);
      if (reservedSeats.length !== seatIds.length) {
        throw new ConflictError('Failed to reserve some seats. Please try again.');
      }

      // Create booking with items
      const booking = await bookingRepository.createBookingWithItems(
        tx,
        {
          userId,
          eventId,
          totalAmount,
          totalSeats: seatIds.length,
          expiresAt,
        },
        seatIds,
        pricePerSeat
      );

      logger.info(`Booking created: ${booking.id} for user ${userId}`);

      // Return booking with details
      const bookingWithDetails = await this.getBookingByIdInternal(booking.id);
      if (!bookingWithDetails) {
        throw new Error('Failed to fetch created booking');
      }

      return bookingWithDetails;
    });
  }

  /**
   * Confirm a pending booking
   */
  async confirmBooking(bookingId: string, userId: string): Promise<BookingWithDetails> {
    const booking = await bookingRepository.findById(bookingId);
    if (!booking) {
      throw new NotFoundError('Booking not found');
    }

    if (booking.userId !== userId) {
      throw new NotFoundError('Booking not found');
    }

    if (booking.status !== 'pending') {
      throw new BadRequestError(`Cannot confirm booking with status: ${booking.status}`);
    }

    // Check if booking has expired
    if (booking.expiresAt && new Date(booking.expiresAt) < new Date()) {
      throw new BadRequestError('Booking has expired');
    }

    return withTransaction(async (tx: TransactionClient) => {
      // Get seat IDs
      const seatIds = await bookingRepository.getBookingSeatIds(bookingId);

      // Confirm seats
      const confirmedSeats = await seatRepository.confirmSeats(tx, seatIds);
      if (confirmedSeats.length !== seatIds.length) {
        throw new ConflictError('Some seats could not be confirmed');
      }

      // Confirm booking
      const confirmedBooking = await bookingRepository.confirmBooking(tx, bookingId);
      if (!confirmedBooking) {
        throw new ConflictError('Failed to confirm booking');
      }

      logger.info(`Booking confirmed: ${bookingId}`);

      const bookingWithDetails = await this.getBookingByIdInternal(bookingId);
      if (!bookingWithDetails) {
        throw new Error('Failed to fetch confirmed booking');
      }

      return bookingWithDetails;
    });
  }

  /**
   * Cancel a booking
   */
  async cancelBooking(bookingId: string, userId: string, isAdmin = false): Promise<BookingWithDetails> {
    const booking = await bookingRepository.findById(bookingId);
    if (!booking) {
      throw new NotFoundError('Booking not found');
    }

    // Only admin or booking owner can cancel
    if (!isAdmin && booking.userId !== userId) {
      throw new NotFoundError('Booking not found');
    }

    if (booking.status === 'cancelled' || booking.status === 'failed') {
      throw new BadRequestError(`Cannot cancel booking with status: ${booking.status}`);
    }

    // Get seat IDs
    const seatIds = await bookingRepository.getBookingSeatIds(bookingId);

    // Release seats
    await seatRepository.releaseSeatsByIds(seatIds);

    // Cancel booking
    const cancelledBooking = await bookingRepository.cancelBooking(bookingId);
    if (!cancelledBooking) {
      throw new ConflictError('Failed to cancel booking');
    }

    logger.info(`Booking cancelled: ${bookingId} by ${isAdmin ? 'admin' : 'user'}`);

    const bookingWithDetails = await this.getBookingByIdInternal(bookingId);
    if (!bookingWithDetails) {
      throw new Error('Failed to fetch cancelled booking');
    }

    return bookingWithDetails;
  }

  /**
   * Get booking by ID
   */
  async getBookingById(bookingId: string, userId: string, isAdmin = false): Promise<BookingWithDetails> {
    const booking = await bookingRepository.findByIdWithDetails(bookingId);
    if (!booking) {
      throw new NotFoundError('Booking not found');
    }

    // Only admin or booking owner can view
    if (!isAdmin && booking.userId !== userId) {
      throw new NotFoundError('Booking not found');
    }

    return booking as BookingWithDetails;
  }

  /**
   * Get booking by ID (internal use)
   */
  private async getBookingByIdInternal(bookingId: string): Promise<BookingWithDetails | null> {
    return bookingRepository.findByIdWithDetails(bookingId) as Promise<BookingWithDetails | null>;
  }

  /**
   * Get user's bookings
   */
  async getUserBookings(
    userId: string,
    options: BookingQueryOptions = {}
  ): Promise<PaginatedResult<BookingWithDetails>> {
    return bookingRepository.findByUserId(userId, options) as Promise<PaginatedResult<BookingWithDetails>>;
  }

  /**
   * Get all bookings (admin)
   */
  async getAllBookings(options: BookingQueryOptions = {}): Promise<PaginatedResult<BookingWithDetails>> {
    return bookingRepository.findAllAdmin(options) as Promise<PaginatedResult<BookingWithDetails>>;
  }

  /**
   * Process expired bookings (cleanup job)
   */
  async processExpiredBookings(): Promise<number> {
    const expiredBookings = await bookingRepository.findExpiredBookings();
    let processedCount = 0;

    for (const booking of expiredBookings) {
      try {
        await withTransaction(async (tx: TransactionClient) => {
          // Get seat IDs
          const seatIds = await bookingRepository.getBookingSeatIds(booking.id);

          // Release seats
          await seatRepository.releaseSeats(tx, seatIds);

          // Mark booking as failed
          await bookingRepository.failBooking(tx, booking.id);

          logger.info(`Expired booking processed: ${booking.id}`);
          processedCount++;
        });
      } catch (error) {
        logger.error(`Failed to process expired booking ${booking.id}:`, error);
      }
    }

    if (processedCount > 0) {
      logger.info(`Processed ${processedCount} expired bookings`);
    }

    return processedCount;
  }
}

export default new BookingService();
