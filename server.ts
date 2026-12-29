import express, { type Request, type Response, type NextFunction } from 'express';
import { spawn } from 'child_process';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  createAppliance,
  createRoom,
  deleteAllUserData,
  deleteAppliance,
  deleteRoom,
  getHouseholdState,
  logExecutionAttempt,
  recordPrivacyConsent,
  seedSampleChennaiHousehold,
  toggleChallengeProgress,
  toggleRecommendationAction,
  updateAppliance,
  updateHouseholdSettings,
  upsertAutomationRule,
} from './src/db/queries.ts';
import { summarizeHousehold } from './src/lib/energyEngine.ts';
import { evaluateAutomationCommand } from './src/lib/safetyPolicy.ts';
import type { OccupancyMode, ScanResultDTO, SpecLookupResultDTO, TariffMode } from './src/lib/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Shared server-side Gemini client (never exposed to browser)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Simple per-user sliding-window rate limiter for AI endpoints
const aiRateMap = new Map<string, number[]>();
function checkAiRateLimit(key: string, maxRequests = 20, windowMs = 60_000): boolean {
  const now = Date.now();
  const list = (aiRateMap.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (list.length >= maxRequests) {
    aiRateMap.set(key, list);
    return false;
  }
  list.push(now);
  aiRateMap.set(key, list);
  return true;
}

function safeParsePositive(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function cleanText(value: unknown, maxLen = 160): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function parseIntId(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function mapGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'AI service key is missing or invalid. Please check your key in Settings > Secrets.',
    };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'AI request quota reached for now. Please wait a moment and try again.',
    };
  }
  return {
    status: 500,
    message: 'AI analysis could not be completed right now. You can enter appliance details manually.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Authenticated Household & Inventory Routes (Cloud SQL PostgreSQL)
  // ---------------------------------------------------------------------------

  app.get('/api/state', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const state = await getHouseholdState(
        req.user!.uid,
        req.user!.email ?? '',
        req.user!.name ?? null,
      );
      res.json(state);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load household.' });
    }
  });

  app.post('/api/seed-sample', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      await seedSampleChennaiHousehold(req.user!.uid, req.user!.email ?? '');
      const state = await getHouseholdState(req.user!.uid, req.user!.email ?? '');
      res.json(state);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load sample home.' });
    }
  });

  app.patch('/api/settings', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const body = req.body ?? {};
      const validTariffs = new Set<TariffMode>(['tnpdcl_lt1a', 'custom_slabs', 'flat_rate']);
      const validOccupancy = new Set<OccupancyMode>(['home', 'away', 'cooking']);

      const patch: Parameters<typeof updateHouseholdSettings>[2] = {};
      if (typeof body.name === 'string') patch.name = cleanText(body.name, 80) || 'My Home';
      if (typeof body.city === 'string') patch.city = cleanText(body.city, 60) || 'Chennai';
      if (typeof body.state === 'string') patch.state = cleanText(body.state, 60) || 'Tamil Nadu';
      if (typeof body.tariffMode === 'string' && validTariffs.has(body.tariffMode as TariffMode)) {
        patch.tariffMode = body.tariffMode as TariffMode;
      }
      if (body.flatRateInr !== undefined) patch.flatRateInr = Math.min(30, safeParsePositive(body.flatRateInr, 6.5));
      if (Array.isArray(body.customSlabs)) {
        patch.customSlabs = body.customSlabs.slice(0, 8).map((s: Record<string, unknown>) => ({
          upto: s.upto === null || s.upto === '' ? null : safeParsePositive(s.upto, 100),
          rate: Math.min(50, safeParsePositive(s.rate, 0)),
          label: cleanText(s.label, 40) || 'Slab',
        }));
      }
      if (body.dutyPct !== undefined) patch.dutyPct = Math.min(30, safeParsePositive(body.dutyPct, 5));
      if (body.monthlyTargetInr !== undefined) {
        patch.monthlyTargetInr = Math.max(100, Math.min(100000, safeParsePositive(body.monthlyTargetInr, 2000)));
      }
      if (typeof body.occupancyMode === 'string' && validOccupancy.has(body.occupancyMode as OccupancyMode)) {
        patch.occupancyMode = body.occupancyMode as OccupancyMode;
      }
      if (typeof body.emergencyStop === 'boolean') patch.emergencyStop = body.emergencyStop;
      if (typeof body.pseudonym === 'string') patch.pseudonym = cleanText(body.pseudonym, 24) || 'TN-Saver';
      if (typeof body.aiEnabled === 'boolean') patch.aiEnabled = body.aiEnabled;
      if (typeof body.communityOptIn === 'boolean') patch.communityOptIn = body.communityOptIn;

      await updateHouseholdSettings(req.user!.uid, req.user!.email ?? '', patch);
      const state = await getHouseholdState(req.user!.uid, req.user!.email ?? '');
      res.json(state);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update settings.' });
    }
  });

  app.post('/api/rooms', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const name = cleanText(req.body?.name, 60);
      const roomType = cleanText(req.body?.roomType, 24) || 'other';
      if (!name) {
        res.status(400).json({ error: 'Room name is required.' });
        return;
      }
      await createRoom(req.user!.uid, req.user!.email ?? '', name, roomType);
      const state = await getHouseholdState(req.user!.uid, req.user!.email ?? '');
      res.status(201).json(state);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to create room.' });
    }
  });

  app.delete('/api/rooms/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const id = parseIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid room ID.' });
        return;
      }
      await deleteRoom(req.user!.uid, req.user!.email ?? '', id);
      const state = await getHouseholdState(req.user!.uid, req.user!.email ?? '');
      res.json(state);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete room.' });
    }
  });

  app.post('/api/appliances', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const b = req.body ?? {};
      const roomId = Number(b.roomId);
      const name = cleanText(b.name, 80);
      const category = cleanText(b.category, 32) || 'other';
      const ratedWatts = safeParsePositive(b.ratedWatts, 0);

      if (!Number.isInteger(roomId) || roomId <= 0) {
        res.status(400).json({ error: 'Please select a room.' });
        return;
      }
      if (!name || ratedWatts <= 0 || ratedWatts > 25000) {
        res.status(400).json({ error: 'Provide an appliance name and realistic wattage (1–25,000 W).' });
        return;
      }

      const validStatus = new Set(['verified', 'user_provided', 'estimated']);
      const validConf = new Set(['high', 'medium', 'low']);

      await createAppliance(req.user!.uid, req.user!.email ?? '', {
        roomId,
        name,
        category,
        brand: cleanText(b.brand, 60) || null,
        modelNumber: cleanText(b.modelNumber, 80) || null,
        beeStars: b.beeStars >= 1 && b.beeStars <= 5 ? Math.round(Number(b.beeStars)) : null,
        capacityLabel: cleanText(b.capacityLabel, 40) || null,
        ageYears: b.ageYears !== null && b.ageYears !== undefined && b.ageYears !== '' ? Math.min(40, safeParsePositive(b.ageYears, 0)) : null,
        ratedWatts,
        loadFactor: Math.min(1, Math.max(0.05, Number(b.loadFactor) || 0.85)),
        dailyHours: Math.min(24, Math.max(0, Number(b.dailyHours) || 0)),
        daysPerMonth: Math.min(31, Math.max(1, Math.round(Number(b.daysPerMonth) || 30))),
        annualKwhRated: b.annualKwhRated ? safeParsePositive(b.annualKwhRated, 0) : null,
        warrantyInfo: cleanText(b.warrantyInfo, 120) || null,
        ratingPeriod: cleanText(b.ratingPeriod, 60) || null,
        sourceName: cleanText(b.sourceName, 100) || null,
        sourceUrl: cleanText(b.sourceUrl, 300) || null,
        retrievedAt: cleanText(b.retrievedAt, 40) || null,
        verificationStatus: validStatus.has(b.verificationStatus) ? b.verificationStatus : 'user_provided',
        confidenceLevel: validConf.has(b.confidenceLevel) ? b.confidenceLevel : 'medium',
        isEssentialLocked: Boolean(b.isEssentialLocked),
        smartPlugSupported: Boolean(b.smartPlugSupported),
      });

      const state = await getHouseholdState(req.user!.uid, req.user!.email ?? '');
      res.status(201).json(state);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to add appliance.' });
    }
  });

  app.patch('/api/appliances/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const id = parseIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid appliance ID.' });
        return;
      }
      const b = req.body ?? {};
      const patch: Record<string, unknown> = {};
      if (typeof b.name === 'string' && b.name.trim()) patch.name = cleanText(b.name, 80);
      if (typeof b.category === 'string') patch.category = cleanText(b.category, 32);
      if (b.roomId !== undefined && Number.isInteger(Number(b.roomId))) patch.roomId = Number(b.roomId);
      if (b.brand !== undefined) patch.brand = cleanText(b.brand, 60) || null;
      if (b.modelNumber !== undefined) patch.modelNumber = cleanText(b.modelNumber, 80) || null;
      if (b.beeStars !== undefined) {
        patch.beeStars = b.beeStars >= 1 && b.beeStars <= 5 ? Math.round(Number(b.beeStars)) : null;
      }
      if (b.capacityLabel !== undefined) patch.capacityLabel = cleanText(b.capacityLabel, 40) || null;
      if (b.ageYears !== undefined) {
        patch.ageYears = b.ageYears === null || b.ageYears === '' ? null : Math.min(40, safeParsePositive(b.ageYears, 0));
      }
      if (b.ratedWatts !== undefined) {
        const w = safeParsePositive(b.ratedWatts, 0);
        if (w > 0 && w <= 25000) patch.ratedWatts = w;
      }
      if (b.loadFactor !== undefined) patch.loadFactor = Math.min(1, Math.max(0.05, Number(b.loadFactor) || 0.85));
      if (b.dailyHours !== undefined) patch.dailyHours = Math.min(24, Math.max(0, Number(b.dailyHours) || 0));
      if (b.daysPerMonth !== undefined) patch.daysPerMonth = Math.min(31, Math.max(1, Math.round(Number(b.daysPerMonth) || 30)));
      if (b.annualKwhRated !== undefined) patch.annualKwhRated = b.annualKwhRated ? safeParsePositive(b.annualKwhRated, 0) : null;
      if (b.warrantyInfo !== undefined) patch.warrantyInfo = cleanText(b.warrantyInfo, 120) || null;
      if (b.ratingPeriod !== undefined) patch.ratingPeriod = cleanText(b.ratingPeriod, 60) || null;
      if (b.sourceName !== undefined) patch.sourceName = cleanText(b.sourceName, 100) || null;
      if (b.sourceUrl !== undefined) patch.sourceUrl = cleanText(b.sourceUrl, 300) || null;
      if (b.retrievedAt !== undefined) patch.retrievedAt = cleanText(b.retrievedAt, 40) || null;
      if (['verified', 'user_provided', 'estimated'].includes(b.verificationStatus)) {
        patch.verificationStatus = b.verificationStatus;
      }
      if (['high', 'medium', 'low'].includes(b.confidenceLevel)) {
        patch.confidenceLevel = b.confidenceLevel;
      }
      if (typeof b.isEssentialLocked === 'boolean') patch.isEssentialLocked = b.isEssentialLocked;
      if (typeof b.smartPlugSupported === 'boolean') patch.smartPlugSupported = b.smartPlugSupported;

      await updateAppliance(req.user!.uid, req.user!.email ?? '', id, patch);
      const state = await getHouseholdState(req.user!.uid, req.user!.email ?? '');
      res.json(state);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update appliance.' });
    }
  });

  app.delete('/api/appliances/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const id = parseIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid appliance ID.' });
        return;
      }
      await deleteAppliance(req.user!.uid, req.user!.email ?? '', id);
      const state = await getHouseholdState(req.user!.uid, req.user!.email ?? '');
      res.json(state);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete appliance.' });
    }
  });

  app.post('/api/recommendations/toggle', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const recKey = cleanText(req.body?.recKey, 80);
      const applied = Boolean(req.body?.applied);
      if (!recKey) {
        res.status(400).json({ error: 'Recommendation key required.' });
        return;
      }
      await toggleRecommendationAction(req.user!.uid, req.user!.email ?? '', recKey, applied);
      const state = await getHouseholdState(req.user!.uid, req.user!.email ?? '');
      res.json(state);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to save progress.' });
    }
  });

  app.post('/api/challenges/toggle', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const challengeKey = cleanText(req.body?.challengeKey, 80);
      const completed = Boolean(req.body?.completed);
      if (!challengeKey) {
        res.status(400).json({ error: 'Challenge key required.' });
        return;
      }
      await toggleChallengeProgress(req.user!.uid, req.user!.email ?? '', challengeKey, completed);
      const state = await getHouseholdState(req.user!.uid, req.user!.email ?? '');
      res.json(state);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update challenge.' });
    }
  });

  app.post('/api/automation/rules', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const applianceId = Number(req.body?.applianceId);
      const enabled = Boolean(req.body?.enabled);
      const requireAway = req.body?.requireAway !== false;
      if (!Number.isInteger(applianceId) || applianceId <= 0) {
        res.status(400).json({ error: 'Invalid appliance ID.' });
        return;
      }
      await upsertAutomationRule(req.user!.uid, req.user!.email ?? '', applianceId, enabled, requireAway);
      const state = await getHouseholdState(req.user!.uid, req.user!.email ?? '');
      res.json(state);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update rule.' });
    }
  });

  app.post('/api/automation/test-action', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const applianceId = Number(req.body?.applianceId);
      const state = await getHouseholdState(req.user!.uid, req.user!.email ?? '');
      const appliance = state.appliances.find((a) => a.id === applianceId);
      if (!appliance) {
        res.status(404).json({ error: 'Appliance not found.' });
        return;
      }
      const room = state.rooms.find((r) => r.id === appliance.roomId);
      const rule = state.automationRules.find((r) => r.applianceId === appliance.id);

      const decision = evaluateAutomationCommand({
        appliance,
        rule,
        occupancyMode: state.household.occupancyMode,
        emergencyStop: state.household.emergencyStop,
        roomType: room?.roomType,
      });

      await logExecutionAttempt(
        req.user!.uid,
        req.user!.email ?? '',
        appliance.name,
        'turn_off (simulated safety check)',
        decision.allowed ? 'allowed' : 'blocked',
        decision.reason,
      );

      const nextState = await getHouseholdState(req.user!.uid, req.user!.email ?? '');
      res.json({ decision, state: nextState });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to evaluate safety policy.' });
    }
  });

  app.post('/api/privacy/consent', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const consentType = cleanText(req.body?.consentType, 40) || 'camera_scan';
      const granted = Boolean(req.body?.granted);
      await recordPrivacyConsent(req.user!.uid, req.user!.email ?? '', consentType, granted);
      const state = await getHouseholdState(req.user!.uid, req.user!.email ?? '');
      res.json(state);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to save privacy consent.' });
    }
  });

  app.delete('/api/account-data', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      await deleteAllUserData(req.user!.uid);
      res.json({ deleted: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete data.' });
    }
  });

  // ---------------------------------------------------------------------------
  // Privacy-First AI Routes (Server-Side Gemini Interactions API)
  // ---------------------------------------------------------------------------

  // Stage A: Still-frame appliance detection & OCR (store: false, image discarded immediately)
  app.post('/api/scan-appliance', requireAuth, async (req: AuthRequest, res: Response) => {
    const uid = req.user!.uid;
    if (!checkAiRateLimit(`scan:${uid}`, 15, 60_000)) {
      res.status(429).json({ error: 'Too many scan requests. Please wait a minute.' });
      return;
    }

    const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : '';
    const userNote = cleanText(req.body?.userNote, 200);

    const allowedMime = new Set(['image/jpeg', 'image/png', 'image/webp']);
    if (!imageBase64 || !allowedMime.has(mimeType)) {
      res.status(400).json({ error: 'Please provide a valid JPEG, PNG, or WebP photo.' });
      return;
    }
    if (imageBase64.length > 7_000_000) {
      res.status(400).json({ error: 'Image is too large. Please capture a smaller still photo.' });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false, // Zero server-side retention for household images
        system_instruction:
          'You are Wattistry’s careful appliance visual identifier for Indian households. Inspect the image and extract ONLY what is clearly visible. ' +
          'CRITICAL HONESTY RULE: Recognizing a brand or appliance category does NOT mean you know the exact model number, wattage, BEE star rating, or warranty. ' +
          'If a BEE star label, QR code text, or serial/model plate is clearly legible in the photo, transcribe it verbatim. Otherwise leave those fields null and ask concise follow-up questions so the user can confirm. ' +
          'Map category strictly to one of: ac, refrigerator, washing_machine, television, fan, lighting, geyser, microwave, induction, router, medical, water_purifier, other.',
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: imageBase64,
          },
          {
            type: 'text',
            text: userNote
              ? `Identify this household appliance and read any visible BEE or model label text. User note: ${userNote}`
              : 'Identify this household appliance and read any visible BEE or model label text.',
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              category: { type: 'string' },
              brandGuess: { type: ['string', 'null'] },
              visibleModelText: { type: ['string', 'null'] },
              visibleBeeStars: { type: ['integer', 'null'] },
              visibleCapacity: { type: ['string', 'null'] },
              confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
              evidenceNotes: { type: 'string' },
              needsExactModelConfirmation: { type: 'boolean' },
              followUpQuestions: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: [
              'category',
              'confidence',
              'evidenceNotes',
              'needsExactModelConfirmation',
              'followUpQuestions',
            ],
          },
        },
        generation_config: { thinking_level: 'low' },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as Partial<ScanResultDTO>;
      const result: ScanResultDTO = {
        category: cleanText(parsed.category, 32) || 'other',
        brandGuess: parsed.brandGuess ? cleanText(parsed.brandGuess, 60) : null,
        visibleModelText: parsed.visibleModelText ? cleanText(parsed.visibleModelText, 80) : null,
        visibleBeeStars:
          typeof parsed.visibleBeeStars === 'number' &&
          parsed.visibleBeeStars >= 1 &&
          parsed.visibleBeeStars <= 5
            ? parsed.visibleBeeStars
            : null,
        visibleCapacity: parsed.visibleCapacity ? cleanText(parsed.visibleCapacity, 40) : null,
        confidence:
          parsed.confidence === 'high' || parsed.confidence === 'medium' || parsed.confidence === 'low'
            ? parsed.confidence
            : 'low',
        evidenceNotes: cleanText(parsed.evidenceNotes, 280) || 'Image analyzed without storing raw media.',
        needsExactModelConfirmation: parsed.needsExactModelConfirmation !== false,
        followUpQuestions: Array.isArray(parsed.followUpQuestions)
          ? parsed.followUpQuestions.slice(0, 5).map((q) => cleanText(q, 160)).filter(Boolean)
          : [
              'What is the exact model number printed on the side label?',
              'What is the BEE star rating and applicable rating year?',
              'How many hours per day is this appliance typically used?',
            ],
      };

      res.json(result);
    } catch (error) {
      console.error('Scan appliance error:', error);
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Stage B: Text-ONLY specification lookup via Google Search grounding (NEVER sends images or raw video)
  app.post('/api/lookup-specs', requireAuth, async (req: AuthRequest, res: Response) => {
    const uid = req.user!.uid;
    if (!checkAiRateLimit(`lookup:${uid}`, 15, 60_000)) {
      res.status(429).json({ error: 'Too many specification lookups. Please wait a minute.' });
      return;
    }

    const brand = cleanText(req.body?.brand, 60);
    const modelNumber = cleanText(req.body?.modelNumber, 80);
    const category = cleanText(req.body?.category, 32);
    if (!brand || !modelNumber) {
      res.status(400).json({ error: 'Both brand and exact model number are required for specification lookup.' });
      return;
    }

    try {
      const retrievalDate = new Date().toISOString().slice(0, 10);
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        tools: [{ type: 'google_search' }],
        system_instruction:
          'You verify household appliance specifications using official manufacturer pages, manuals, or Bureau of Energy Efficiency (BEE India) disclosures. ' +
          'CRITICAL: NEVER fabricate wattage, BEE star ratings, annual kWh, or warranty. If exact official data for that model number cannot be verified from search results, set found to false and leave unverified numeric fields null. ' +
          'Return a strict JSON object with keys: found (boolean), ratedWatts (number|null), annualKwhRated (number|null), beeStars (integer 1-5|null), capacityLabel (string|null), ratingPeriod (string|null), warrantyInfo (string|null), confidence ("high"|"medium"|"low"), sourceName (string|null), notes (string). ' +
          'Do not wrap JSON in prose outside the JSON block.',
        input: `Look up verified Indian market specifications for: ${brand} ${modelNumber} (${category}). Prefer official manufacturer documentation or BEE star label specs.`,
      });

      const citations: Array<{ title: string; url: string }> = [];
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url) {
                  citations.push({ title: ann.title || ann.url, url: ann.url });
                }
              }
            }
          }
        }
      }

      const rawText = interaction.output_text ?? '';
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      let parsed: Record<string, unknown> = {};
      if (jsonMatch) {
        try {
          parsed = JSON.parse(jsonMatch[0]);
        } catch {
          parsed = {};
        }
      }

      const result: SpecLookupResultDTO = {
        found: Boolean(parsed.found) && citations.length > 0,
        brand,
        modelNumber,
        ratedWatts: typeof parsed.ratedWatts === 'number' && parsed.ratedWatts > 0 ? parsed.ratedWatts : null,
        annualKwhRated: typeof parsed.annualKwhRated === 'number' && parsed.annualKwhRated > 0 ? parsed.annualKwhRated : null,
        beeStars:
          typeof parsed.beeStars === 'number' && parsed.beeStars >= 1 && parsed.beeStars <= 5
            ? Math.round(parsed.beeStars)
            : null,
        capacityLabel: typeof parsed.capacityLabel === 'string' ? cleanText(parsed.capacityLabel, 40) : null,
        ratingPeriod: typeof parsed.ratingPeriod === 'string' ? cleanText(parsed.ratingPeriod, 60) : null,
        warrantyInfo: typeof parsed.warrantyInfo === 'string' ? cleanText(parsed.warrantyInfo, 120) : null,
        confidence:
          parsed.confidence === 'high' || parsed.confidence === 'medium' || parsed.confidence === 'low'
            ? parsed.confidence
            : 'low',
        sourceName: typeof parsed.sourceName === 'string' ? cleanText(parsed.sourceName, 100) : citations[0]?.title ?? null,
        sourceUrl: citations[0]?.url ?? null,
        retrievalDate,
        notes:
          typeof parsed.notes === 'string' && parsed.notes.trim()
            ? cleanText(parsed.notes, 300)
            : citations.length === 0
              ? 'Exact official specifications could not be confirmed from public sources. Please check the product label.'
              : 'Review retrieved specifications before saving.',
        citations: citations.slice(0, 5),
      };

      res.json(result);
    } catch (error) {
      console.error('Spec lookup error:', error);
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // AI Companion: grounded in real household inventory (no email/PII sent, store: false)
  app.post('/api/companion', requireAuth, async (req: AuthRequest, res: Response) => {
    const uid = req.user!.uid;
    if (!checkAiRateLimit(`companion:${uid}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many messages right now. Please wait a minute.' });
      return;
    }

    const message = cleanText(req.body?.message, 600);
    if (!message) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    try {
      const state = await getHouseholdState(req.user!.uid, req.user!.email ?? '');
      if (!state.user.aiEnabled) {
        res.status(403).json({ error: 'AI Companion is currently turned off in your Profile settings.' });
        return;
      }

      const summary = summarizeHousehold(state.household, state.rooms, state.appliances);
      const sanitizedContext = {
        city: state.household.city,
        state: state.household.state,
        tariffMode: state.household.tariffMode,
        dutyPct: state.household.dutyPct,
        monthlyTargetInr: state.household.monthlyTargetInr,
        estimatedMonthlyKwh: summary.totalMonthlyKwh,
        projectedBiMonthlyKwh: summary.projectedBiMonthlyKwh,
        estimatedMonthlyBillInr: Math.round(summary.bill.totalBill),
        effectiveRatePerKwh: summary.effectiveRatePerKwh,
        subsidyCliffAlert: summary.subsidyCliffAlert?.message ?? null,
        topAppliances: summary.applianceEstimates.slice(0, 10).map((a) => ({
          name: a.name,
          room: a.roomName,
          category: a.category,
          brand: a.brand,
          modelNumber: a.modelNumber,
          beeStars: a.beeStars,
          ratedWatts: a.ratedWatts,
          dailyHours: a.dailyHours,
          monthlyKwh: a.monthlyKwh,
          estimatedMonthlyInr: a.estimatedMonthlyInr,
          verificationStatus: a.verificationStatus,
        })),
      };

      const history = Array.isArray(req.body?.history) ? req.body.history.slice(-6) : [];
      const historyText = history
        .map((m: { role?: string; text?: string }) => `${m.role === 'assistant' ? 'Wattistry' : 'User'}: ${cleanText(m.text, 400)}`)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are Wattistry’s calm, friendly, intelligent home energy companion for Indian households. ' +
          'Keep replies concise, warm, clear, and trustworthy (under 150 words unless asked for detail). ' +
          'Use the provided sanitized household inventory JSON as your only factual source about this home. ' +
          'Always distinguish estimated values from verified product specs. Never invent missing model specifications, warranties, or guaranteed savings. ' +
          'Never recommend disabling refrigerators, medical equipment, routers, or cooking gear.',
        input:
          `Household snapshot:\n${JSON.stringify(sanitizedContext)}\n\n` +
          (historyText ? `Recent conversation:\n${historyText}\n\n` : '') +
          `User question: ${message}`,
        generation_config: { thinking_level: 'low' },
      });

      res.json({
        reply: interaction.output_text?.trim() || 'I could not formulate an answer right now. Please try rephrasing.',
      });
    } catch (error) {
      console.error('Companion error:', error);
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Dev-only authenticated source export (excludes all secrets, config keys, and unused draft images)
  app.get('/api/export-project-zip', requireAuth, (req: AuthRequest, res: Response) => {
    if (isProduction) {
      res.status(403).json({ error: 'Project ZIP export is only available in development.' });
      return;
    }

    const activeImages = new Set([
      'biju_cute_cheer.png',
      'biju_cute_happy.png',
      'wattistry_ac_unit_1798555961682.jpg',
      'wattistry_fridge_1798555962995.jpg',
      'wattistry_living_tv_1798555963269.jpg',
      'wattistry_sanctuary_hero_1798558033721.jpg',
      'wattistry_washer_1798555963078.jpg',
    ]);

    const readme = `# Wattistry

AI-powered home energy intelligence and bill optimization app built with React, Vite, Express, TypeScript, Tailwind CSS, Drizzle ORM (PostgreSQL), Firebase Auth, and Gemini Interactions API.

## Local Setup

1. Install dependencies:
   \`\`\`bash
   npm install
   \`\`\`
2. Copy \`.env.example\` to \`.env\` and provide your own:
   - \`GEMINI_API_KEY\` (server-side Gemini API key)
   - \`DATABASE_URL\` (PostgreSQL connection string)
3. Add your Firebase client web config as \`firebase-applet-config.json\` at the project root.
4. Push the database schema:
   \`\`\`bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts
   \`\`\`
5. Start the development server:
   \`\`\`bash
   npm run dev
   \`\`\`

> Note: Secrets, \`.env\`, \`firebase-applet-config.json\`, and \`node_modules\` are excluded from this ZIP for security.
`;

    const pyScript = `
import io, os, sys, zipfile, json
active_imgs = set(json.loads(sys.argv[1]))
readme_text = sys.argv[2]
skip_dirs = {'node_modules', 'dist', 'dev-dist', '.git', '.aistudio', 'coverage'}

buf = sys.stdout.buffer
with zipfile.ZipFile(buf, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
    zf.writestr('wattistry/README.md', readme_text)
    for root, dirs, fnames in os.walk('.'):
        dirs[:] = sorted([d for d in dirs if d not in skip_dirs])
        for f in sorted(fnames):
            if f in {'.DS_Store', 'firebase-applet-config.json'}:
                continue
            if (f.startswith('.env') and f != '.env.example') or f.endswith(('.zip', '.log')):
                continue
            rel = os.path.relpath(os.path.join(root, f), '.').replace(os.sep, '/')
            if rel.startswith('src/assets/images/') and f not in active_imgs:
                continue
            zf.write(os.path.join(root, f), f'wattistry/{rel}')
`;

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="wattistry-project.zip"');
    res.setHeader('Cache-Control', 'no-store');

    const child = spawn('python3', ['-c', pyScript, JSON.stringify([...activeImages]), readme], {
      cwd: __dirname,
    });

    child.stdout.pipe(res);
    let errText = '';
    child.stderr.on('data', (chunk) => {
      errText += chunk.toString();
    });
    child.on('close', (code) => {
      if (code !== 0) {
        console.error('ZIP export failed:', errText);
        if (!res.headersSent) {
          res.status(500).json({ error: 'Could not generate project ZIP.' });
        } else {
          res.end();
        }
      }
    });
  });

  // Catch-all for unknown API routes
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Error boundary middleware
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled server error:', err);
    res.status(500).json({ error: 'Something went wrong on the server.' });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Wattistry server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Wattistry server:', err);
  process.exit(1);
});
