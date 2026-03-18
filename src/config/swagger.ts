import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import { Application } from 'express';
import config from './index';

/**
 * Swagger/OpenAPI Configuration
 */
const swaggerDefinition = {
  openapi: '3.0.0',
  info: {
    title: 'Ticket Booking System API',
    version: '1.0.0',
    description: `
A comprehensive ticket booking system API that handles shows, bus trips, and doctor appointments.

## Features
- **High Concurrency Handling**: Prevents overbooking using database transactions and row-level locking
- **Booking Status Flow**: PENDING → CONFIRMED or FAILED
- **Automatic Expiry**: Pending bookings expire after ${config.booking.expiryMinutes} minutes
- **Role-based Access**: Admin and User roles with different permissions

## Concurrency Control
The system uses PostgreSQL's transactional capabilities:
- **SELECT FOR UPDATE** locks seats during booking
- **Optimistic locking** with version columns
- **Atomic updates** ensure data consistency

## Authentication
All protected endpoints require a Bearer token in the Authorization header:
\`\`\`
Authorization: Bearer <your-jwt-token>
\`\`\`
    `,
    contact: {
      name: 'API Support',
      email: 'support@bookingsystem.com'
    },
    license: {
      name: 'MIT',
      url: 'https://opensource.org/licenses/MIT'
    }
  },
  servers: [
    {
      url: `http://localhost:${config.port}/api`,
      description: 'Development server'
    }
  ],
  tags: [
    {
      name: 'Auth',
      description: 'Authentication and user management'
    },
    {
      name: 'Events',
      description: 'Event/Show/Trip management'
    },
    {
      name: 'Bookings',
      description: 'Booking operations with concurrency handling'
    },
    {
      name: 'Admin',
      description: 'Administrative operations'
    }
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Enter your JWT token'
      }
    },
    schemas: {
      User: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid', description: 'User unique identifier' },
          email: { type: 'string', format: 'email', description: 'User email address' },
          name: { type: 'string', description: 'User full name' },
          role: { type: 'string', enum: ['user', 'admin'], description: 'User role' },
          created_at: { type: 'string', format: 'date-time' }
        }
      },
      Event: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string', description: 'Event name' },
          description: { type: 'string' },
          event_type: { type: 'string', enum: ['show', 'bus_trip', 'doctor_appointment'] },
          venue: { type: 'string' },
          start_time: { type: 'string', format: 'date-time' },
          end_time: { type: 'string', format: 'date-time' },
          total_seats: { type: 'integer' },
          available_seats: { type: 'integer' },
          price_per_seat: { type: 'number', format: 'float' },
          status: { type: 'string', enum: ['active', 'cancelled', 'completed'] }
        }
      },
      Seat: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          seat_number: { type: 'string', example: 'SA1' },
          seat_row: { type: 'string', example: 'A' },
          seat_category: { type: 'string', enum: ['standard', 'premium', 'vip'] },
          status: { type: 'string', enum: ['available', 'locked', 'booked'] }
        }
      },
      Booking: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          user_id: { type: 'string', format: 'uuid' },
          event_id: { type: 'string', format: 'uuid' },
          total_seats: { type: 'integer' },
          total_amount: { type: 'number', format: 'float' },
          status: {
            type: 'string',
            enum: ['pending', 'confirmed', 'failed', 'cancelled'],
            description: 'Booking status flow: pending → confirmed OR pending → failed (on timeout/cancellation)'
          },
          expires_at: { type: 'string', format: 'date-time', description: 'Pending bookings expire at this time' },
          confirmed_at: { type: 'string', format: 'date-time' },
          created_at: { type: 'string', format: 'date-time' }
        }
      },
      Error: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          error: {
            type: 'object',
            properties: {
              code: { type: 'string', example: 'VALIDATION_ERROR' },
              message: { type: 'string' },
              statusCode: { type: 'integer' },
              details: { type: 'array', items: { type: 'object' } }
            }
          }
        }
      },
      Pagination: {
        type: 'object',
        properties: {
          page: { type: 'integer' },
          limit: { type: 'integer' },
          total: { type: 'integer' },
          totalPages: { type: 'integer' }
        }
      }
    },
    responses: {
      UnauthorizedError: {
        description: 'Access token is missing or invalid',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/Error' }
          }
        }
      },
      NotFoundError: {
        description: 'Resource not found',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/Error' }
          }
        }
      },
      ConflictError: {
        description: 'Conflict - resource already exists or concurrent modification',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/Error' }
          }
        }
      }
    }
  }
};

const options: swaggerJsdoc.Options = {
  swaggerDefinition,
  apis: [
    './src/controllers/*.ts',
    './src/routes/*.ts'
  ]
};

const swaggerSpec = swaggerJsdoc(options);

/**
 * Setup Swagger documentation endpoints
 * @param app - Express application
 */
export const setupSwagger = (app: Application): void => {
  // Swagger JSON endpoint
  app.get('/api-docs.json', (_req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.send(swaggerSpec);
  });

  // Swagger UI
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
    explorer: true,
    customCss: '.swagger-ui .topbar { display: none }',
    customSiteTitle: 'Ticket Booking API Documentation'
  }));
};

export { swaggerSpec };
export default swaggerSpec;
