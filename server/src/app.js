import { requestDiagnostics } from './middleware/requestDiagnostics.js';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { errorHandler } from './middleware/errorHandler.js';
import { rateLimiter } from './middleware/rateLimiter.js';
import optimizeRoutes from './routes/optimize.js';
import scoreRoutes from './routes/score.js';
import compareRoutes from './routes/compare.js';
import convertRoutes from './routes/convert.js';
import chainRoutes from './routes/chain.js';

dotenv.config();

const app = express();
if (!process.env.GEMINI_API_KEY?.trim()) console.warn('GEMINI_API_KEY is missing. AI requests are unavailable.');
app.set('trust proxy', process.env.RENDER === 'true' ? 1 : false);
const PORT = process.env.PORT || 3002;

// ── Middleware ──────────────────────────────────────────────
const corsOptions = process.env.NODE_ENV === 'production' && process.env.CORS_ORIGIN
  ? { origin: process.env.CORS_ORIGIN.split(','), credentials: true }
  : {};  // Allow all origins in development
app.use(cors(corsOptions));
app.use('/api', requestDiagnostics);
app.use(express.json({ limit: '10mb' }));
app.use(rateLimiter);

// ── Routes ─────────────────────────────────────────────────
app.use('/api/optimize', optimizeRoutes);
app.use('/api/score', scoreRoutes);
app.use('/api/compare', compareRoutes);
app.use('/api/convert', convertRoutes);
app.use('/api/chain', chainRoutes);

// ── Health Check ───────────────────────────────────────────
app.get('/', (_req, res) => {
  res.json({ status: 'ok', service: 'PromptForge API'});
});

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    version: '1.0.0',
  });
});

// ── Error Handler (must be last) ───────────────────────────
app.use(errorHandler);

// ── Start Server ───────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n⚡ PromptForge API running on http://localhost:${PORT}`);
  console.log(`   Health: http://localhost:${PORT}/api/health\n`);
});

export default app;
