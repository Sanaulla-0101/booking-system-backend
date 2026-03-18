import eventRepository from '../repositories/EventRepository';
import seatRepository from '../repositories/SeatRepository';
import { withTransaction } from '../database/prisma';
import { Event, EventStatus, SeatStatus, SeatCategory } from '@prisma/client';
import { PaginatedResult } from '../types';
import { NotFoundError, BadRequestError } from '../utils/errors';
import logger from '../utils/logger';

interface EventWithAvailability extends Event {
  availableSeats: number;
}

interface Seat {
  id: string;
  eventId: string;
  seatNumber: string;
  seatCategory: SeatCategory;
  status: SeatStatus;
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

interface EventQueryOptions {
  page?: number;
  limit?: number;
  status?: EventStatus | null;
  upcoming?: boolean;
}

interface SeatQueryOptions {
  status?: SeatStatus | null;
}

/**
 * Event Service
 * Handles business logic for events and seats
 */
class EventService {
  /**
   * Create a new event with seats
   */
  async createEvent(eventData: CreateEventDTO): Promise<EventWithAvailability> {
    return withTransaction(async (tx) => {
      // Create event
      const event = await eventRepository.createEvent(eventData);

      // Create seats for the event
      await seatRepository.createSeats(event.id, eventData.totalSeats, eventData.pricePerSeat);

      logger.info(`Event created: ${event.name} with ${eventData.totalSeats} seats`);

      return {
        ...event,
        availableSeats: eventData.totalSeats,
      };
    });
  }

  /**
   * Get all events with availability
   */
  async getAllEvents(options: EventQueryOptions = {}): Promise<PaginatedResult<EventWithAvailability>> {
    return eventRepository.findAllWithAvailability(options);
  }

  /**
   * Get event by ID with availability
   */
  async getEventById(eventId: string): Promise<EventWithAvailability> {
    const event = await eventRepository.findByIdWithAvailability(eventId);
    if (!event) {
      throw new NotFoundError('Event not found');
    }
    return event;
  }

  /**
   * Update an event
   */
  async updateEvent(eventId: string, eventData: UpdateEventDTO): Promise<Event> {
    const event = await eventRepository.findById(eventId);
    if (!event) {
      throw new NotFoundError('Event not found');
    }

    const updatedEvent = await eventRepository.updateEvent(eventId, eventData);
    if (!updatedEvent) {
      throw new NotFoundError('Event not found');
    }

    logger.info(`Event updated: ${eventId}`);
    return updatedEvent;
  }

  /**
   * Cancel an event
   */
  async cancelEvent(eventId: string): Promise<Event> {
    const event = await eventRepository.findById(eventId);
    if (!event) {
      throw new NotFoundError('Event not found');
    }

    if (event.status === 'cancelled') {
      throw new BadRequestError('Event is already cancelled');
    }

    const cancelledEvent = await eventRepository.cancelEvent(eventId);
    if (!cancelledEvent) {
      throw new NotFoundError('Event not found');
    }

    logger.info(`Event cancelled: ${eventId}`);
    return cancelledEvent;
  }

  /**
   * Get seats for an event
   */
  async getEventSeats(eventId: string, options: SeatQueryOptions = {}): Promise<Seat[]> {
    const event = await eventRepository.findById(eventId);
    if (!event) {
      throw new NotFoundError('Event not found');
    }

    return seatRepository.findByEventId(eventId, options) as unknown as Seat[];
  }

  /**
   * Get available seats for an event
   */
  async getAvailableSeats(eventId: string): Promise<Seat[]> {
    const event = await eventRepository.findById(eventId);
    if (!event) {
      throw new NotFoundError('Event not found');
    }

    return seatRepository.findAvailableByEventId(eventId) as unknown as Seat[];
  }

  /**
   * Get seat availability summary for an event
   */
  async getSeatAvailabilitySummary(
    eventId: string
  ): Promise<{ event: EventWithAvailability; seats: Record<SeatStatus, number> }> {
    const event = await this.getEventById(eventId);
    const seats = await seatRepository.getCountByStatus(eventId);

    return { event, seats };
  }

  /**
   * Check if event is bookable
   */
  async isEventBookable(eventId: string): Promise<boolean> {
    return eventRepository.isEventActive(eventId);
  }
}

export default new EventService();
