import { Router, type Request, type Response } from 'express';
import { boardActivityRouter, workspaceActivityRouter } from './activity.routes.js';
import authRouter from './auth.routes.js';
import boardRouter from './board.routes.js';
import commentRouter from './comment.routes.js';
import labelRouter from './label.routes.js';
import taskRouter from './task.routes.js';
import workspaceRouter from './workspace.routes.js';

const apiRouter = Router();

apiRouter.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    message: 'SyncFlow API is running',
    timestamp: new Date().toISOString(),
  });
});

apiRouter.use('/auth', authRouter);
apiRouter.use('/workspaces', workspaceRouter);
apiRouter.use('/workspaces/:workspaceId/activity', workspaceActivityRouter);
apiRouter.use('/workspaces/:workspaceId/boards', boardRouter);
apiRouter.use('/workspaces/:workspaceId/boards/:boardId/activity', boardActivityRouter);
apiRouter.use('/workspaces/:workspaceId/boards/:boardId', labelRouter);
apiRouter.use('/workspaces/:workspaceId/boards/:boardId', taskRouter);
apiRouter.use(
  '/workspaces/:workspaceId/boards/:boardId/tasks/:taskId/comments',
  commentRouter
);

export default apiRouter;
