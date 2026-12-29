import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  appliances,
  automationRules,
  challengeProgress,
  executionLogs,
  households,
  privacyConsents,
  recommendationActions,
  rooms,
  users,
} from './schema.ts';
import { DEFAULT_CUSTOM_SLABS } from '../lib/energyEngine.ts';
import { NEVER_DISCONNECT_CATEGORIES } from '../lib/safetyPolicy.ts';
import type {
  ApplianceDTO,
  HouseholdDTO,
  HouseholdStateDTO,
  OccupancyMode,
  TariffMode,
  TariffSlab,
} from '../lib/types.ts';

function wrapDbError(label: string, error: unknown): never {
  console.error(`${label}:`, error);
  throw new Error('Database operation failed. Please try again later.', { cause: error });
}

function parseCustomSlabs(raw: string | null): TariffSlab[] {
  if (!raw) return DEFAULT_CUSTOM_SLABS;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_CUSTOM_SLABS;
  } catch {
    return DEFAULT_CUSTOM_SLABS;
  }
}

export async function getOrCreateUserAndHousehold(
  uid: string,
  email: string,
  displayName?: string | null,
) {
  try {
    const userRows = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName ?? null,
        pseudonym: `TN-${uid.slice(0, 4).toUpperCase()}`,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          updatedAt: new Date(),
        },
      })
      .returning();

    const user = userRows[0];

    const householdRows = await db
      .select()
      .from(households)
      .where(eq(households.userId, user.id));

    let household = householdRows[0];
    if (!household) {
      const inserted = await db
        .insert(households)
        .values({
          userId: user.id,
          name: 'My Home',
          city: 'Chennai',
          state: 'Tamil Nadu',
          tariffMode: 'tnpdcl_lt1a',
          flatRateInr: 6.5,
          dutyPct: 5,
          monthlyTargetInr: 2200,
          occupancyMode: 'home',
          emergencyStop: false,
          hasLoadedSample: false,
        })
        .onConflictDoNothing()
        .returning();
      household =
        inserted[0] ??
        (await db.select().from(households).where(eq(households.userId, user.id)))[0];
    }

    return { user, household };
  } catch (error) {
    wrapDbError('getOrCreateUserAndHousehold failed', error);
  }
}

export async function getHouseholdState(
  uid: string,
  email: string,
  displayName?: string | null,
): Promise<HouseholdStateDTO> {
  const { user, household } = await getOrCreateUserAndHousehold(uid, email, displayName);

  try {
    const [roomRows, applianceRows, recRows, challengeRows, ruleRows, logRows, consentRows] =
      await Promise.all([
        db.select().from(rooms).where(eq(rooms.householdId, household.id)).orderBy(rooms.id),
        db
          .select()
          .from(appliances)
          .where(eq(appliances.householdId, household.id))
          .orderBy(appliances.id),
        db
          .select()
          .from(recommendationActions)
          .where(eq(recommendationActions.householdId, household.id)),
        db
          .select()
          .from(challengeProgress)
          .where(eq(challengeProgress.householdId, household.id)),
        db
          .select()
          .from(automationRules)
          .where(eq(automationRules.householdId, household.id)),
        db
          .select()
          .from(executionLogs)
          .where(eq(executionLogs.householdId, household.id))
          .orderBy(desc(executionLogs.createdAt))
          .limit(20),
        db.select().from(privacyConsents).where(eq(privacyConsents.userId, user.id)),
      ]);

    const householdDto: HouseholdDTO = {
      id: household.id,
      name: household.name,
      city: household.city,
      state: household.state,
      tariffMode: household.tariffMode as TariffMode,
      flatRateInr: household.flatRateInr,
      customSlabs: parseCustomSlabs(household.customSlabsJson),
      dutyPct: household.dutyPct,
      monthlyTargetInr: household.monthlyTargetInr,
      occupancyMode: household.occupancyMode as OccupancyMode,
      emergencyStop: household.emergencyStop,
      hasLoadedSample: household.hasLoadedSample,
    };

    return {
      user: {
        id: user.id,
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        pseudonym: user.pseudonym,
        aiEnabled: user.aiEnabled,
        communityOptIn: user.communityOptIn,
      },
      household: householdDto,
      rooms: roomRows.map((r) => ({
        id: r.id,
        householdId: r.householdId,
        name: r.name,
        roomType: r.roomType,
      })),
      appliances: applianceRows.map((a) => ({
        id: a.id,
        roomId: a.roomId,
        householdId: a.householdId,
        name: a.name,
        category: a.category,
        brand: a.brand,
        modelNumber: a.modelNumber,
        beeStars: a.beeStars,
        capacityLabel: a.capacityLabel,
        ageYears: a.ageYears,
        ratedWatts: a.ratedWatts,
        loadFactor: a.loadFactor,
        dailyHours: a.dailyHours,
        daysPerMonth: a.daysPerMonth,
        annualKwhRated: a.annualKwhRated,
        warrantyInfo: a.warrantyInfo,
        ratingPeriod: a.ratingPeriod,
        sourceName: a.sourceName,
        sourceUrl: a.sourceUrl,
        retrievedAt: a.retrievedAt,
        verificationStatus: a.verificationStatus as ApplianceDTO['verificationStatus'],
        confidenceLevel: a.confidenceLevel as ApplianceDTO['confidenceLevel'],
        isEssentialLocked: a.isEssentialLocked || NEVER_DISCONNECT_CATEGORIES.has(a.category),
        smartPlugSupported: a.smartPlugSupported,
      })),
      appliedRecommendations: recRows.filter((r) => r.status === 'applied').map((r) => r.recKey),
      completedChallenges: challengeRows.filter((c) => c.completed).map((c) => c.challengeKey),
      automationRules: ruleRows.map((r) => ({
        id: r.id,
        householdId: r.householdId,
        applianceId: r.applianceId,
        action: r.action,
        requireAway: r.requireAway,
        enabled: r.enabled,
        userApprovedAt: r.userApprovedAt ? r.userApprovedAt.toISOString() : null,
      })),
      executionLogs: logRows.map((l) => ({
        id: l.id,
        householdId: l.householdId,
        applianceName: l.applianceName,
        action: l.action,
        outcome: l.outcome as 'allowed' | 'blocked',
        reason: l.reason,
        createdAt: l.createdAt.toISOString(),
      })),
      consents: consentRows.map((c) => ({
        consentType: c.consentType,
        granted: c.granted,
        updatedAt: c.updatedAt.toISOString(),
      })),
    };
  } catch (error) {
    wrapDbError('getHouseholdState failed', error);
  }
}

