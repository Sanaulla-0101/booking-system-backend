import { Request } from 'express';
import { UserRole as PrismaUserRole, EventStatus as PrismaEventStatus, SeatStatus as PrismaSeatStatus, BookingStatus as PrismaBookingStatus } from '@prisma/client';

// Re-export Prisma types for convenience
export type UserRole = PrismaUserRole;
export type EventStatus = PrismaEventStatus;
export type SeatStatus = PrismaSeatStatus;
export type BookingStatus = PrismaBookingStatus;

// ============================================
// User Types
// ============================================

export interface User {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserSafe {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface CreateUserDTO {
  email: string;
  passwordHash: string;
  name: string;
  role?: UserRole;
}

// ============================================
// Auth Types
// ============================================

export interface JWTPayload {
  userId: string;
  email: string;
  role: UserRole;
  iat?: number;
  exp?: number;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

// ============================================
// Event Types
// ============================================

export interface Event {
  id: string;
  name: string;
  description: string | null;
  eventType: 'show' | 'bus_trip' | 'doctor_appointment';
  venue: string | null;
  startTime: Date;
  endTime: Date | null;
  totalSeats: number;
  availableSeats: number;
  pricePerSeat: number;
  status: EventStatus;
  createdBy: string | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface EventWithAvailability extends Event {
  availableSeats: number;
}

export interface CreateEventDTO {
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

export interface UpdateEventDTO {
  name?: string;
  description?: string;
  venue?: string;
  startTime?: Date;
  endTime?: Date;
  status?: EventStatus;
}

// ============================================
// Seat Types
// ============================================

export interface Seat {
  id: string;
  eventId: string;
  seatNumber: string;
  seatRow: string | null;
  seatCategory: 'standard' | 'premium' | 'vip';
  status: SeatStatus;
  lockedUntil: Date | null;
  lockedBy: string | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateSeatDTO {
  eventId: string;
  seatNumber: string;
  seatCategory?: 'standard' | 'premium' | 'vip';
  status?: SeatStatus;
}

// ============================================
// Booking Types
// ============================================

export interface Booking {
  id: string;
  userId: string;
  eventId: string;
  totalSeats: number;
  totalAmount: number;
  status: BookingStatus;
  expiresAt: Date | null;
  confirmedAt: Date | null;
  failureReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface BookingItem {
  id: string;
  bookingId: string;
  seatId: string;
  price: number;
  createdAt: Date;
}

export interface BookingWithDetails extends Booking {
  items?: BookingItem[];
  event?: {
    name: string;
    venue: string | null;
    startTime?: Date;
  } | null;
  user?: {
    email: string;
    name: string;
  };
  seatCount?: number;
}

// ============================================
// Pagination Types
// ============================================

export interface PaginationOptions {
  page?: number;
  limit?: number;
  orderBy?: string;
  order?: 'asc' | 'desc';
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: PaginationMeta;
}

// ============================================
// Express Extended Types
// ============================================

export interface AuthenticatedRequest extends Request {
  user?: JWTPayload;
}

// ============================================
// App Config Types
// ============================================

export interface AppConfig {
  port: number;
  nodeEnv: string;
  corsOrigin: string;
  database: {
    host: string;
    port: number;
    database: string;
    user: string;
    password: string;
    max: number;
    idleTimeoutMillis: number;
    connectionTimeoutMillis: number;
  };
  jwt: {
    secret: string;
    refreshSecret: string;
    expiresIn: string;
    refreshExpiresIn: string;
  };
  booking: {
    expiryMinutes: number;
    maxSeatsPerBooking: number;
  };
  rateLimit: {
    windowMs: number;
    max: number;
  };
}
