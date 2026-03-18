import prisma from '../database/prisma';
import { Event, EventStatus, Prisma } from '@prisma/client';
import { PaginatedResult } from '../types';

interface EventQueryOptions {
  page?: number;
  limit?: number;
  status?: EventStatus | null;
  upcoming?: boolean;
}

interface EventWithAvailability extends Event {
  availableSeats: number;
}

interface CreateEventDTO {
  name: string;
  description?: string;
  eventType: 'show' | 'bus_trip' | 'doctor_appointment';
  venue?: string;
  startTime: Date;
  endTime?: Date;
  totalSeats: number;
  pricePerSeat: number;
  createdBy?: string;
}

interface UpdateEventDTO {
  name?: string;
  description?: string;
  venue?: string;
  startTime?: Date;
  endTime?: Date;
  status?: EventStatus;
}

/**
 * Event Repository
 * Handles all database operations for events using Prisma
 */
class EventRepository {
  /**
   * Find event by ID
   */
  async findById(id: string): Promise<Event | null> {
    return prisma.event.findUnique({
      where: { id },
    });
  }

  /**
   * Find all events with seat availability
   */
  async findAllWithAvailability({
    page = 1,
    limit = 20,
    status = null,
    upcoming = false,
  }: EventQueryOptions = {}): Promise<PaginatedResult<EventWithAvailability>> {
    const skip = (page - 1) * limit;
    const where: Prisma.EventWhereInput = {};

    if (status) {
      where.status = status;
    }

    if (upcoming) {
      where.startTime = { gte: new Date() };
    }

    const [events, total] = await Promise.all([
      prisma.event.findMany({
        where,
        include: {
          seats: {
            where: { status: 'available' },
            select: { id: true },
          },
        },
        orderBy: { startTime: 'asc' },
        skip,
        take: limit,
      }),
      prisma.event.count({ where }),
    ]);

    const eventsWithAvailability = events.map((event) => ({
      ...event,
      availableSeats: event.seats.length,
      seats: undefined, // Remove the seats array from response
    })) as unknown as EventWithAvailability[];

    return {
      data: eventsWithAvailability,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Find event by ID with seat availability
   */
  async findByIdWithAvailability(id: string): Promise<EventWithAvailability | null> {
    const event = await prisma.event.findUnique({
      where: { id },
      include: {
        seats: {
          where: { status: 'available' },
          select: { id: true },
        },
      },
    });

    if (!event) return null;

    return {
      ...event,
      availableSeats: event.seats.length,
      seats: undefined,
    } as unknown as EventWithAvailability;
  }

  /**
   * Create a new event
   */
  async createEvent(eventData: CreateEventDTO): Promise<Event> {
    return prisma.event.create({
      data: {
        name: eventData.name,
        description: eventData.description || null,
        eventType: eventData.eventType,
        venue: eventData.venue || null,
        startTime: eventData.startTime,
        endTime: eventData.endTime || null,
        totalSeats: eventData.totalSeats,
        availableSeats: eventData.totalSeats,
        pricePerSeat: eventData.pricePerSeat,
        createdBy: eventData.createdBy || null,
      },
    });
  }

  /**
   * Update an event
   */
  async updateEvent(id: string, eventData: UpdateEventDTO): Promise<Event | null> {
    try {
      return await prisma.event.update({
        where: { id },
        data: eventData,
      });
    } catch {
      return null;
    }
  }

  /**
   * Cancel an event
   */
  async cancelEvent(id: string): Promise<Event | null> {
    try {
      return await prisma.event.update({
        where: { id },
        data: { status: 'cancelled' },
      });
    } catch {
      return null;
    }
  }

  /**
   * Check if event exists and is active
   */
  async isEventActive(id: string): Promise<boolean> {
    const event = await prisma.event.findFirst({
      where: {
        id,
        status: 'active',
        startTime: { gte: new Date() },
      },
    });
    return event !== null;
  }

  /**
   * Decrement available seats (atomic operation)
   */
  async decrementAvailableSeats(id: string, count: number): Promise<Event | null> {
    try {
      return await prisma.event.update({
        where: { id },
        data: {
          availableSeats: { decrement: count },
          version: { increment: 1 },
        },
      });
    } catch {
      return null;
    }
  }

  /**
   * Increment available seats (atomic operation)
   */
  async incrementAvailableSeats(id: string, count: number): Promise<Event | null> {
    try {
      return await prisma.event.update({
        where: { id },
        data: {
          availableSeats: { increment: count },
          version: { increment: 1 },
        },
      });
    } catch {
      return null;
    }
  }
}

export default new EventRepository();