export async function seedSampleChennaiHousehold(uid: string, email: string) {
  const { household } = await getOrCreateUserAndHousehold(uid, email);
  try {
    const existingRooms = await db
      .select()
      .from(rooms)
      .where(eq(rooms.householdId, household.id));
    if (existingRooms.length > 0) return;

    const insertedRooms = await db
      .insert(rooms)
      .values([
        { householdId: household.id, name: 'Living Room', roomType: 'living' },
        { householdId: household.id, name: 'Master Bedroom', roomType: 'bedroom' },
        { householdId: household.id, name: 'Kitchen', roomType: 'kitchen' },
        { householdId: household.id, name: 'Bathroom', roomType: 'bathroom' },
        { householdId: household.id, name: 'Utility', roomType: 'utility' },
      ])
      .returning();

    const byType = new Map(insertedRooms.map((r) => [r.roomType, r.id]));

    await db.insert(appliances).values([
      {
        householdId: household.id,
        roomId: byType.get('bedroom')!,
        name: 'Split Inverter AC',
        category: 'ac',
        brand: 'LG',
        modelNumber: null,
        beeStars: 3,
        capacityLabel: '1.5 Ton',
        ageYears: 3,
        ratedWatts: 1550,
        loadFactor: 0.7,
        dailyHours: 7,
        daysPerMonth: 30,
        verificationStatus: 'estimated',
        confidenceLevel: 'medium',
        isEssentialLocked: false,
        smartPlugSupported: true,
      },
      {
        householdId: household.id,
        roomId: byType.get('kitchen')!,
        name: 'Double-Door Refrigerator',
        category: 'refrigerator',
        brand: 'Samsung',
        modelNumber: null,
        beeStars: 3,
        capacityLabel: '253 L',
        ageYears: 4,
        ratedWatts: 165,
        loadFactor: 0.42,
        dailyHours: 24,
        daysPerMonth: 30,
        verificationStatus: 'user_provided',
        confidenceLevel: 'medium',
        isEssentialLocked: true,
        smartPlugSupported: false,
      },
      {
        householdId: household.id,
        roomId: byType.get('living')!,
        name: 'Smart LED Television',
        category: 'television',
        brand: 'Sony',
        modelNumber: null,
        beeStars: null,
        capacityLabel: '43 inch',
        ageYears: 2,
        ratedWatts: 95,
        loadFactor: 0.9,
        dailyHours: 4.5,
        daysPerMonth: 30,
        verificationStatus: 'estimated',
        confidenceLevel: 'medium',
        isEssentialLocked: false,
        smartPlugSupported: true,
      },
      {
        householdId: household.id,
        roomId: byType.get('living')!,
        name: 'Ceiling Fan (Living)',
        category: 'fan',
        brand: 'Crompton',
        modelNumber: null,
        beeStars: 1,
        capacityLabel: '1200 mm',
        ageYears: 5,
        ratedWatts: 75,
        loadFactor: 0.95,
        dailyHours: 14,
        daysPerMonth: 30,
        verificationStatus: 'user_provided',
        confidenceLevel: 'medium',
        isEssentialLocked: false,
        smartPlugSupported: false,
      },
      {
        householdId: household.id,
        roomId: byType.get('bathroom')!,
        name: 'Instant Water Heater',
        category: 'geyser',
        brand: 'AO Smith',
        modelNumber: null,
        beeStars: 4,
        capacityLabel: '15 L',
        ageYears: 2,
        ratedWatts: 2000,
        loadFactor: 0.95,
        dailyHours: 0.6,
        daysPerMonth: 30,
        verificationStatus: 'estimated',
        confidenceLevel: 'medium',
        isEssentialLocked: false,
        smartPlugSupported: false,
      },
      {
        householdId: household.id,
        roomId: byType.get('utility')!,
        name: 'Front-Load Washing Machine',
        category: 'washing_machine',
        brand: 'Bosch',
        modelNumber: null,
        beeStars: 5,
        capacityLabel: '7 kg',
        ageYears: 2,
        ratedWatts: 480,
        loadFactor: 0.85,
        dailyHours: 1,
        daysPerMonth: 22,
        verificationStatus: 'user_provided',
        confidenceLevel: 'medium',
        isEssentialLocked: false,
        smartPlugSupported: false,
      },
      {
        householdId: household.id,
        roomId: byType.get('living')!,
        name: 'Living Room LED Lights',
        category: 'lighting',
        brand: 'Philips',
        modelNumber: null,
        beeStars: null,
        capacityLabel: '36 W total',
        ageYears: 1,
        ratedWatts: 36,
        loadFactor: 1,
        dailyHours: 6,
        daysPerMonth: 30,
        verificationStatus: 'user_provided',
        confidenceLevel: 'high',
        isEssentialLocked: false,
        smartPlugSupported: true,
      },
      {
        householdId: household.id,
        roomId: byType.get('living')!,
        name: 'Wi-Fi Router',
        category: 'router',
        brand: 'TP-Link',
        modelNumber: null,
        beeStars: null,
        capacityLabel: 'Dual-band',
        ageYears: 2,
        ratedWatts: 12,
        loadFactor: 1,
        dailyHours: 24,
        daysPerMonth: 30,
        verificationStatus: 'estimated',
        confidenceLevel: 'high',
        isEssentialLocked: true,
        smartPlugSupported: false,
      },
    ]);

    await db
      .update(households)
      .set({
        name: 'Chennai Family Home (Sample)',
        city: 'Chennai',
        state: 'Tamil Nadu',
        tariffMode: 'tnpdcl_lt1a',
        monthlyTargetInr: 1400,
        hasLoadedSample: true,
        updatedAt: new Date(),
      })
      .where(eq(households.id, household.id));
  } catch (error) {
    wrapDbError('seedSampleChennaiHousehold failed', error);
  }
}

