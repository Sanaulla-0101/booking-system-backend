import prisma from '../database/prisma';
import { User, UserRole } from '@prisma/client';
import { PaginatedResult, UserSafe } from '../types';

interface UserQueryOptions {
  page?: number;
  limit?: number;
  role?: UserRole | null;
}

interface CreateUserDTO {
  email: string;
  passwordHash: string;
  name: string;
  role?: UserRole;
}

/**
 * User Repository
 * Handles all database operations for users using Prisma
 */
class UserRepository {
  /**
   * Find user by ID
   */
  async findById(id: string): Promise<User | null> {
    return prisma.user.findUnique({
      where: { id },
    });
  }

  /**
   * Find user by email
   */
  async findByEmail(email: string): Promise<User | null> {
    return prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });
  }

  /**
   * Create a new user
   */
  async createUser(userData: CreateUserDTO): Promise<UserSafe> {
    const user = await prisma.user.create({
      data: {
        email: userData.email.toLowerCase(),
        passwordHash: userData.passwordHash,
        name: userData.name,
        role: userData.role || 'user',
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return user as unknown as UserSafe;
  }

  /**
   * Update user role
   */
  async updateRole(userId: string, role: UserRole): Promise<UserSafe | null> {
    try {
      const user = await prisma.user.update({
        where: { id: userId },
        data: { role },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
        },
      });
      return user as unknown as UserSafe;
    } catch {
      return null;
    }
  }

  /**
   * Get user without password hash
   */
  async findByIdSafe(id: string): Promise<UserSafe | null> {
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return user as unknown as UserSafe;
  }

  /**
   * Find all users with pagination (excludes password)
   */
  async findAllSafe({ page = 1, limit = 20, role = null }: UserQueryOptions = {}): Promise<PaginatedResult<UserSafe>> {
    const skip = (page - 1) * limit;
    const where = role ? { role } : {};

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.user.count({ where }),
    ]);

    return {
      data: users as unknown as UserSafe[],
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}

export default new UserRepository();
