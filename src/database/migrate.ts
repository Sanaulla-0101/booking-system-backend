import { exec } from 'child_process';
import { promisify } from 'util';
import logger from '../utils/logger';

const execAsync = promisify(exec);

/**
 * Database Migration Script
 * 
 * Runs Prisma migrations to create/update database schema.
 * For development: npx prisma migrate dev
 * For production: npx prisma migrate deploy
 */
const runMigrations = async (): Promise<void> => {
  const isProduction = process.env.NODE_ENV === 'production';
  const migrateCommand = isProduction 
    ? 'npx prisma migrate deploy' 
    : 'npx prisma migrate dev --name init';

  logger.info('Starting database migrations...');
  logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
  logger.info(`Running command: ${migrateCommand}`);

  try {
    const { stdout, stderr } = await execAsync(migrateCommand);
    
    if (stdout) {
      logger.info('Migration output:', { output: stdout });
    }
    
    if (stderr) {
      logger.warn('Migration warnings:', { warnings: stderr });
    }

    logger.info('Database migrations completed successfully');
  } catch (error) {
    const err = error as Error & { stdout?: string; stderr?: string };
    logger.error('Migration failed', { 
      error: err.message, 
      stdout: err.stdout,
      stderr: err.stderr 
    });
    throw error;
  }
};

/**
 * Push schema to database without creating migrations
 * Useful for prototyping and development
 */
const pushSchema = async (): Promise<void> => {
  logger.info('Pushing schema to database...');

  try {
    const { stdout, stderr } = await execAsync('npx prisma db push');
    
    if (stdout) {
      logger.info('Push output:', { output: stdout });
    }
    
    if (stderr) {
      logger.warn('Push warnings:', { warnings: stderr });
    }

    logger.info('Schema push completed successfully');
  } catch (error) {
    const err = error as Error & { stdout?: string; stderr?: string };
    logger.error('Schema push failed', { 
      error: err.message, 
      stdout: err.stdout,
      stderr: err.stderr 
    });
    throw error;
  }
};

// Run migrations if this file is executed directly
if (require.main === module) {
  const command = process.argv[2];
  
  if (command === 'push') {
    pushSchema()
      .then(() => process.exit(0))
      .catch(() => process.exit(1));
  } else {
    runMigrations()
      .then(() => process.exit(0))
      .catch(() => process.exit(1));
  }
}

export { runMigrations, pushSchema };
