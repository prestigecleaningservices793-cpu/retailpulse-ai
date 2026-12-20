import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const InsightsRequestSchema = z.object({
  context: z.record(z.string(), z.unknown()),
  focusArea: z
    .enum(['overall', 'revenue_gap', 'margin_discounts', 'returns', 'customers'])
    .optional()
    .default('overall'),
});

const AskRequestSchema = z.object({
  context: z.record(z.string(), z.unknown()),
  question: z.string().trim().min(3).max(600),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      }),
    )
    .max(12)
    .optional()
    .default([]),
});

const FOCUS_GUIDANCE: Record<string, string> = {
  overall:
    'Provide a balanced executive review covering target achievement, margin quality, store/category concentration, returns, and customer retention.',
  revenue_gap:
    'Focus on the gap to revenue target, which locations or monthly periods drove shortfall or surplus, and concrete levers to close the gap.',
  margin_discounts:
    'Focus on gross margin performance, discount band dilution, lowest-margin products, and pricing discipline opportunities.',
  returns:
    'Focus on return rates, refund values, top return reasons, and original-cost reversals impacting net revenue and gross profit.',
  customers:
    'Focus on repeat vs new customers, acquisition source quality (including Unknown attribution share), and order frequency distribution.',
};

const STRICT_SYSTEM_INSTRUCTION = `You are the Senior Retail Analytics Advisor for BrightMart Retail (UK).
Your job is to analyse ONLY the verified aggregated metrics JSON supplied in the user message.

CRITICAL EVIDENCE RULES:
1. NEVER invent, estimate, extrapolate, or fabricate any number, date, product, store, or customer figure that is not explicitly present in the supplied JSON.
2. Every single insight MUST cite at least one exact supporting metric name + formatted value (using GBP £ with UK conventions) and its exact reportingPeriod.
3. Explicitly distinguish OBSERVATIONS (facts directly shown in the data), HYPOTHESES (plausible explanations that require further operational checking), and RECOMMENDATIONS (prioritised actions tied to a measured gap or opportunity).
4. If data for a question or metric is missing or null (e.g., Targets unavailable or Unknown acquisition source share), explicitly state that limitation instead of guessing.
5. Keep language concise, executive, and UK English ("standardise", "analyse", "prioritise", "£").`;

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'RetailPulse AI' });
});

app.post('/api/ai/insights', async (req: Request, res: Response) => {
  const parsed = InsightsRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request payload for AI insights.' });
    return;
  }

  let ai: GoogleGenAI;
  try {
    ai = getGeminiClient();
  } catch (err) {
    res.status(503).json({
      error:
        err instanceof Error
          ? err.message
          : 'Gemini API is not configured. Check GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const { context, focusArea } = parsed.data;
  const reportingPeriod = String(context.reportingPeriod ?? 'Selected Period');

  const prompt = `Analyse the following verified BrightMart Retail dataset summary JSON.
Focus area: ${FOCUS_GUIDANCE[focusArea]}

Return 6 to 8 structured insights mixing:
- At least 2 observations (directly proven by metrics)
- At least 2 hypotheses (clearly labelled plausible causes needing verification)
- At least 2 prioritised recommendations (high/medium/low priority)

Verified Dataset Summary JSON:
${JSON.stringify(context)}`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: STRICT_SYSTEM_INSTRUCTION,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            executiveSummary: {
              type: 'string',
              description: '2-3 sentence executive summary citing key figures and reporting period.',
            },
            reportingPeriod: {
              type: 'string',
              description: 'Exact reporting period covered.',
            },
            insights: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  type: { type: 'string', enum: ['observation', 'hypothesis', 'recommendation'] },
                  priority: { type: 'string', enum: ['high', 'medium', 'low'] },
                  title: { type: 'string' },
                  statement: { type: 'string' },
                  supportingMetric: {
                    type: 'string',
                    description: 'Exact metric name and value from JSON (e.g. "Net Revenue: £179,698").',
                  },
                  reportingPeriod: { type: 'string' },
                  investigationQuestion: { type: 'string' },
                  evidenceBasis: {
                    type: 'string',
                    description: 'Brief note stating which verified table/slice supports this item and any caveat.',
                  },
                },
                required: [
                  'id',
                  'type',
                  'priority',
                  'title',
                  'statement',
                  'supportingMetric',
                  'reportingPeriod',
                  'investigationQuestion',
                  'evidenceBasis',
                ],
              },
            },
            investigationQuestions: {
              type: 'array',
              items: { type: 'string' },
            },
            dataLimitations: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: [
            'executiveSummary',
            'reportingPeriod',
            'insights',
            'investigationQuestions',
            'dataLimitations',
          ],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'The model returned an empty response. Please try again.' });
      return;
    }

    const data = JSON.parse(rawText);
    res.json({
      ...data,
      reportingPeriod: data.reportingPeriod || reportingPeriod,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to generate AI insights.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/ai/ask', async (req: Request, res: Response) => {
  const parsed = AskRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid question (3–600 characters).' });
    return;
  }

  let ai: GoogleGenAI;
  try {
    ai = getGeminiClient();
  } catch (err) {
    res.status(503).json({
      error:
        err instanceof Error
          ? err.message
          : 'Gemini API is not configured. Check GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const { context, question, history } = parsed.data;
  const conversationSummary = history
    .map((m) => `${m.role === 'user' ? 'Analyst' : 'Advisor'}: ${m.content}`)
    .join('\n');

  const prompt = `Verified BrightMart Retail Dataset Summary JSON:
${JSON.stringify(context)}

${conversationSummary ? `Prior Conversation:\n${conversationSummary}\n\n` : ''}Current Question: ${question}

Answer strictly from the verified JSON above. Cite the supporting metric(s) and reporting period in plain text, separate observations from hypotheses, and state clearly if the requested data is not present in the summary.`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: STRICT_SYSTEM_INSTRUCTION,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            answer: { type: 'string' },
            citedMetrics: {
              type: 'array',
              items: { type: 'string' },
              description: 'List of exact metric name + value + period citations used in the answer.',
            },
          },
          required: ['answer', 'citedMetrics'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'The model returned an empty answer. Please try again.' });
      return;
    }

    const result = JSON.parse(rawText);
    res.json({
      answer: result.answer,
      citedMetrics: Array.isArray(result.citedMetrics) ? result.citedMetrics : [],
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to answer your question right now.';
    res.status(502).json({ error: message });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RetailPulse AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RetailPulse AI server:', err);
  process.exit(1);
});
