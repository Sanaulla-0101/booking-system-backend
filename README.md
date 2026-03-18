# Ticket Booking System

A high-performance, scalable ticket booking system built with **TypeScript**, Node.js, Express.js, and PostgreSQL. Designed to handle high concurrency scenarios while preventing race conditions and overbooking.

## 🎯 Features

- **TypeScript**: Full type safety with strict mode enabled
- **Multi-purpose Booking**: Supports shows, bus trips, and doctor appointments
- **High Concurrency Handling**: Prevents overbooking using database transactions and row-level locking
- **Booking Status Flow**: PENDING → CONFIRMED or FAILED
- **Automatic Expiry**: Pending bookings expire after configurable timeout (default: 2 minutes)
- **Role-based Access Control**: Admin and User roles with different permissions
- **RESTful API**: Well-documented API with Swagger/OpenAPI specification
- **Rate Limiting**: Protection against abuse and DoS attacks

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      CLIENT APPLICATIONS                         │
│                  (Web App, Mobile App, etc.)                     │
└─────────────────────────────┬───────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                     EXPRESS.JS SERVER                            │
│  ┌───────────┐  ┌────────────┐  ┌───────────┐  ┌────────────┐  │
│  │   Routes  │→ │ Middleware │→ │Controllers│→ │  Services  │  │
│  │           │  │ (Auth,     │  │           │  │  (Business │  │
│  │           │  │ Validation)│  │           │  │   Logic)   │  │
│  └───────────┘  └────────────┘  └───────────┘  └──────┬─────┘  │
└─────────────────────────────────────────────────────────┼───────┘
                                                          │
                                                          ▼
┌─────────────────────────────────────────────────────────────────┐
│                      REPOSITORY LAYER                            │
│         (Data Access Abstraction with Transaction Support)       │
└─────────────────────────────┬───────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      POSTGRESQL DATABASE                         │
│  ┌─────────┐  ┌──────────┐  ┌───────┐  ┌──────────────────┐    │
│  │  Users  │  │  Events  │  │ Seats │  │     Bookings     │    │
│  └─────────┘  └──────────┘  └───────┘  └──────────────────┘    │
└─────────────────────────────────────────────────────────────────┘
```

## 🚀 Quick Start

### Prerequisites

- Node.js >= 18.0.0
- PostgreSQL >= 12
- npm or yarn

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd booking-system
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment**
   ```bash
   cp .env.example .env
   # Edit .env with your database credentials
   ```

4. **Create PostgreSQL database**
   ```sql
   CREATE DATABASE ticket_booking;
   ```

5. **Run migrations**
   ```bash
   npm run migrate
   ```

6. **Seed sample data (optional)**
   ```bash
   npm run seed
   ```

7. **Start the server**
   ```bash
   # Development mode with auto-reload (TypeScript)
   npm run dev
   
   # Build TypeScript
   npm run build
   
   # Production mode (runs compiled JS)
   npm start
   ```

8. **Access the API**
   - API Base URL: `http://localhost:3000/api`
   - Swagger Docs: `http://localhost:3000/api-docs`
   - Health Check: `http://localhost:3000/health`

## 📚 API Documentation

### Interactive Documentation
Visit `http://localhost:3000/api-docs` for interactive Swagger documentation.

### API Endpoints

#### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register new user |
| POST | `/api/auth/login` | Login user |
| GET | `/api/auth/profile` | Get current user profile |
| PUT | `/api/auth/profile` | Update profile |
| POST | `/api/auth/change-password` | Change password |

#### Events
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/events` | List available events |
| GET | `/api/events/:id` | Get event details with seats |
| GET | `/api/events/:id/available-seats` | Get available seats only |
| GET | `/api/events/types` | Get event types |
| POST | `/api/events` | Create event (Admin) |
| PUT | `/api/events/:id` | Update event (Admin) |
| POST | `/api/events/:id/cancel` | Cancel event (Admin) |

#### Bookings
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/bookings` | Create booking (select seats) |
| POST | `/api/bookings/auto` | Create booking (auto-select seats) |
| GET | `/api/bookings` | List user's bookings |
| GET | `/api/bookings/:id` | Get booking details |
| POST | `/api/bookings/:id/confirm` | Confirm pending booking |
| POST | `/api/bookings/:id/cancel` | Cancel booking |

