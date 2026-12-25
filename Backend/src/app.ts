import 'dotenv/config';
import express from 'express';
import cors from 'cors';

import routes from './routes/index';

const app = express();

const allowedOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin: allowedOrigins.length ? allowedOrigins : true,
}));
app.use(express.json());
app.use('/api', routes);
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'sphereai-backend' });
});

export default app;