export async function updateHouseholdSettings(
  uid: string,
  email: string,
  patch: Partial<{
    name: string;
    city: string;
    state: string;
    tariffMode: TariffMode;
    flatRateInr: number;
    customSlabs: TariffSlab[];
    dutyPct: number;
    monthlyTargetInr: number;
    occupancyMode: OccupancyMode;
    emergencyStop: boolean;
    pseudonym: string;
    aiEnabled: boolean;
    communityOptIn: boolean;
  }>,
) {
  const { user, household } = await getOrCreateUserAndHousehold(uid, email);
  try {
    if (
      patch.pseudonym !== undefined ||
      patch.aiEnabled !== undefined ||
      patch.communityOptIn !== undefined
    ) {
      await db
        .update(users)
        .set({
          ...(patch.pseudonym !== undefined ? { pseudonym: patch.pseudonym } : {}),
          ...(patch.aiEnabled !== undefined ? { aiEnabled: patch.aiEnabled } : {}),
          ...(patch.communityOptIn !== undefined ? { communityOptIn: patch.communityOptIn } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, user.id));
    }

    const hPatch: Record<string, unknown> = { updatedAt: new Date() };
    if (patch.name !== undefined) hPatch.name = patch.name;
    if (patch.city !== undefined) hPatch.city = patch.city;
    if (patch.state !== undefined) hPatch.state = patch.state;
    if (patch.tariffMode !== undefined) hPatch.tariffMode = patch.tariffMode;
    if (patch.flatRateInr !== undefined) hPatch.flatRateInr = patch.flatRateInr;
    if (patch.customSlabs !== undefined) hPatch.customSlabsJson = JSON.stringify(patch.customSlabs);
    if (patch.dutyPct !== undefined) hPatch.dutyPct = patch.dutyPct;
    if (patch.monthlyTargetInr !== undefined) hPatch.monthlyTargetInr = patch.monthlyTargetInr;
    if (patch.occupancyMode !== undefined) hPatch.occupancyMode = patch.occupancyMode;
    if (patch.emergencyStop !== undefined) hPatch.emergencyStop = patch.emergencyStop;

    await db.update(households).set(hPatch).where(eq(households.id, household.id));
  } catch (error) {
    wrapDbError('updateHouseholdSettings failed', error);
  }
}

export async function createRoom(uid: string, email: string, name: string, roomType: string) {
  const { household } = await getOrCreateUserAndHousehold(uid, email);
  try {
    const inserted = await db
      .insert(rooms)
      .values({ householdId: household.id, name, roomType })
      .returning();
    return inserted[0];
  } catch (error) {
    wrapDbError('createRoom failed', error);
  }
}

export async function deleteRoom(uid: string, email: string, roomId: number) {
  const { household } = await getOrCreateUserAndHousehold(uid, email);
  try {
    await db.delete(rooms).where(and(eq(rooms.id, roomId), eq(rooms.householdId, household.id)));
  } catch (error) {
    wrapDbError('deleteRoom failed', error);
  }
}

export async function createAppliance(
  uid: string,
  email: string,
  payload: Omit<ApplianceDTO, 'id' | 'householdId'>,
) {
  const { household } = await getOrCreateUserAndHousehold(uid, email);
  try {
    const roomCheck = await db
      .select()
      .from(rooms)
      .where(and(eq(rooms.id, payload.roomId), eq(rooms.householdId, household.id)));
    if (!roomCheck[0]) {
      throw new Error('Selected room not found in your household.');
    }

    const locked = payload.isEssentialLocked || NEVER_DISCONNECT_CATEGORIES.has(payload.category);

    const inserted = await db
      .insert(appliances)
      .values({
        householdId: household.id,
        roomId: payload.roomId,
        name: payload.name,
        category: payload.category,
        brand: payload.brand,
        modelNumber: payload.modelNumber,
        beeStars: payload.beeStars,
        capacityLabel: payload.capacityLabel,
        ageYears: payload.ageYears,
        ratedWatts: payload.ratedWatts,
        loadFactor: payload.loadFactor,
        dailyHours: payload.dailyHours,
        daysPerMonth: payload.daysPerMonth,
        annualKwhRated: payload.annualKwhRated,
        warrantyInfo: payload.warrantyInfo,
        ratingPeriod: payload.ratingPeriod,
        sourceName: payload.sourceName,
        sourceUrl: payload.sourceUrl,
        retrievedAt: payload.retrievedAt,
        verificationStatus: payload.verificationStatus,
        confidenceLevel: payload.confidenceLevel,
        isEssentialLocked: locked,
        smartPlugSupported: locked ? false : payload.smartPlugSupported,
      })
      .returning();
    return inserted[0];
  } catch (error) {
    if (error instanceof Error && error.message.includes('not found')) throw error;
    wrapDbError('createAppliance failed', error);
  }
}

export async function updateAppliance(
  uid: string,
  email: string,
  applianceId: number,
  patch: Partial<Omit<ApplianceDTO, 'id' | 'householdId'>>,
) {
  const { household } = await getOrCreateUserAndHousehold(uid, email);
  try {
    const existing = await db
      .select()
      .from(appliances)
      .where(and(eq(appliances.id, applianceId), eq(appliances.householdId, household.id)));
    if (!existing[0]) {
      throw new Error('Appliance not found.');
    }

    const category = patch.category ?? existing[0].category;
    const locked =
      NEVER_DISCONNECT_CATEGORIES.has(category) ||
      (patch.isEssentialLocked ?? existing[0].isEssentialLocked);

    await db
      .update(appliances)
      .set({
        ...patch,
        isEssentialLocked: locked,
        smartPlugSupported: locked
          ? false
          : (patch.smartPlugSupported ?? existing[0].smartPlugSupported),
        updatedAt: new Date(),
      })
      .where(and(eq(appliances.id, applianceId), eq(appliances.householdId, household.id)));
  } catch (error) {
    if (error instanceof Error && error.message.includes('not found')) throw error;
    wrapDbError('updateAppliance failed', error);
  }
}

export async function deleteAppliance(uid: string, email: string, applianceId: number) {
  const { household } = await getOrCreateUserAndHousehold(uid, email);
  try {
    await db
      .delete(appliances)
      .where(and(eq(appliances.id, applianceId), eq(appliances.householdId, household.id)));
  } catch (error) {
    wrapDbError('deleteAppliance failed', error);
  }
}

export async function toggleRecommendationAction(
  uid: string,
  email: string,
  recKey: string,
  applied: boolean,
) {
  const { household } = await getOrCreateUserAndHousehold(uid, email);
  try {
    await db
      .insert(recommendationActions)
      .values({
        householdId: household.id,
        recKey,
        status: applied ? 'applied' : 'open',
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [recommendationActions.householdId, recommendationActions.recKey],
        set: {
          status: applied ? 'applied' : 'open',
          updatedAt: new Date(),
        },
      });
  } catch (error) {
    wrapDbError('toggleRecommendationAction failed', error);
  }
}

export async function toggleChallengeProgress(
  uid: string,
  email: string,
  challengeKey: string,
  completed: boolean,
) {
  const { household } = await getOrCreateUserAndHousehold(uid, email);
  try {
    await db
      .insert(challengeProgress)
      .values({
        householdId: household.id,
        challengeKey,
        completed,
        completedAt: completed ? new Date() : null,
      })
      .onConflictDoUpdate({
        target: [challengeProgress.householdId, challengeProgress.challengeKey],
        set: {
          completed,
          completedAt: completed ? new Date() : null,
        },
      });
  } catch (error) {
    wrapDbError('toggleChallengeProgress failed', error);
  }
}

export async function upsertAutomationRule(
  uid: string,
  email: string,
  applianceId: number,
  enabled: boolean,
  requireAway: boolean,
) {
  const { household } = await getOrCreateUserAndHousehold(uid, email);
  try {
    const appRows = await db
      .select()
      .from(appliances)
      .where(and(eq(appliances.id, applianceId), eq(appliances.householdId, household.id)));
    if (!appRows[0]) throw new Error('Appliance not found.');

    const existing = await db
      .select()
      .from(automationRules)
      .where(
        and(
          eq(automationRules.householdId, household.id),
          eq(automationRules.applianceId, applianceId),
        ),
      );

    if (existing[0]) {
      await db
        .update(automationRules)
        .set({
          enabled,
          requireAway,
          userApprovedAt: enabled ? new Date() : null,
        })
        .where(eq(automationRules.id, existing[0].id));
    } else {
      await db.insert(automationRules).values({
        householdId: household.id,
        applianceId,
        action: 'turn_off',
        requireAway,
        enabled,
        userApprovedAt: enabled ? new Date() : null,
      });
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('not found')) throw error;
    wrapDbError('upsertAutomationRule failed', error);
  }
}

export async function logExecutionAttempt(
  uid: string,
  email: string,
  applianceName: string,
  action: string,
  outcome: 'allowed' | 'blocked',
  reason: string,
) {
  const { household } = await getOrCreateUserAndHousehold(uid, email);
  try {
    await db.insert(executionLogs).values({
      householdId: household.id,
      applianceName,
      action,
      outcome,
      reason,
    });
  } catch (error) {
    wrapDbError('logExecutionAttempt failed', error);
  }
}

export async function recordPrivacyConsent(
  uid: string,
  email: string,
  consentType: string,
  granted: boolean,
) {
  const { user } = await getOrCreateUserAndHousehold(uid, email);
  try {
    await db.insert(privacyConsents).values({
      userId: user.id,
      consentType,
      granted,
      updatedAt: new Date(),
    });
  } catch (error) {
    wrapDbError('recordPrivacyConsent failed', error);
  }
}

export async function deleteAllUserData(uid: string) {
  try {
    await db.delete(users).where(eq(users.uid, uid));
  } catch (error) {
    wrapDbError('deleteAllUserData failed', error);
  }
}
