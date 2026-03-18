import cron from 'node-cron';
import bookingService from '../services/BookingService';
import logger from '../utils/logger';
import config from '../config';

/**
 * Booking Cleanup Job
 * Processes expired bookings and releases their seats
 */

let isRunning = false;

/**
 * Process expired bookings
 */
const processExpiredBookings = async (): Promise<void> => {
  if (isRunning) {
    logger.warn('Booking cleanup job already running, skipping...');
    return;
  }

  isRunning = true;
  logger.info('Starting booking cleanup job...');

  try {
    const processedCount = await bookingService.processExpiredBookings();
    if (processedCount > 0) {
      logger.info(`Booking cleanup completed: ${processedCount} expired bookings processed`);
    }
  } catch (error) {
    logger.error('Booking cleanup job failed:', error);
  } finally {
    isRunning = false;
  }
};

/**
 * Schedule the cleanup job
 * Runs every minute by default
 */
export const scheduleCleanupJob = (): cron.ScheduledTask => {
  const cronExpression = '* * * * *'; // Every minute

  const task = cron.schedule(cronExpression, processExpiredBookings, {
    scheduled: true,
    timezone: 'UTC',
  });

  logger.info('Booking cleanup job scheduled');
  return task;
};

/**
 * Run cleanup job immediately (for testing)
 */
export const runCleanupNow = processExpiredBookings;

export default { scheduleCleanupJob, runCleanupNow };
