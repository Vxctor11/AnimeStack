import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { authRouter } from './routes/auth.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

export const app = express();

// En producción el backend queda detrás del proxy de Netlify/Render.
if (config.isProduction) app.set('trust proxy', 1);

// CORS solo hace falta en desarrollo si el front no usa el proxy de Vite.
app.use(cors({ origin: config.clientOrigin, credentials: true }));
app.use(express.json({ limit: '20kb' }));
app.use(cookieParser());

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.use('/api/auth', authRouter);

app.use(notFound);
app.use(errorHandler);
