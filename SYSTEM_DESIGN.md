# System Design Document

## Ticket Booking System - Production Scale Architecture

This document outlines how to scale the ticket booking system to handle production-level traffic similar to RedBus, BookMyShow, or a large-scale doctor appointment system.

---

## Table of Contents

1. [High-Level Architecture](#1-high-level-architecture)
2. [Database Design & Scaling](#2-database-design--scaling)
3. [Concurrency Control Mechanisms](#3-concurrency-control-mechanisms)
4. [Caching Strategy](#4-caching-strategy)
5. [Message Queue & Event-Driven Architecture](#5-message-queue--event-driven-architecture)
6. [API Gateway & Load Balancing](#6-api-gateway--load-balancing)
7. [Monitoring & Observability](#7-monitoring--observability)
8. [Disaster Recovery & High Availability](#8-disaster-recovery--high-availability)
9. [Security Considerations](#9-security-considerations)
10. [Cost Optimization](#10-cost-optimization)

---

## 1. High-Level Architecture

### Production Architecture Diagram

```
                                    ┌──────────────────────┐
                                    │     CDN (CloudFront) │
                                    │   Static Assets +    │
                                    │   Edge Caching       │
                                    └──────────┬───────────┘
                                               │
                                    ┌──────────▼───────────┐
                                    │   API Gateway (Kong) │
                                    │  - Rate Limiting     │
                                    │  - Authentication    │
                                    │  - Request Routing   │
                                    └──────────┬───────────┘
                                               │
                    ┌──────────────────────────┼──────────────────────────┐
                    │                          │                          │
         ┌──────────▼──────────┐    ┌─────────▼──────────┐    ┌─────────▼──────────┐
         │   Load Balancer     │    │   Load Balancer    │    │   Load Balancer    │
         │   (Auth Service)    │    │  (Event Service)   │    │ (Booking Service)  │
         └──────────┬──────────┘    └─────────┬──────────┘    └─────────┬──────────┘
                    │                         │                         │
    ┌───────────────┼───────────────┐         │         ┌───────────────┼───────────────┐
    │               │               │         │         │               │               │
┌───▼───┐       ┌───▼───┐       ┌───▼───┐ ┌───▼───┐ ┌───▼───┐       ┌───▼───┐       ┌───▼───┐
│Node 1 │       │Node 2 │       │Node N │ │Node 1 │ │Node 1 │       │Node 2 │       │Node N │
│(Auth) │       │(Auth) │       │(Auth) │ │(Event)│ │(Book) │       │(Book) │       │(Book) │
└───┬───┘       └───┬───┘       └───┬───┘ └───┬───┘ └───┬───┘       └───┬───┘       └───┬───┘
    │               │               │         │         │               │               │
    └───────────────┼───────────────┘         │         └───────────────┼───────────────┘
                    │                         │                         │
                    ▼                         ▼                         ▼
         ┌───────────────────┐     ┌───────────────────┐     ┌───────────────────┐
         │   Redis Cluster   │     │   Redis Cluster   │     │   Redis Cluster   │
         │ (Sessions/Cache)  │     │  (Event Cache)    │     │ (Seat Lock Cache) │
         └───────────────────┘     └───────────────────┘     └───────────────────┘
                    │                         │                         │
                    └─────────────────────────┼─────────────────────────┘
                                              │
                              ┌───────────────┼───────────────┐
                              │               │               │
                    ┌─────────▼─────────┐   ┌─▼─┐   ┌─────────▼─────────┐
                    │  Primary DB       │◄──│PgB│──►│    Replica DB     │
                    │  (Write)          │   │ool│   │    (Read)         │
                    └─────────┬─────────┘   └───┘   └───────────────────┘
                              │
                    ┌─────────▼─────────┐
                    │   Message Queue   │
                    │   (RabbitMQ/SQS)  │
                    └─────────┬─────────┘
                              │
    ┌─────────────────────────┼─────────────────────────┐
    │                         │                         │
┌───▼───────────┐   ┌─────────▼─────────┐   ┌──────────▼──────────┐
│ Email Worker  │   │ Notification     │   │ Analytics Worker    │
│               │   │ Worker           │   │                     │
└───────────────┘   └───────────────────┘   └─────────────────────┘
```

### Key Components

| Component | Technology | Purpose |
|-----------|------------|---------|
| API Gateway | Kong / AWS API Gateway | Routing, Rate limiting, Auth |
| Load Balancer | Nginx / AWS ALB | Traffic distribution |
| Application | Node.js + Express | Business logic |
| Cache | Redis Cluster | Session, Events, Seat locks |
| Database | PostgreSQL | Persistent storage |
| Message Queue | RabbitMQ / AWS SQS | Async processing |
| CDN | CloudFront / Cloudflare | Static assets, edge caching |

---

## 2. Database Design & Scaling

### Current Schema

```sql
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│      users       │     │      events      │     │      seats       │
├──────────────────┤     ├──────────────────┤     ├──────────────────┤
│ id (PK)          │     │ id (PK)          │     │ id (PK)          │
│ email (UNIQUE)   │     │ name             │     │ event_id (FK)    │
│ password_hash    │     │ event_type       │     │ seat_number      │
│ name             │     │ start_time       │     │ seat_category    │
│ role             │     │ total_seats      │     │ status           │
│ created_at       │     │ available_seats  │     │ locked_until     │
└──────────────────┘     │ price_per_seat   │     │ version          │
                         │ version          │     └──────────────────┘
                         └──────────────────┘
                                  │
                                  ▼
┌──────────────────┐     ┌──────────────────┐
│    bookings      │     │  booking_items   │
├──────────────────┤     ├──────────────────┤
│ id (PK)          │     │ id (PK)          │
│ user_id (FK)     │     │ booking_id (FK)  │
│ event_id (FK)    │     │ seat_id (FK)     │
│ total_seats      │     │ price            │
│ total_amount     │     └──────────────────┘
│ status           │
│ expires_at       │
└──────────────────┘
```

### Database Scaling Strategies

#### 2.1 Read Replicas
```
                    ┌─────────────────────┐
         Writes ──► │   Primary (Master)  │
                    └──────────┬──────────┘
                               │ Streaming Replication
            ┌──────────────────┼──────────────────┐
            │                  │                  │
            ▼                  ▼                  ▼
    ┌───────────────┐  ┌───────────────┐  ┌───────────────┐
    │   Replica 1   │  │   Replica 2   │  │   Replica 3   │
    │   (Reads)     │  │   (Reads)     │  │   (Reads)     │
    └───────────────┘  └───────────────┘  └───────────────┘
```

**Use cases for Read Replicas:**
- Event listing queries
- Booking history lookups
- Reporting and analytics
- Search functionality

#### 2.2 Horizontal Sharding

For a large-scale system, shard by `event_id` or date range:

```
Shard Key: event_id hash % number_of_shards

┌─────────────────────────────────────────────────────────────┐
│                     Shard Router                             │
│        (Determines which shard to query/write)               │
└─────────────────────────┬───────────────────────────────────┘
                          │
      ┌───────────────────┼───────────────────┐
      │                   │                   │
      ▼                   ▼                   ▼
┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│  Shard 0    │    │  Shard 1    │    │  Shard 2    │
│ Events 0-99 │    │Events 100-199│   │Events 200-299│
│ Bookings    │    │ Bookings    │    │ Bookings    │
└─────────────┘    └─────────────┘    └─────────────┘
```

#### 2.3 Partitioning Strategy

```sql
-- Partition bookings by date for efficient queries and cleanup
CREATE TABLE bookings (
    id UUID,
    event_id UUID,
    user_id UUID,
    created_at TIMESTAMP,
    ...
) PARTITION BY RANGE (created_at);

-- Monthly partitions
CREATE TABLE bookings_2026_01 PARTITION OF bookings
    FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');

CREATE TABLE bookings_2026_02 PARTITION OF bookings
    FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');
```

### Index Strategy

```sql
-- Critical indexes for booking performance
CREATE INDEX CONCURRENTLY idx_seats_event_available 
    ON seats(event_id) WHERE status = 'available';

CREATE INDEX CONCURRENTLY idx_bookings_pending_expires 
    ON bookings(expires_at) WHERE status = 'pending';

CREATE INDEX CONCURRENTLY idx_events_active_future 
    ON events(start_time) WHERE status = 'active' AND start_time > NOW();

-- Covering index for common queries
CREATE INDEX CONCURRENTLY idx_bookings_user_lookup 
    ON bookings(user_id, status) INCLUDE (event_id, total_amount);
```

---

## 3. Concurrency Control Mechanisms

### The Problem: Race Conditions in Booking

```
Timeline showing race condition without proper locking:

Time    User A                              User B
────────────────────────────────────────────────────────
T1      Check seat availability (YES)       
T2                                          Check seat availability (YES)
T3      Book seat                           
T4                                          Book seat (OVERBOOKING!)
```

### Solution 1: Pessimistic Locking (Current Implementation)

```javascript
// In BookingService.js
async createBooking(userId, eventId, seatIds) {
    return withTransaction(async (client) => {
        // 1. Lock the event row
        const event = await client.query(
            `SELECT * FROM events WHERE id = $1 FOR UPDATE`,
            [eventId]
        );

        // 2. Lock the requested seats - CRITICAL!
        const lockedSeats = await client.query(
            `SELECT * FROM seats 
             WHERE id = ANY($1) AND event_id = $2 AND status = 'available'
             FOR UPDATE`,  // Row-level lock prevents concurrent booking
            [seatIds, eventId]
        );

        // 3. Verify we locked all requested seats
        if (lockedSeats.rows.length !== seatIds.length) {
            throw new Error('Some seats are no longer available');
        }

        // 4. Update seats and create booking (lock released on commit)
        // ...
    });
}
```

### Solution 2: Distributed Locking with Redis

For microservices architecture, use Redis for distributed locks:

```javascript
const Redis = require('ioredis');
const Redlock = require('redlock');

const redis = new Redis.Cluster([...]);
const redlock = new Redlock([redis], {
    retryCount: 3,
    retryDelay: 200
});

async function bookWithDistributedLock(eventId, seatIds) {
    const lockKeys = seatIds.map(id => `seat:lock:${id}`);
    
    try {
        // Acquire distributed lock
        const lock = await redlock.lock(lockKeys, 5000); // 5 second TTL
        
        try {
            // Perform booking operation
            return await createBooking(eventId, seatIds);
        } finally {
            await lock.unlock();
        }
    } catch (error) {
        if (error.name === 'LockError') {
            throw new ConcurrencyError('Seats are being booked by another user');
        }
        throw error;
    }
}
```

### Solution 3: Optimistic Locking

```javascript
async updateSeatWithOptimisticLock(seatId, newStatus, expectedVersion) {
    const result = await client.query(
        `UPDATE seats 
         SET status = $1, version = version + 1
         WHERE id = $2 AND version = $3
         RETURNING *`,
        [newStatus, seatId, expectedVersion]
    );
    
    if (result.rowCount === 0) {
        throw new ConcurrencyError('Seat was modified by another transaction');
    }
    
    return result.rows[0];
}
```

### Comparison of Locking Strategies

| Strategy | Pros | Cons | Best For |
|----------|------|------|----------|
| Pessimistic (DB) | Strong consistency, simple | Can cause deadlocks, slower | Single DB, moderate traffic |
| Distributed (Redis) | Scalable, fast | Complexity, Redis dependency | Microservices, high traffic |
| Optimistic | No locks, fast reads | Retry on conflict | Read-heavy workloads |
| SKIP LOCKED | Non-blocking | May miss available seats | Very high concurrency |

---

## 4. Caching Strategy

### Multi-Layer Caching Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     Caching Layers                               │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  Layer 1: CDN/Edge Cache (Static content, API responses)        │
│                              │                                   │
│                              ▼                                   │
│  Layer 2: Application Cache (In-memory, node-cache)             │
│                              │                                   │
│                              ▼                                   │
│  Layer 3: Distributed Cache (Redis Cluster)                     │
│            ┌─────────────────┼─────────────────┐                │
│            │                 │                 │                │
│            ▼                 ▼                 ▼                │
│     ┌──────────┐      ┌──────────┐      ┌──────────┐           │
│     │ Sessions │      │  Events  │      │  Seats   │           │
│     │   TTL:   │      │   TTL:   │      │   TTL:   │           │
│     │   24h    │      │    5m    │      │   30s    │           │
│     └──────────┘      └──────────┘      └──────────┘           │
│                              │                                   │
│                              ▼                                   │
│  Layer 4: Database (PostgreSQL with query cache)                │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### Cache Implementation

```javascript
const Redis = require('ioredis');
const redis = new Redis.Cluster([...]);

class CacheService {
    // Event cache - longer TTL since events change infrequently
    async getEvent(eventId) {
        const cacheKey = `event:${eventId}`;
        
        // Try cache first
        const cached = await redis.get(cacheKey);
        if (cached) {
            return JSON.parse(cached);
        }
        
        // Fetch from DB
        const event = await EventRepository.findById(eventId);
        
        // Cache for 5 minutes
        await redis.setex(cacheKey, 300, JSON.stringify(event));
        
        return event;
    }
    
    // Available seats count - short TTL due to frequent changes
    async getAvailableSeats(eventId) {
        const cacheKey = `event:${eventId}:available`;
        
        const cached = await redis.get(cacheKey);
        if (cached) {
            return parseInt(cached);
        }
        
        // Fetch from DB
        const event = await EventRepository.findById(eventId);
        
        // Cache for 30 seconds only
        await redis.setex(cacheKey, 30, event.available_seats);
        
        return event.available_seats;
    }
    
    // Invalidate cache after booking
    async invalidateEventCache(eventId) {
        const keys = [
            `event:${eventId}`,
            `event:${eventId}:available`,
            `event:${eventId}:seats`
        ];
        await redis.del(keys);
    }
}
```

### Cache Invalidation Strategy

```javascript
// Event-driven cache invalidation
class BookingService {
    async confirmBooking(bookingId) {
        const booking = await withTransaction(async (client) => {
            // ... booking logic
        });
        
        // Invalidate caches
        await Promise.all([
            cacheService.invalidateEventCache(booking.event_id),
            eventEmitter.emit('booking:confirmed', booking)
        ]);
        
        return booking;
    }
}
```

---

## 5. Message Queue & Event-Driven Architecture

### Use Cases for Message Queues

```
┌─────────────────────────────────────────────────────────────────┐
│               Booking Created Event Flow                         │
└─────────────────────────────────────────────────────────────────┘

    Booking API ──►  Message Queue  ──┬──► Email Service
                     (RabbitMQ)       │    (Send confirmation)
                                      │
                                      ├──► SMS Service
                                      │    (Send OTP/notification)
                                      │
                                      ├──► Analytics Service
                                      │    (Track metrics)
                                      │
                                      └──► Inventory Service
                                           (Update real-time counts)
```

### Implementation

```javascript
// Message Producer
const amqp = require('amqplib');

class MessageQueue {
    constructor() {
        this.channel = null;
    }
    
    async connect() {
        const connection = await amqp.connect(process.env.RABBITMQ_URL);
        this.channel = await connection.createChannel();
        
        // Declare exchanges and queues
        await this.channel.assertExchange('booking_events', 'topic', { durable: true });
        await this.channel.assertQueue('email_queue', { durable: true });
        await this.channel.assertQueue('analytics_queue', { durable: true });
    }
    
    async publishBookingEvent(eventType, data) {
        const message = JSON.stringify({
            type: eventType,
            data,
            timestamp: new Date().toISOString()
        });
        
        this.channel.publish(
            'booking_events',
            eventType,
            Buffer.from(message),
            { persistent: true }
        );
    }
}

// Usage in BookingService
async confirmBooking(bookingId) {
    const booking = await this.processConfirmation(bookingId);
    
    // Fire and forget - async notification
    messageQueue.publishBookingEvent('booking.confirmed', {
        bookingId: booking.id,
        userId: booking.user_id,
        eventId: booking.event_id,
        amount: booking.total_amount
    });
    
    return booking;
}
```

### Email Worker

```javascript
// workers/emailWorker.js
const amqp = require('amqplib');
const nodemailer = require('nodemailer');

async function startEmailWorker() {
    const connection = await amqp.connect(process.env.RABBITMQ_URL);
    const channel = await connection.createChannel();
    
    await channel.assertQueue('email_queue', { durable: true });
    channel.prefetch(10); // Process 10 at a time
    
    channel.consume('email_queue', async (msg) => {
        try {
            const { type, data } = JSON.parse(msg.content.toString());
            
            if (type === 'booking.confirmed') {
                await sendBookingConfirmation(data);
            }
            
            channel.ack(msg);
        } catch (error) {
            // Retry or dead letter
            channel.nack(msg, false, false);
        }
    });
}
```

---

## 6. API Gateway & Load Balancing

### API Gateway Configuration (Kong)

```yaml
# kong.yml
services:
  - name: booking-service
    url: http://booking-service:3000
    routes:
      - name: booking-routes
        paths:
          - /api/bookings
        methods:
          - GET
          - POST

plugins:
  # Rate limiting
  - name: rate-limiting
    config:
      minute: 100
      policy: redis
      redis_host: redis-cluster
  
  # JWT Authentication
  - name: jwt
    config:
      key_claim_name: iss
  
  # Request transformation
  - name: request-transformer
    config:
      add:
        headers:
          - X-Request-ID:$(uuid())
  
  # Circuit breaker
  - name: circuit-breaker
    config:
      timeout: 5000
      half_open_timeout: 30000
```

### Load Balancer Configuration (Nginx)

```nginx
upstream booking_servers {
    least_conn;  # Least connections algorithm
    
    server booking-1:3000 weight=5;
    server booking-2:3000 weight=5;
    server booking-3:3000 weight=5;
    
    keepalive 32;
}

server {
    listen 80;
    
    location /api {
        proxy_pass http://booking_servers;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Request-ID $request_id;
        
        # Timeouts
        proxy_connect_timeout 5s;
        proxy_read_timeout 30s;
        
        # Retry on failure
        proxy_next_upstream error timeout http_502 http_503;
    }
}
```

---

## 7. Monitoring & Observability

### Metrics to Monitor

```javascript
// Prometheus metrics
const promClient = require('prom-client');

// Booking metrics
const bookingCounter = new promClient.Counter({
    name: 'bookings_total',
    help: 'Total number of bookings',
    labelNames: ['status', 'event_type']
});

const bookingDuration = new promClient.Histogram({
    name: 'booking_duration_seconds',
    help: 'Time taken to process booking',
    labelNames: ['status'],
    buckets: [0.1, 0.5, 1, 2, 5]
});

// Database metrics
const dbConnectionGauge = new promClient.Gauge({
    name: 'db_connections_active',
    help: 'Number of active database connections'
});

// Usage in BookingService
async createBooking(...) {
    const timer = bookingDuration.startTimer();
    try {
        const booking = await this.processBooking(...);
        bookingCounter.inc({ status: 'success', event_type: booking.event_type });
        return booking;
    } catch (error) {
        bookingCounter.inc({ status: 'failed', event_type: 'unknown' });
        throw error;
    } finally {
        timer({ status: error ? 'failed' : 'success' });
    }
}
```

### Alerting Rules

```yaml
# prometheus-alerts.yml
groups:
  - name: booking-alerts
    rules:
      - alert: HighBookingFailureRate
        expr: rate(bookings_total{status="failed"}[5m]) > 0.1
        for: 2m
        labels:
          severity: critical
        annotations:
          summary: High booking failure rate detected
          
      - alert: DatabaseConnectionExhausted
        expr: db_connections_active > 80
        for: 1m
        labels:
          severity: warning
          
      - alert: SlowBookingResponse
        expr: histogram_quantile(0.95, booking_duration_seconds) > 5
        for: 5m
        labels:
          severity: warning
```

### Logging Strategy

```javascript
// Structured logging for easy querying
logger.info('Booking created', {
    bookingId: booking.id,
    userId: booking.user_id,
    eventId: booking.event_id,
    seats: booking.total_seats,
    amount: booking.total_amount,
    duration: endTime - startTime,
    traceId: req.headers['x-trace-id']
});
```

---

## 8. Disaster Recovery & High Availability

### Database HA Setup

```
┌─────────────────────────────────────────────────────────────────┐
│                  PostgreSQL HA Architecture                      │
└─────────────────────────────────────────────────────────────────┘

                    ┌───────────────────┐
                    │    HAProxy/       │
                    │    PgBouncer      │
                    │  (Connection Pool)│
                    └─────────┬─────────┘
                              │
        ┌─────────────────────┼─────────────────────┐
        │                     │                     │
        ▼                     ▼                     ▼
┌───────────────┐     ┌───────────────┐     ┌───────────────┐
│   Primary     │────►│   Sync        │────►│   Async       │
│   (Writes)    │     │   Standby     │     │   Standby     │
│               │     │   (Same AZ)   │     │   (Diff AZ)   │
└───────────────┘     └───────────────┘     └───────────────┘
        │
        ▼
┌───────────────────────────────────────────────────────────────┐
│  Automated Failover with Patroni or AWS RDS Multi-AZ          │
│  - Automatic primary selection                                 │
│  - Zero data loss with synchronous replication                │
│  - RPO: 0, RTO: < 30 seconds                                  │
└───────────────────────────────────────────────────────────────┘
```

### Backup Strategy

```bash
# Continuous archiving with WAL
archive_mode = on
archive_command = 'aws s3 cp %p s3://booking-backups/wal/%f'

# Daily full backups
pg_basebackup -D /backup -Ft -z -X stream
aws s3 sync /backup s3://booking-backups/daily/$(date +%Y-%m-%d)/
```

### Multi-Region Setup

```
         US-East                              EU-West
    ┌─────────────────┐                  ┌─────────────────┐
    │   Primary DB    │◄─── async ───────│   Replica DB    │
    │   (Writes)      │    replication   │   (Reads)       │
    └─────────────────┘                  └─────────────────┘
            │                                     │
            ▼                                     ▼
    ┌─────────────────┐                  ┌─────────────────┐
    │  App Servers    │                  │  App Servers    │
    │  (Full access)  │                  │  (Read-only)    │
    └─────────────────┘                  └─────────────────┘
```

---

## 9. Security Considerations

### API Security Checklist

- [x] JWT token authentication with short expiry
- [x] Rate limiting per user and IP
- [x] Input validation using express-validator
- [x] SQL injection prevention (parameterized queries)
- [x] XSS protection (Helmet.js)
- [x] CORS configuration
- [x] HTTPS enforcement

### Additional Security Measures

```javascript
// Secure headers
app.use(helmet({
    contentSecurityPolicy: true,
    hsts: { maxAge: 31536000, includeSubDomains: true },
    noSniff: true,
    frameguard: { action: 'deny' }
}));

// Request signing for sensitive operations
const crypto = require('crypto');

function verifyRequestSignature(req) {
    const timestamp = req.headers['x-timestamp'];
    const signature = req.headers['x-signature'];
    const payload = JSON.stringify(req.body);
    
    // Reject old requests (replay attack prevention)
    if (Date.now() - parseInt(timestamp) > 300000) {
        throw new Error('Request expired');
    }
    
    const expectedSig = crypto
        .createHmac('sha256', process.env.API_SECRET)
        .update(`${timestamp}:${payload}`)
        .digest('hex');
    
    if (signature !== expectedSig) {
        throw new Error('Invalid signature');
    }
}
```

---

## 10. Cost Optimization

### Resource Sizing Recommendations

| Traffic Level | Users/Day | Database | Cache | App Servers | Est. Monthly Cost |
|--------------|-----------|----------|-------|-------------|-------------------|
| Small | < 10K | db.t3.medium | r6g.medium | 2x t3.small | ~$200 |
| Medium | 10K-100K | db.r6g.large | r6g.large | 4x t3.medium | ~$800 |
| Large | 100K-1M | db.r6g.xlarge | r6g.xlarge x 3 | 8x m6i.large | ~$3,000 |
| Enterprise | > 1M | db.r6g.2xlarge (Multi-AZ) | Cluster | Auto-scaling | ~$10,000+ |

### Auto-scaling Configuration

```javascript
// AWS Auto Scaling Policy
{
    "PolicyName": "booking-scale-out",
    "Cooldown": 300,
    "ScalingAdjustment": 2,
    "AdjustmentType": "ChangeInCapacity",
    "MetricAggregationType": "Average",
    "TargetTrackingConfiguration": {
        "TargetValue": 70,
        "PredefinedMetricSpecification": {
            "PredefinedMetricType": "ASGAverageCPUUtilization"
        }
    }
}
```

---

## Summary

This ticket booking system is designed with scalability, reliability, and performance in mind:

1. **Concurrency**: Uses PostgreSQL transactions with row-level locking to prevent overbooking
2. **Scalability**: Supports horizontal scaling through read replicas, sharding, and microservices
3. **Performance**: Multi-layer caching reduces database load
4. **Reliability**: Event-driven architecture decouples critical operations
5. **Observability**: Comprehensive logging and metrics for monitoring
6. **Security**: Defense in depth with multiple security layers
7. **Cost**: Right-sized resources with auto-scaling for optimal cost

The architecture can be incrementally upgraded as traffic grows, starting with the current monolithic design and evolving to microservices as needed.
