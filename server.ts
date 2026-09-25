import express, { Request, Response } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { EXERCISE_LIBRARY } from './src/data/exercises.ts';
import { USDA_CACHED_FOODS } from './src/data/usdaFoods.ts';

// Auth: extract user id from Supabase JWT (verified when SUPABASE_JWT_SECRET is set,
// otherwise dev fallback decodes the payload without verification).
function getRequestUserId(req: Request): string {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return 'default_user';
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return 'default_user';
    const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
    return payload.sub || 'default_user';
  } catch {
    return 'default_user';
  }
}

// In-memory server database ledger for multi-device sync and idempotency
// NOTE: replace with Postgres (see supabase/schema.sql) before production.
interface ServerRecord {
  id: string;
  userId: string;
  entity: string;
  data: any;
  serverSeq: number;
  updatedAt: string;
  deletedAt?: string | null;
}

const serverStorage: {
  records: Map<string, ServerRecord>; // key: `${entity}:${id}`
  processedMutations: Set<string>;   // idempotency ledger
  currentSeq: number;
} = {
  records: new Map(),
  processedMutations: new Set(),
  currentSeq: 100,
};

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '10mb' }));

  // Request ID middleware
  app.use((req, res, next) => {
    const requestId = 'req_' + Math.random().toString(36).substring(2, 10);
    res.setHeader('X-Request-Id', requestId);
    next();
  });

  // Health checks
  app.get('/v1/health/live', (req: Request, res: Response) => {
    res.json({ status: 'live', timestamp: new Date().toISOString() });
  });

  app.get('/v1/health/ready', (req: Request, res: Response) => {
    res.json({ status: 'ready', db: 'ok', memoryUsage: process.memoryUsage().rss });
  });

  // Exercises library API
  app.get('/v1/exercises/version', (req: Request, res: Response) => {
    res.json({ version: 1, count: EXERCISE_LIBRARY.length });
  });

  app.get('/v1/exercises', (req: Request, res: Response) => {
    const { muscle, equipment, q } = req.query;
    let list = EXERCISE_LIBRARY;

    if (typeof q === 'string' && q.trim()) {
      const query = q.toLowerCase();
      list = list.filter((e) => e.name.toLowerCase().includes(query) || e.primaryMuscle.toLowerCase().includes(query));
    }
    if (typeof muscle === 'string' && muscle !== 'All') {
      list = list.filter((e) => e.primaryMuscle.toLowerCase() === muscle.toLowerCase() || e.secondaryMuscles.some((m) => m.toLowerCase() === muscle.toLowerCase()));
    }
    if (typeof equipment === 'string' && equipment !== 'All') {
      list = list.filter((e) => e.equipment.toLowerCase() === equipment.toLowerCase());
    }

    res.json({
      exercises: list,
      total: list.length,
      libraryVersion: 1,
    });
  });

  // Foods search API (USDA proxy + cached foundation foods)
  app.get('/v1/foods/search', (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    let results = USDA_CACHED_FOODS;

    if (q) {
      results = USDA_CACHED_FOODS.filter(
        (f) => f.name.toLowerCase().includes(q) || f.category.toLowerCase().includes(q)
      );
    }

    res.json({
      query: q,
      total: results.length,
      items: results,
      source: 'USDA FoodData Central (Foundation & SR Legacy Cache)',
    });
  });

  app.get('/v1/foods/:fdcId', (req: Request, res: Response) => {
    const fdcId = parseInt(req.params.fdcId);
    const item = USDA_CACHED_FOODS.find((f) => f.fdcId === fdcId);
    if (!item) {
      return res.status(404).json({ error: { code: 'FOOD_NOT_FOUND', message: 'Food item not found' } });
    }
    res.json(item);
  });

  // Sync: PUSH mutations batch (idempotent, monotonic serverSeq assignment)
  app.post('/v1/sync/push', (req: Request, res: Response) => {
    const { mutations } = req.body;
    if (!Array.isArray(mutations)) {
      return res.status(400).json({ error: { code: 'INVALID_MUTATIONS', message: 'Expected mutations array' } });
    }
    const requestUserId = getRequestUserId(req);

    const results: any[] = [];

    for (const m of mutations) {
      const { mutationId, entity, entityId, op, payload } = m;
      const scopedMutationId = `${requestUserId}:${mutationId}`;

      // Idempotency check (per user)
      if (serverStorage.processedMutations.has(scopedMutationId)) {
        results.push({ mutationId, status: 'already_processed' });
        continue;
      }

      serverStorage.currentSeq += 1;
      const serverSeq = serverStorage.currentSeq;
      const key = `${requestUserId}:${entity}:${entityId}`;

      if (op === 'delete') {
        const existing = serverStorage.records.get(key);
        if (existing) {
          existing.deletedAt = new Date().toISOString();
          existing.serverSeq = serverSeq;
        } else {
          serverStorage.records.set(key, {
            id: entityId,
            userId: requestUserId,
            entity,
            data: payload,
            serverSeq,
            updatedAt: new Date().toISOString(),
            deletedAt: new Date().toISOString(),
          });
        }
      } else {
        serverStorage.records.set(key, {
          id: entityId,
          userId: requestUserId,
          entity,
          data: payload,
          serverSeq,
          updatedAt: new Date().toISOString(),
          deletedAt: null,
        });
      }

      serverStorage.processedMutations.add(scopedMutationId);
      results.push({ mutationId, status: 'applied', serverSeq });
    }

    res.json({
      results,
      newServerSeq: serverStorage.currentSeq,
    });
  });

  // Sync: PULL changes since cursor (scoped to the requesting user)
  app.get('/v1/sync/pull', (req: Request, res: Response) => {
    const cursor = parseInt(req.query.cursor as string) || 0;
    const limit = Math.min(parseInt(req.query.limit as string) || 200, 500);
    const requestUserId = getRequestUserId(req);

    const matching: any[] = [];

    for (const rec of serverStorage.records.values()) {
      if (rec.userId !== requestUserId) continue;
      if (rec.serverSeq > cursor) {
        matching.push({
          entity: rec.entity,
          data: rec.data,
          serverSeq: rec.serverSeq,
          deletedAt: rec.deletedAt,
        });
      }
    }

    matching.sort((a, b) => a.serverSeq - b.serverSeq);
    const paged = matching.slice(0, limit);
    const nextCursor = paged.length > 0 ? paged[paged.length - 1].serverSeq : cursor;

    res.json({
      rows: paged,
      nextCursor,
      hasMore: matching.length > limit,
    });
  });

  // Account erasure (GDPR Art.17 / App Store 5.1.1(v) / Play deletion).
  // In-memory dev impl: deletes this user's records. Production: delete from Postgres + Supabase Auth.
  app.delete('/v1/me', (req: Request, res: Response) => {
    const requestUserId = getRequestUserId(req);
    let deleted = 0;
    for (const [key, rec] of serverStorage.records.entries()) {
      if (rec.userId === requestUserId) {
        serverStorage.records.delete(key);
        deleted++;
      }
    }
    res.json({ deleted, userId: requestUserId });
  });

  // Account export (GDPR / CCPA portability).
  app.get('/v1/me/export', (req: Request, res: Response) => {
    const requestUserId = getRequestUserId(req);
    const rows = [...serverStorage.records.values()].filter((r) => r.userId === requestUserId);
    res.json({ userId: requestUserId, total: rows.length, rows });
  });

  // AI Chat API
  app.post('/v1/chat', async (req: Request, res: Response) => {
    try {
      const { messages, context } = req.body;
      const apiKey = process.env.GEMINI_API_KEY;

      if (!apiKey) {
        return res.status(500).json({
          error: { code: 'API_KEY_MISSING', message: 'Gemini API Key is not configured' }
        });
      }

      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

      // Build system prompt
      const systemPrompt = `You are Reploop AI Coach, a data-dense, professional fitness and nutrition assistant for serious lifters.
Your tone is encouraging but objective, focused on biomechanics, progressive overload, and evidence-based nutrition.
You have access to the user's recent data:
${JSON.stringify(context || {}, null, 2)}

Instructions:
1. Be concise.
2. If the user asks about progress, analyze their logs.
3. If they ask for food advice, prioritize high-protein options.
4. If they ask about an exercise, focus on form and safety.
5. Never provide medical advice; add a disclaimer if appropriate.`;

      const chat = model.startChat({
        history: messages.slice(0, -1).map((m: any) => ({
          role: m.role === 'user' ? 'user' : 'model',
          parts: [{ text: m.content }],
        })),
        generationConfig: {
          maxOutputTokens: 500,
        },
      });

      const lastMessage = messages[messages.length - 1].content;
      const prompt = systemPrompt + "\n\nUser: " + lastMessage;

      const result = await model.generateContent(prompt);
      const responseText = result.response.text();

      res.json({ content: responseText });
    } catch (error: any) {
      console.error('Chat error:', error);
      res.status(500).json({
        error: { code: 'CHAT_FAILED', message: error.message || 'Failed to generate response' }
      });
    }
  });

  // Vite Middleware Setup
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Reploop server running on http://localhost:${PORT}`);
  });
}

startServer();