#### Admin
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/admin/events` | List all events |
| GET | `/api/admin/events/:id/bookings` | Get event bookings |
| POST | `/api/admin/bookings/expire` | Trigger expiry job |

### Example: Create a Booking

```bash
# 1. Login to get token
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "john@example.com", "password": "user123"}'

# 2. Get available events
curl -X GET http://localhost:3000/api/events \
  -H "Authorization: Bearer <your-token>"

# 3. Get available seats for an event
curl -X GET http://localhost:3000/api/events/<event-id>/available-seats \
  -H "Authorization: Bearer <your-token>"

# 4. Create booking
curl -X POST http://localhost:3000/api/bookings \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <your-token>" \
  -d '{
    "event_id": "<event-id>",
    "seat_ids": ["<seat-id-1>", "<seat-id-2>"]
  }'

# 5. Confirm booking (within 2 minutes)
curl -X POST http://localhost:3000/api/bookings/<booking-id>/confirm \
  -H "Authorization: Bearer <your-token>"
```

## 🔐 Concurrency Control

The system uses multiple strategies to prevent race conditions and overbooking:

### 1. Pessimistic Locking (Primary Strategy)
```sql
SELECT * FROM seats 
WHERE id IN (...) AND status = 'available'
FOR UPDATE;  -- Locks rows until transaction commits
```

### 2. Optimistic Locking
- Version columns on `events` and `seats` tables
- Conflicts detected at commit time

### 3. Atomic Transactions
- All booking operations within a single transaction
- Automatic rollback on failure

### 4. Seat Status State Machine
```
available → locked (during booking) → booked (on confirm)
                                   → available (on timeout/cancel)
```

## ⚙️ Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | 3000 | Server port |
| `NODE_ENV` | development | Environment |
| `DB_HOST` | localhost | PostgreSQL host |
| `DB_PORT` | 5432 | PostgreSQL port |
| `DB_NAME` | ticket_booking | Database name |
| `DB_USER` | postgres | Database user |
| `DB_PASSWORD` | - | Database password |
| `DB_POOL_MAX` | 10 | Max connections |
| `JWT_SECRET` | - | JWT signing secret |
| `JWT_EXPIRES_IN` | 24h | Token expiry |
| `BOOKING_EXPIRY_MINUTES` | 2 | Booking timeout |
| `BOOKING_CLEANUP_INTERVAL_SECONDS` | 30 | Cleanup job interval |

## 🧪 Testing

```bash
# Run tests
npm test

# Run with coverage
npm test -- --coverage
```

## 📁 Project Structure

```
src/
├── config/           # Configuration files
│   ├── index.js      # App configuration
│   └── swagger.js    # API documentation
├── controllers/      # Request handlers
├── database/         # Database connection & migrations
├── jobs/             # Background jobs
├── middleware/       # Express middleware
├── repositories/     # Data access layer
├── routes/           # API routes
├── services/         # Business logic
├── utils/            # Utilities
├── app.js           # Express app setup
└── server.js        # Entry point
```

## 🔧 Scripts

| Script | Description |
|--------|-------------|
| `npm start` | Start production server |
| `npm run dev` | Start development server |
| `npm run migrate` | Run database migrations |
| `npm run seed` | Seed sample data |
| `npm test` | Run tests |
| `npm run lint` | Run ESLint |
| `npm run booking:cleanup` | Run cleanup job once |

## 📊 Test Credentials

After running `npm run seed`:

| Email | Password | Role |
|-------|----------|------|
| admin@booking.com | admin123 | admin |
| john@example.com | user123 | user |
| jane@example.com | user123 | user |

## 🌐 Deployment

See [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md) for production deployment recommendations including:
- Infrastructure setup
- Database scaling
- Caching strategies
- Load balancing
- Monitoring

## 📄 License

MIT License - See [LICENSE](LICENSE) file for details.
