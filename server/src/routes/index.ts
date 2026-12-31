import { Router, type Request, type Response } from 'express';
import authRouter from './auth.routes.js';

const apiRouter = Router();

apiRouter.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    message: 'SyncFlow API is running',
    timestamp: new Date().toISOString(),
  });
});

apiRouter.use('/auth', authRouter);

export default apiRouter;
