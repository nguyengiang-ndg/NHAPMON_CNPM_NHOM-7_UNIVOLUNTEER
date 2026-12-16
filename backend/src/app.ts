import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import type { SqliteDatabase } from './db/database';
import { createAuthenticateMiddleware, errorHandler } from './middlewares/auth.middleware';
import { createAuthUserRouter } from './routes/auth.routes';
import { createActivityRouter } from './routes/activity.routes';
import { createRegistrationProofRouter } from './routes/registrationProof.routes';
import { createAdminReportRouter } from './routes/adminReport.routes';
import { createUploadRouter } from './routes/upload.routes';
import { createSemesterRouter } from './routes/semester.routes';
const DEFAULT_CORS_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173'];

function resolveCorsOrigins(): string[] {
  const raw = process.env.CORS_ORIGINS;
  if (!raw || !raw.trim()) {
    return DEFAULT_CORS_ORIGINS;
  }
  return raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

export function createApp(db: SqliteDatabase) {
  const app = express();

    const allowedOrigins = resolveCorsOrigins();
  app.use(
    cors({
      origin(origin, callback) {
        // Không có Origin: curl, gọi nội bộ hoặc cùng nguồn gốc
        if (!origin) {
          callback(null, true);
          return;
        }
        callback(null, allowedOrigins.includes(origin));
      },
      credentials: false,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      maxAge: 600
    })
  );

  app.use(express.json({ limit: '5mb' }));

  const uploadsDir = path.resolve(__dirname, '../uploads');
  if (fs.existsSync(uploadsDir)) {
    app.use('/uploads', express.static(uploadsDir));
  }

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'UniVolunteer API' });
  });

  const authenticate = createAuthenticateMiddleware(db);

  app.use('/api/uploads', createUploadRouter(authenticate));
  app.use('/api', createAuthUserRouter(db, authenticate));
  app.use('/api', createActivityRouter(db, authenticate));
  app.use('/api', createRegistrationProofRouter(db, authenticate));
  app.use('/api', createAdminReportRouter(db, authenticate));
app.use('/api', createSemesterRouter(db, authenticate));
  const frontendDistDir = path.resolve(__dirname, '../../frontend/dist');
  if (process.env.VERCEL !== '1' && fs.existsSync(frontendDistDir)) {
    app.use(express.static(frontendDistDir));
    app.get(/^(?!\/api|\/uploads).*/, (_req, res) => {
      res.sendFile(path.join(frontendDistDir, 'index.html'));
    });
  }

  app.use(errorHandler);

  return app;
}
