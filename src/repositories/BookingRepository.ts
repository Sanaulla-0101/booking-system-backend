import prisma from '../database/prisma';
import { Booking, BookingStatus, Prisma, PrismaClient } from '@prisma/client';
import { PaginatedResult } from '../types';

type TransactionClient = Omit<PrismaClient, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>;

interface BookingQueryOptions {
  page?: number;
  limit?: number;
  status?: BookingStatus | null;
}

interface CreateBookingDTO {
  userId: string;
  eventId: string;
  totalAmount: number;
  totalSeats: number;
  expiresAt: Date;
}

interface BookingWithDetails extends Booking {
  items?: Array<{
    id: string;
    seatId: string;
    price: Prisma.Decimal;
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
 * Booking Repository
 * Handles all database operations for bookings using Prisma
 */
class BookingRepository {
  /**
   * Find booking by ID
   */
  async findById(id: string): Promise<Booking | null> {
    return prisma.booking.findUnique({
      where: { id },
    });
  }

  /**
   * Create a new booking with items using transaction
   */
  async createBookingWithItems(
    tx: TransactionClient,
    bookingData: CreateBookingDTO,
    seatIds: string[],
    pricePerSeat: number
  ): Promise<Booking> {
    // Create booking with items
    const booking = await tx.booking.create({
      data: {
        userId: bookingData.userId,
        eventId: bookingData.eventId,
        totalSeats: bookingData.totalSeats,
        totalAmount: bookingData.totalAmount,
        status: 'pending',
        expiresAt: bookingData.expiresAt,
        items: {
          create: seatIds.map((seatId) => ({
            seatId,
            price: pricePerSeat,
          })),
        },
      },
      include: {
        items: true,
      },
    });

    return booking;
  }

  /**
   * Confirm a booking
   */
  async confirmBooking(tx: TransactionClient, bookingId: string): Promise<Booking | null> {
    try {
      return await tx.booking.update({
        where: {
          id: bookingId,
          status: 'pending',
        },
        data: {
          status: 'confirmed',
          confirmedAt: new Date(),
          expiresAt: null,
        },
      });
    } catch {
      return null;
    }
  }

  /**
   * Cancel a booking
   */
  async cancelBooking(bookingId: string): Promise<Booking | null> {
    try {
      return await prisma.booking.update({
        where: {
          id: bookingId,
          status: { in: ['pending', 'confirmed'] },
        },
        data: {
          status: 'cancelled',
        },
      });
    } catch {
      return null;
    }
  }

  /**
   * Mark booking as failed
   */
  async failBooking(tx: TransactionClient, bookingId: string): Promise<Booking | null> {
    try {
      return await tx.booking.update({
        where: {
          id: bookingId,
          status: 'pending',
        },
        data: {
          status: 'failed',
          failureReason: 'Booking expired due to timeout',
        },
      });
    } catch {
      return null;
    }
  }

  /**
   * Find booking by ID with full details
   */
  async findByIdWithDetails(bookingId: string): Promise<BookingWithDetails | null> {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        items: {
          include: {
            seat: {
              select: {
                seatNumber: true,
              },
            },
          },
        },
        event: {
          select: {
            name: true,
            venue: true,
            startTime: true,
          },
        },
        user: {
          select: {
            email: true,
            name: true,
          },
        },
      },
    });

    if (!booking) return null;

    return {
      ...booking,
      seatCount: booking.items.length,
    };
  }

  /**
   * Find all bookings for a user
   */
  async findByUserId(
    userId: string,
    { page = 1, limit = 20, status = null }: BookingQueryOptions = {}
  ): Promise<PaginatedResult<BookingWithDetails>> {
    const skip = (page - 1) * limit;
    const where: Prisma.BookingWhereInput = { userId };

    if (status) {
      where.status = status;
    }

    const [bookings, total] = await Promise.all([
      prisma.booking.findMany({
        where,
        include: {
          items: {
            include: {
              seat: {
                select: {
                  seatNumber: true,
                },
              },
            },
          },
          event: {
            select: {
              name: true,
              venue: true,
              startTime: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.booking.count({ where }),
    ]);

    const bookingsWithDetails = bookings.map((booking) => ({
      ...booking,
      seatCount: booking.items.length,
    }));

    return {
      data: bookingsWithDetails,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Find expired pending bookings
   */
  async findExpiredBookings(): Promise<Booking[]> {
    return prisma.booking.findMany({
      where: {
        status: 'pending',
        expiresAt: { lt: new Date() },
      },
    });
  }

  /**
   * Get seat IDs for a booking
   */
  async getBookingSeatIds(bookingId: string): Promise<string[]> {
    const items = await prisma.bookingItem.findMany({
      where: { bookingId },
      select: { seatId: true },
    });

    return items.map((item) => item.seatId);
  }

  /**
   * Find all bookings with admin view
   */
  async findAllAdmin(
    { page = 1, limit = 20, status = null }: BookingQueryOptions = {}
  ): Promise<PaginatedResult<BookingWithDetails>> {
    const skip = (page - 1) * limit;
    const where: Prisma.BookingWhereInput = {};

    if (status) {
      where.status = status;
    }

    const [bookings, total] = await Promise.all([
      prisma.booking.findMany({
        where,
        include: {
          items: {
            include: {
              seat: {
                select: {
                  seatNumber: true,
                },
              },
            },
          },
          event: {
            select: {
              name: true,
              venue: true,
              startTime: true,
            },
          },
          user: {
            select: {
              email: true,
              name: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.booking.count({ where }),
    ]);

    const bookingsWithDetails = bookings.map((booking) => ({
      ...booking,
      seatCount: booking.items.length,
    }));

    return {
      data: bookingsWithDetails,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Check if user has active booking for event
   */
  async hasActiveBookingForEvent(userId: string, eventId: string): Promise<boolean> {
    const booking = await prisma.booking.findFirst({
      where: {
        userId,
        eventId,
        status: { in: ['pending', 'confirmed'] },
      },
    });

    return booking !== null;
  }
}

export default new BookingRepository();
