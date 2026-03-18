import bcrypt from 'bcryptjs';
import prisma from './prisma';
import logger from '../utils/logger';

/**
 * Database Seeder
 * Creates initial data for testing and development using Prisma
 */
const seedData = async (): Promise<void> => {
  logger.info('Starting database seeding...');

  try {
    // Create admin user
    const adminPasswordHash = await bcrypt.hash('admin123', 10);
    const admin = await prisma.user.upsert({
      where: { email: 'admin@booking.com' },
      update: { name: 'System Admin' },
      create: {
        email: 'admin@booking.com',
        passwordHash: adminPasswordHash,
        name: 'System Admin',
        role: 'admin',
      },
    });

    logger.info('Admin user created/updated', { email: 'admin@booking.com' });

    // Create test users
    const userPasswordHash = await bcrypt.hash('user123', 10);
    const testUsers = [
      { email: 'john@example.com', name: 'John Doe' },
      { email: 'jane@example.com', name: 'Jane Smith' },
      { email: 'bob@example.com', name: 'Bob Wilson' },
    ];

    for (const { email, name } of testUsers) {
      await prisma.user.upsert({
        where: { email },
        update: {},
        create: {
          email,
          passwordHash: userPasswordHash,
          name,
          role: 'user',
        },
      });
    }
    logger.info('Test users created');

    // Create sample events
    const events = [
      {
        name: 'Avengers: Endgame - IMAX',
        description: 'Marvel cinematic experience in IMAX format',
        eventType: 'show' as const,
        venue: 'PVR Cinemas - Phoenix Mall',
        startTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
        endTime: new Date(Date.now() + 24 * 60 * 60 * 1000 + 3 * 60 * 60 * 1000),
        totalSeats: 40,
        pricePerSeat: 350.0,
      },
      {
        name: 'Delhi to Mumbai Express',
        description: 'Luxury AC bus service with entertainment system',
        eventType: 'bus_trip' as const,
        venue: 'Kashmere Gate ISBT',
        startTime: new Date(Date.now() + 48 * 60 * 60 * 1000),
        endTime: new Date(Date.now() + 48 * 60 * 60 * 1000 + 14 * 60 * 60 * 1000),
        totalSeats: 36,
        pricePerSeat: 1200.0,
      },
      {
        name: 'Dr. Sarah Johnson - Cardiologist',
        description: 'Consultation with senior cardiologist',
        eventType: 'doctor_appointment' as const,
        venue: 'Apollo Hospital - Cardiac Wing',
        startTime: new Date(Date.now() + 72 * 60 * 60 * 1000),
        endTime: new Date(Date.now() + 72 * 60 * 60 * 1000 + 8 * 60 * 60 * 1000),
        totalSeats: 20,
        pricePerSeat: 500.0,
      },
      {
        name: 'Classical Music Concert',
        description: 'Evening of classical Indian music',
        eventType: 'show' as const,
        venue: 'National Centre for Performing Arts',
        startTime: new Date(Date.now() + 96 * 60 * 60 * 1000),
        endTime: new Date(Date.now() + 96 * 60 * 60 * 1000 + 4 * 60 * 60 * 1000),
        totalSeats: 100,
        pricePerSeat: 800.0,
      },
    ];

    for (const eventData of events) {
      // Check if event already exists
      const existingEvent = await prisma.event.findFirst({
        where: { name: eventData.name },
      });

      if (!existingEvent) {
        // Create event
        const event = await prisma.event.create({
          data: {
            name: eventData.name,
            description: eventData.description,
            eventType: eventData.eventType,
            venue: eventData.venue,
            startTime: eventData.startTime,
            endTime: eventData.endTime,
            totalSeats: eventData.totalSeats,
            availableSeats: eventData.totalSeats,
            pricePerSeat: eventData.pricePerSeat,
            createdBy: admin.id,
          },
        });

        // Create seats for the event
        const seatPrefix =
          eventData.eventType === 'show' ? 'S' : eventData.eventType === 'bus_trip' ? 'B' : 'A';
        const seatsPerRow = eventData.eventType === 'show' ? 10 : eventData.eventType === 'bus_trip' ? 4 : 5;

        const seatsToCreate = [];
        for (let i = 1; i <= eventData.totalSeats; i++) {
          const row = String.fromCharCode(65 + Math.floor((i - 1) / seatsPerRow));
          const seatNum = ((i - 1) % seatsPerRow) + 1;
          const seatNumber = `${seatPrefix}${row}${seatNum}`;
          const category =
            i <= Math.floor(eventData.totalSeats * 0.2)
              ? 'vip'
              : i <= Math.floor(eventData.totalSeats * 0.5)
              ? 'premium'
              : 'standard';

          seatsToCreate.push({
            eventId: event.id,
            seatNumber,
            seatRow: row,
            seatCategory: category as 'standard' | 'premium' | 'vip',
            status: 'available' as const,
          });
        }

        await prisma.seat.createMany({
          data: seatsToCreate,
        });

        logger.info(`Created event: ${eventData.name} with ${eventData.totalSeats} seats`);
      } else {
        logger.info(`Event already exists: ${eventData.name}`);
      }
    }

    logger.info('Database seeding completed successfully');
  } catch (error) {
    const err = error as Error;
    logger.error('Seeding failed', { error: err.message, stack: err.stack });
    throw error;
  } finally {
    await prisma.$disconnect();
  }
};

// Run seeder if this file is executed directly
if (require.main === module) {
  seedData()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

export { seedData };
