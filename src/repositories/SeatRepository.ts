import prisma, { withTransaction } from '../database/prisma';
import { Seat, SeatStatus, SeatCategory, Prisma, PrismaClient } from '@prisma/client';

type TransactionClient = Omit<PrismaClient, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>;

interface SeatQueryOptions {
  status?: SeatStatus | null;
}

/**
 * Seat Repository
 * Handles all database operations for seats using Prisma
 */
class SeatRepository {
  /**
   * Find seat by ID
   */
  async findById(id: string): Promise<Seat | null> {
    return prisma.seat.findUnique({
      where: { id },
    });
  }

  /**
   * Create multiple seats for an event
   */
  async createSeats(
    eventId: string,
    totalSeats: number,
    pricePerSeat: number,
    category: SeatCategory = 'standard'
  ): Promise<Seat[]> {
    const seatsData: Prisma.SeatCreateManyInput[] = [];

    for (let i = 1; i <= totalSeats; i++) {
      seatsData.push({
        eventId,
        seatNumber: `SEAT-${i.toString().padStart(3, '0')}`,
        seatCategory: category,
        status: 'available',
      });
    }

    await prisma.seat.createMany({
      data: seatsData,
    });

    return prisma.seat.findMany({
      where: { eventId },
      orderBy: { seatNumber: 'asc' },
    });
  }

  /**
   * Find seats by event ID
   */
  async findByEventId(eventId: string, { status = null }: SeatQueryOptions = {}): Promise<Seat[]> {
    const where: Prisma.SeatWhereInput = { eventId };
    if (status) {
      where.status = status;
    }

    return prisma.seat.findMany({
      where,
      orderBy: { seatNumber: 'asc' },
    });
  }

  /**
   * Find available seats for an event
   */
  async findAvailableByEventId(eventId: string): Promise<Seat[]> {
    return this.findByEventId(eventId, { status: 'available' });
  }

  /**
   * Lock seats for booking using SELECT FOR UPDATE
   * This prevents race conditions during high concurrency
   */
  async lockSeatsForUpdate(
    tx: TransactionClient,
    seatIds: string[],
    eventId: string
  ): Promise<Seat[]> {
    if (seatIds.length === 0) return [];

    // Using raw query for SELECT FOR UPDATE NOWAIT
    const placeholders = seatIds.map((_, i) => `$${i + 2}`).join(', ');
    const seats = await tx.$queryRawUnsafe<Seat[]>(
      `SELECT * FROM seats 
       WHERE id IN (${placeholders}) 
       AND event_id = $1 
       AND status = 'available'
       FOR UPDATE NOWAIT`,
      eventId,
      ...seatIds
    );

    return seats;
  }

  /**
   * Reserve seats (mark as locked)
   */
  async reserveSeats(tx: TransactionClient, seatIds: string[]): Promise<Seat[]> {
    if (seatIds.length === 0) return [];

    await tx.seat.updateMany({
      where: {
        id: { in: seatIds },
        status: 'available',
      },
      data: {
        status: 'locked',
        lockedUntil: new Date(Date.now() + 10 * 60 * 1000), // 10 minutes lock
      },
    });

    return tx.seat.findMany({
      where: { id: { in: seatIds } },
    });
  }

  /**
   * Confirm seats (mark as booked)
   */
  async confirmSeats(tx: TransactionClient, seatIds: string[]): Promise<Seat[]> {
    if (seatIds.length === 0) return [];

    await tx.seat.updateMany({
      where: {
        id: { in: seatIds },
        status: 'locked',
      },
      data: {
        status: 'booked',
        lockedUntil: null,
      },
    });

    return tx.seat.findMany({
      where: { id: { in: seatIds } },
    });
  }

  /**
   * Release seats (mark as available)
   */
  async releaseSeats(tx: TransactionClient, seatIds: string[]): Promise<Seat[]> {
    if (seatIds.length === 0) return [];

    await tx.seat.updateMany({
      where: { id: { in: seatIds } },
      data: {
        status: 'available',
        lockedUntil: null,
        lockedBy: null,
      },
    });

    return tx.seat.findMany({
      where: { id: { in: seatIds } },
    });
  }

  /**
   * Release seats without transaction client
   */
  async releaseSeatsByIds(seatIds: string[]): Promise<Seat[]> {
    if (seatIds.length === 0) return [];

    await prisma.seat.updateMany({
      where: { id: { in: seatIds } },
      data: {
        status: 'available',
        lockedUntil: null,
        lockedBy: null,
      },
    });

    return prisma.seat.findMany({
      where: { id: { in: seatIds } },
    });
  }

  /**
   * Get seat count by status for an event
   */
  async getCountByStatus(eventId: string): Promise<Record<SeatStatus, number>> {
    const counts = await prisma.seat.groupBy({
      by: ['status'],
      where: { eventId },
      _count: { id: true },
    });

    const result: Record<SeatStatus, number> = {
      available: 0,
      locked: 0,
      booked: 0,
    };

    for (const count of counts) {
      result[count.status] = count._count.id;
    }

    return result;
  }

  /**
   * Find seats by IDs
   */
  async findByIds(seatIds: string[]): Promise<Seat[]> {
    if (seatIds.length === 0) return [];

    return prisma.seat.findMany({
      where: { id: { in: seatIds } },
    });
  }
}

export default new SeatRepository();
