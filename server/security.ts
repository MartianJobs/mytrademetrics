import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';

export interface RateLimitConfig {
  windowMs: number;
  max: number;
  message: string;
}

/**
 * Configures Helmet HTTP security headers with a Content Security Policy
 * compatible with the React/Vite frontend, Google Fonts, pdfjs-dist worker,
 * blob downloads, and AI Studio preview iframes (when DISABLE_HMR=true).
 */
export function createHelmetMiddleware(): RequestHandler {
  const isProd = process.env.NODE_ENV === 'production';
  const isPreviewIframe = process.env.DISABLE_HMR === 'true';

  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: isProd
          ? ["'self'"]
          : ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        workerSrc: ["'self'", 'blob:'],
        connectSrc: isProd ? ["'self'"] : ["'self'", 'ws:', 'wss:'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: isPreviewIframe
          ? [
              "'self'",
              'https://aistudio.google.com',
              'https://*.googleusercontent.com',
              'https://*.google.com',
            ]
          : ["'self'"],
        upgradeInsecureRequests: null,
      },
    },
    frameguard: isPreviewIframe ? false : { action: 'sameorigin' },
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    strictTransportSecurity: isProd
      ? { maxAge: 15552000, includeSubDomains: true }
      : false,
  });
}

/**
 * Creates an application-level Express rate limiter returning consistent JSON errors.
 */
export function createApiRateLimiter(config: RateLimitConfig): RequestHandler {
  return rateLimit({
    windowMs: config.windowMs,
    limit: config.max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({ error: config.message });
    },
  });
}
