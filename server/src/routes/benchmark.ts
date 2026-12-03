import { Router } from 'express';
import { runEngineBenchmark } from '../benchmark/runner';

export function createBenchmarkRouter(): Router {
  const router = Router();

  router.get('/benchmark', (req, res) => {
    const rawCount = Number(req.query.count ?? 10_000);
    const count = Math.min(200_000, Math.max(100, Number.isFinite(rawCount) ? Math.floor(rawCount) : 10_000));
    const compare = req.query.compare !== 'false';
    const cancelRatio = Math.min(0.5, Math.max(0, Number(req.query.cancelRatio ?? 0.1) || 0.1));

    const result = runEngineBenchmark(count, {
      cancelRatio,
      includeNaive: compare,
      maxNaiveCount: 50_000,
    });

    res.json(result);
  });

  return router;
}
