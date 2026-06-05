import csrf from 'csurf';
import { Request, Response, NextFunction } from 'express';

// CSRF protection for state-changing operations
export const csrfProtection = csrf({
  cookie: false, // Use session-based CSRF tokens
});

// Middleware to provide CSRF token to client
export const provideCsrfToken = (req: Request, res: Response, next: NextFunction) => {
  res.locals.csrfToken = req.csrfToken?.();
  next();
};

// Error handler for CSRF validation failures
export const csrfErrorHandler = (err: any, req: Request, res: Response, next: NextFunction) => {
  if (err.code === 'EBADCSRFTOKEN') {
    return res.status(403).json({
      error: true,
      message: 'Token de seguridad inválido. Por favor, recargá la página.'
    });
  }
  next(err);
};
