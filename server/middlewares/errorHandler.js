/**
 * Classe d'erreur applicative personnalisée pour renvoyer des codes HTTP propres.
 */
export class AppError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
  }
}

/**
 * Middleware 404 pour les routes API inexistantes.
 */
export function notFoundHandler(req, res, next) {
  next(new AppError(`Route introuvable : ${req.method} ${req.originalUrl}`, 404));
}

/**
 * Middleware global de gestion des erreurs Express.
 * Évite d'exposer les stack traces sensibles en production.
 */
export function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Erreur interne du serveur';

  if (err.code === 'LIMIT_FILE_SIZE') {
    statusCode = 400;
    message = 'Le fichier dépasse la taille maximale autorisée (3 Mo).';
  }

  const response = {
    success: false,
    message,
  };

  if (process.env.NODE_ENV !== 'production' && err.stack) {
    response.stack = err.stack;
  }

  res.status(statusCode).json(response);
}
