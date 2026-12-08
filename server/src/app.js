import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { authRouter } from './routes/auth.js';
import { animeRouter } from './routes/anime.js';
import { listRouter } from './routes/list.js';
import { newsRouter } from './routes/news.js';
import { usersRouter } from './routes/users.js';
import { friendsRouter } from './routes/friends.js';
import { recommendationsRouter } from './routes/recommendations.js';
import { accountRouter } from './routes/account.js';
import { shareLinksRouter } from './routes/shareLinks.js';
import { publicRouter } from './routes/public.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import { language } from './middleware/language.js';
import { clientIp } from './middleware/clientIp.js';

export const app = express();

// En producción el backend queda detrás del proxy de Netlify/Render.
if (config.isProduction) app.set('trust proxy', config.trustProxy);

// CORS solo hace falta en desarrollo si el front no usa el proxy de Vite.
app.use(clientIp); // antes de cualquier limitador (C-14)
app.use(cors({ origin: config.clientOrigin, credentials: true }));
app.use(language); // antes de leer el cuerpo: sus errores también salen traducidos
app.use(express.json({ limit: '20kb' }));
app.use(cookieParser());

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.use('/api/auth', authRouter);
app.use('/api/anime', animeRouter);
app.use('/api/me/list', listRouter);
app.use('/api/me/recommendations', recommendationsRouter);
app.use('/api/news', newsRouter);
app.use('/api/users', usersRouter);
app.use('/api/friends', friendsRouter);
app.use('/api/me/share-links', shareLinksRouter);
app.use('/api/me', accountRouter);
app.use('/api/public', publicRouter);

app.use(notFound);
app.use(errorHandler);
