import { Request, Response } from 'express';
import authService from '../services/AuthService';
import { AuthenticatedRequest } from '../types';

/**
 * Auth Controller
 * Handles authentication related HTTP requests
 */

/**
 * Register a new user
 * POST /api/auth/register
 */
export const register = async (req: Request, res: Response): Promise<void> => {
  const { email, password, name } = req.body;

  const result = await authService.register({ email, password, name });

  res.status(201).json({
    success: true,
    message: 'User registered successfully',
    data: result,
  });
};

/**
 * Login user
 * POST /api/auth/login
 */
export const login = async (req: Request, res: Response): Promise<void> => {
  const { email, password } = req.body;

  const result = await authService.login({ email, password });

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: result,
  });
};

/**
 * Refresh access token
 * POST /api/auth/refresh
 */
export const refreshToken = async (req: Request, res: Response): Promise<void> => {
  const { refreshToken } = req.body;

  const tokens = await authService.refreshToken(refreshToken);

  res.status(200).json({
    success: true,
    message: 'Token refreshed successfully',
    data: { tokens },
  });
};

/**
 * Get current user profile
 * GET /api/auth/profile
 */
export const getProfile = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;

  const user = await authService.getProfile(userId);

  res.status(200).json({
    success: true,
    data: { user },
  });
};
