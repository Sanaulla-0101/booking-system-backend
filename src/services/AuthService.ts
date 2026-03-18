import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import config from '../config';
import userRepository from '../repositories/UserRepository';
import { User, UserRole } from '@prisma/client';
import { UnauthorizedError, ConflictError } from '../utils/errors';
import logger from '../utils/logger';

interface UserSafe {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt?: Date;
  updatedAt?: Date;
}

interface JWTPayload {
  userId: string;
  email: string;
  role: UserRole;
  iat?: number;
  exp?: number;
}

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

interface RegisterDTO {
  email: string;
  password: string;
  name: string;
  role?: UserRole;
}

interface LoginDTO {
  email: string;
  password: string;
}

interface AuthResponse {
  user: UserSafe;
  tokens: AuthTokens;
}

/**
 * Authentication Service
 * Handles user registration, login, and token management
 */
class AuthService {
  private readonly SALT_ROUNDS = 12;

  /**
   * Register a new user
   */
  async register(userData: RegisterDTO): Promise<AuthResponse> {
    const { email, password, name, role } = userData;

    // Check if user exists
    const existingUser = await userRepository.findByEmail(email);
    if (existingUser) {
      throw new ConflictError('User with this email already exists');
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, this.SALT_ROUNDS);

    // Create user
    const user = await userRepository.createUser({
      email,
      passwordHash,
      name,
      role: role || 'user',
    });

    logger.info(`New user registered: ${user.email}`);

    // Generate tokens
    const tokens = this.generateTokens(user);

    return { user, tokens };
  }

  /**
   * Login user
   */
  async login(credentials: LoginDTO): Promise<AuthResponse> {
    const { email, password } = credentials;

    // Find user
    const user = await userRepository.findByEmail(email);
    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    // Verify password
    const isValidPassword = await bcrypt.compare(password, user.passwordHash);
    if (!isValidPassword) {
      throw new UnauthorizedError('Invalid email or password');
    }

    logger.info(`User logged in: ${user.email}`);

    // Generate tokens
    const tokens = this.generateTokens(user);

    // Return user without password
    const userSafe: UserSafe = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };

    return { user: userSafe, tokens };
  }

  /**
   * Refresh access token
   */
  async refreshToken(refreshToken: string): Promise<AuthTokens> {
    try {
      const payload = jwt.verify(refreshToken, config.jwt.refreshSecret) as JWTPayload;

      // Verify user still exists
      const user = await userRepository.findByIdSafe(payload.userId);
      if (!user) {
        throw new UnauthorizedError('User not found');
      }

      return this.generateTokens(user);
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        throw new UnauthorizedError('Invalid refresh token');
      }
      throw error;
    }
  }

  /**
   * Verify access token
   */
  verifyAccessToken(token: string): JWTPayload {
    try {
      return jwt.verify(token, config.jwt.secret) as JWTPayload;
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        throw new UnauthorizedError('Token expired');
      }
      throw new UnauthorizedError('Invalid token');
    }
  }

  /**
   * Get user profile
   */
  async getProfile(userId: string): Promise<UserSafe | null> {
    return userRepository.findByIdSafe(userId);
  }

  /**
   * Generate access and refresh tokens
   */
  private generateTokens(user: UserSafe | User): AuthTokens {
    const payload: Omit<JWTPayload, 'iat' | 'exp'> = {
      userId: user.id,
      email: user.email,
      role: user.role,
    };

    const accessToken = jwt.sign(payload, config.jwt.secret, {
      expiresIn: config.jwt.expiresIn as jwt.SignOptions['expiresIn'],
    });
    const refreshToken = jwt.sign(payload, config.jwt.refreshSecret, {
      expiresIn: config.jwt.refreshExpiresIn as jwt.SignOptions['expiresIn'],
    });

    return {
      accessToken,
      refreshToken,
      expiresIn: config.jwt.expiresIn,
    };
  }
}

export default new AuthService();
