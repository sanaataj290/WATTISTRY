import type {
  ApplianceDTO,
  ChallengeDTO,
  HouseholdDTO,
  RecommendationDTO,
  RoomDTO,
  TariffSlab,
} from './types.ts';

export const DEFAULT_CUSTOM_SLABS: TariffSlab[] = [
  { upto: 100, rate: 0, label: '0–100 units' },
  { upto: 250, rate: 4.5, label: '101–250 units' },
  { upto: 500, rate: 6.5, label: '251–500 units' },
  { upto: null, rate: 8.5, label: 'Above 500 units' },
];

export interface SlabBreakdownRow {
  label: string;
  units: number;
  rate: number;
  amount: number;
}

export interface BillResult {
  energyCharge: number;
  dutyAmount: number;
  totalBill: number;
  rows: SlabBreakdownRow[];
  tierLabel: string;
}

/**
 * Computes Tamil Nadu TNPDCL (formerly TANGEDCO) LT-IA domestic bi-monthly telescopic bill.
 * - <= 500 units bi-monthly: 0-200 free, 201-400 ₹4.70, 401-500 ₹6.30
 * - > 500 units bi-monthly: 0-100 free, 101-400 ₹4.70, 401-500 ₹6.30, 501-600 ₹8.40,
 *   601-800 ₹9.45, 801-1000 ₹10.50, >1000 ₹11.55
 */
export function computeTnpdclBiMonthlyBill(biMonthlyUnits: number, dutyPct = 5): BillResult {
  const units = Math.max(0, biMonthlyUnits);
  const slabs: TariffSlab[] =
    units <= 500
      ? [
          { upto: 200, rate: 0, label: '0–200 units (subsidized)' },
          { upto: 400, rate: 4.7, label: '201–400 units' },
          { upto: 500, rate: 6.3, label: '401–500 units' },
        ]
      : [
          { upto: 100, rate: 0, label: '0–100 units (subsidized)' },
          { upto: 400, rate: 4.7, label: '101–400 units' },
          { upto: 500, rate: 6.3, label: '401–500 units' },
          { upto: 600, rate: 8.4, label: '501–600 units' },
          { upto: 800, rate: 9.45, label: '601–800 units' },
          { upto: 1000, rate: 10.5, label: '801–1,000 units' },
          { upto: null, rate: 11.55, label: 'Above 1,000 units' },
        ];

  const rows: SlabBreakdownRow[] = [];
  let prev = 0;
  let energyCharge = 0;

  for (const slab of slabs) {
    if (units <= prev) break;
    const upper = slab.upto ?? units;
    const slabUnits = Math.min(units, upper) - prev;
    if (slabUnits > 0) {
      const amount = slabUnits * slab.rate;
      energyCharge += amount;
      rows.push({
        label: slab.label,
        units: Number(slabUnits.toFixed(1)),
        rate: slab.rate,
        amount: Number(amount.toFixed(2)),
      });
    }
    prev = upper;
  }

  const dutyAmount = energyCharge * (Math.max(0, dutyPct) / 100);
  return {
    energyCharge: Number(energyCharge.toFixed(2)),
    dutyAmount: Number(dutyAmount.toFixed(2)),
    totalBill: Number((energyCharge + dutyAmount).toFixed(2)),
    rows,
    tierLabel: units <= 500 ? 'TNPDCL LT-IA (≤ 500 bi-monthly)' : 'TNPDCL LT-IA (> 500 bi-monthly)',
  };
}

export function computeMonthlyBill(monthlyUnits: number, household: HouseholdDTO): BillResult {
  const units = Math.max(0, monthlyUnits);
  const dutyPct = Math.max(0, household.dutyPct ?? 5);

  if (household.tariffMode === 'tnpdcl_lt1a') {
    const bi = computeTnpdclBiMonthlyBill(units * 2, dutyPct);
    return {
      energyCharge: Number((bi.energyCharge / 2).toFixed(2)),
      dutyAmount: Number((bi.dutyAmount / 2).toFixed(2)),
      totalBill: Number((bi.totalBill / 2).toFixed(2)),
      rows: bi.rows.map((r) => ({
        ...r,
        units: Number((r.units / 2).toFixed(1)),
        amount: Number((r.amount / 2).toFixed(2)),
      })),
      tierLabel: bi.tierLabel,
    };
  }

  if (household.tariffMode === 'flat_rate') {
    const rate = Math.max(0, household.flatRateInr);
    const energyCharge = units * rate;
    const dutyAmount = energyCharge * (dutyPct / 100);
    return {
      energyCharge: Number(energyCharge.toFixed(2)),
      dutyAmount: Number(dutyAmount.toFixed(2)),
      totalBill: Number((energyCharge + dutyAmount).toFixed(2)),
      rows: [
        {
          label: 'All units (flat rate)',
          units: Number(units.toFixed(1)),
          rate,
          amount: Number(energyCharge.toFixed(2)),
        },
      ],
      tierLabel: 'Flat tariff rate',
    };
  }

  const slabs =
    household.customSlabs && household.customSlabs.length > 0
      ? household.customSlabs
      : DEFAULT_CUSTOM_SLABS;
  const rows: SlabBreakdownRow[] = [];
  let prev = 0;
  let energyCharge = 0;

  for (const slab of slabs) {
    if (units <= prev) break;
    const upper = slab.upto ?? units;
    const slabUnits = Math.min(units, upper) - prev;
    if (slabUnits > 0) {
      const amount = slabUnits * slab.rate;
      energyCharge += amount;
      rows.push({
        label: slab.label,
        units: Number(slabUnits.toFixed(1)),
        rate: slab.rate,
        amount: Number(amount.toFixed(2)),
      });
    }
    prev = upper;
  }

  const dutyAmount = energyCharge * (dutyPct / 100);
  return {
    energyCharge: Number(energyCharge.toFixed(2)),
    dutyAmount: Number(dutyAmount.toFixed(2)),
    totalBill: Number((energyCharge + dutyAmount).toFixed(2)),
    rows,
    tierLabel: 'Custom monthly slabs',
  };
}

export function estimateApplianceKwh(appliance: Pick<ApplianceDTO, 'ratedWatts' | 'dailyHours' | 'loadFactor' | 'daysPerMonth'>) {
  const dailyKwh =
    (Math.max(0, appliance.ratedWatts) / 1000) *
    Math.max(0, appliance.dailyHours) *
    Math.min(1, Math.max(0.05, appliance.loadFactor));
  const monthlyKwh = dailyKwh * Math.min(31, Math.max(1, appliance.daysPerMonth));
  return {
    dailyKwh: Number(dailyKwh.toFixed(2)),
    weeklyKwh: Number((dailyKwh * 7).toFixed(2)),
    monthlyKwh: Number(monthlyKwh.toFixed(2)),
  };
}

export interface HouseholdSummary {
  totalDailyKwh: number;
  totalWeeklyKwh: number;
  totalMonthlyKwh: number;
  projectedBiMonthlyKwh: number;
  bill: BillResult;
  biMonthlyBill: BillResult | null;
  effectiveRatePerKwh: number;
  subsidyCliffAlert: {
    active: boolean;
    status: 'approaching' | 'exceeded';
    unitsDelta: number;
    biMonthlyJumpInr: number;
    message: string;
  } | null;
  applianceEstimates: Array<
    ApplianceDTO & {
      dailyKwh: number;
      weeklyKwh: number;
      monthlyKwh: number;
      sharePct: number;
      estimatedMonthlyInr: number;
      roomName: string;
    }
  >;
  roomTotals: Array<{
    roomId: number;
    roomName: string;
    roomType: string;
    applianceCount: number;
    monthlyKwh: number;
    estimatedMonthlyInr: number;
    sharePct: number;
  }>;
}

export function summarizeHousehold(
  household: HouseholdDTO,
  rooms: RoomDTO[],
  appliances: ApplianceDTO[],
): HouseholdSummary {
  const roomMap = new Map(rooms.map((r) => [r.id, r]));

  let totalDailyKwh = 0;
  let totalMonthlyKwh = 0;

  const rawItems = appliances.map((a) => {
    const est = estimateApplianceKwh(a);
    totalDailyKwh += est.dailyKwh;
    totalMonthlyKwh += est.monthlyKwh;
    return { appliance: a, ...est };
  });

  const bill = computeMonthlyBill(totalMonthlyKwh, household);
  const biMonthlyBill =
    household.tariffMode === 'tnpdcl_lt1a'
      ? computeTnpdclBiMonthlyBill(totalMonthlyKwh * 2, household.dutyPct)
      : null;

  const effectiveRatePerKwh = totalMonthlyKwh > 0 ? bill.totalBill / totalMonthlyKwh : 0;

  const applianceEstimates = rawItems
    .map(({ appliance, dailyKwh, weeklyKwh, monthlyKwh }) => {
      const sharePct = totalMonthlyKwh > 0 ? (monthlyKwh / totalMonthlyKwh) * 100 : 0;
      const estimatedMonthlyInr = monthlyKwh * effectiveRatePerKwh;
      return {
        ...appliance,
        dailyKwh,
        weeklyKwh,
        monthlyKwh,
        sharePct: Number(sharePct.toFixed(1)),
        estimatedMonthlyInr: Number(estimatedMonthlyInr.toFixed(0)),
        roomName: roomMap.get(appliance.roomId)?.name ?? 'Unassigned',
      };
    })
    .sort((a, b) => b.monthlyKwh - a.monthlyKwh);

  const roomTotals = rooms
    .map((r) => {
      const items = applianceEstimates.filter((a) => a.roomId === r.id);
      const monthlyKwh = items.reduce((sum, i) => sum + i.monthlyKwh, 0);
      const estimatedMonthlyInr = items.reduce((sum, i) => sum + i.estimatedMonthlyInr, 0);
      return {
        roomId: r.id,
        roomName: r.name,
        roomType: r.roomType,
        applianceCount: items.length,
        monthlyKwh: Number(monthlyKwh.toFixed(1)),
        estimatedMonthlyInr: Math.round(estimatedMonthlyInr),
        sharePct: totalMonthlyKwh > 0 ? Number(((monthlyKwh / totalMonthlyKwh) * 100).toFixed(1)) : 0,
      };
    })
    .sort((a, b) => b.monthlyKwh - a.monthlyKwh);

  let subsidyCliffAlert: HouseholdSummary['subsidyCliffAlert'] = null;
  const biMonthlyUnits = totalMonthlyKwh * 2;
  if (household.tariffMode === 'tnpdcl_lt1a' && biMonthlyUnits > 0) {
    const billAt500 = computeTnpdclBiMonthlyBill(500, household.dutyPct).totalBill;
    const billAt501 = computeTnpdclBiMonthlyBill(501, household.dutyPct).totalBill;
    const cliffJump = Math.round(billAt501 - billAt500);
    if (biMonthlyUnits > 500 && biMonthlyUnits <= 640) {
      const over = Math.ceil(biMonthlyUnits - 500);
      subsidyCliffAlert = {
        active: true,
        status: 'exceeded',
        unitsDelta: over,
        biMonthlyJumpInr: cliffJump,
        message: `You are ${over} units past TNPDCL's 500-unit bi-monthly subsidy threshold, losing 100 free units (about ₹${cliffJump} extra per 2-month cycle).`,
      };
    } else if (biMonthlyUnits >= 420 && biMonthlyUnits <= 500) {
      const left = Math.max(0, Math.floor(500 - biMonthlyUnits));
      subsidyCliffAlert = {
        active: true,
        status: 'approaching',
        unitsDelta: left,
        biMonthlyJumpInr: cliffJump,
        message: `${left} bi-monthly units below TNPDCL's 500-unit cliff. Staying under preserves 200 free units and avoids a ₹${cliffJump} jump.`,
      };
    }
  }

  return {
    totalDailyKwh: Number(totalDailyKwh.toFixed(1)),
    totalWeeklyKwh: Number((totalDailyKwh * 7).toFixed(1)),
    totalMonthlyKwh: Number(totalMonthlyKwh.toFixed(1)),
    projectedBiMonthlyKwh: Number(biMonthlyUnits.toFixed(1)),
    bill,
    biMonthlyBill,
    effectiveRatePerKwh: Number(effectiveRatePerKwh.toFixed(2)),
    subsidyCliffAlert,
    applianceEstimates,
    roomTotals,
  };
}

export function marginalMonthlySavingsInr(
  monthlyUnitsSaved: number,
  currentMonthlyKwh: number,
  household: HouseholdDTO,
): number {
  const before = computeMonthlyBill(currentMonthlyKwh, household).totalBill;
  const after = computeMonthlyBill(Math.max(0, currentMonthlyKwh - monthlyUnitsSaved), household).totalBill;
  return Math.max(0, Math.round(before - after));
}

export function generateRecommendations(
  household: HouseholdDTO,
  summary: HouseholdSummary,
): RecommendationDTO[] {
  const recs: RecommendationDTO[] = [];
  const totalKwh = summary.totalMonthlyKwh;
  if (totalKwh <= 0) return recs;

  const acs = summary.applianceEstimates.filter((a) => a.category === 'ac');
  for (const ac of acs.slice(0, 2)) {
    const savedKwh = Number((ac.monthlyKwh * 0.12).toFixed(1));
    const savedInr = marginalMonthlySavingsInr(savedKwh, totalKwh, household);
    if (savedKwh >= 5) {
      recs.push({
        key: `ac-setpoint-${ac.id}`,
        title: `Raise ${ac.name} setpoint from 24°C to 26°C`,
        applianceId: ac.id,
        applianceName: ac.name,
        reason: `${ac.name} accounts for ${ac.sharePct}% of your estimated monthly usage (${ac.monthlyKwh} kWh).`,
        instructions:
          'Set the AC to 26°C with a ceiling fan on low speed. Clean the dust filter every two weeks so the compressor cycles less often.',
        estMonthlyKwhSaved: savedKwh,
        estMonthlyInrSaved: savedInr,
        confidence: ac.verificationStatus === 'verified' ? 'medium' : 'low',
        category: 'cooling',
      });
    }

    if (ac.dailyHours >= 5) {
      const hourSavedKwh = Number(((ac.ratedWatts / 1000) * ac.loadFactor * ac.daysPerMonth).toFixed(1));
      const hourSavedInr = marginalMonthlySavingsInr(hourSavedKwh, totalKwh, household);
      recs.push({
        key: `ac-timer-${ac.id}`,
        title: `Trim 1 hour/day from ${ac.name} using sleep timer`,
        applianceId: ac.id,
        applianceName: ac.name,
        reason: `Running ${ac.dailyHours} hrs/day drives a large share of your peak slab cost.`,
        instructions:
          'Use the built-in off-timer 1 hour before waking while keeping the room sealed and fan running softly.',
        estMonthlyKwhSaved: hourSavedKwh,
        estMonthlyInrSaved: hourSavedInr,
        confidence: 'medium',
        category: 'habit',
      });
    }
  }

  const geyser = summary.applianceEstimates.find((a) => a.category === 'geyser');
  if (geyser && geyser.dailyHours >= 0.4) {
    const savedKwh = Number((geyser.monthlyKwh * 0.25).toFixed(1));
    const savedInr = marginalMonthlySavingsInr(savedKwh, totalKwh, household);
    if (savedKwh >= 3) {
      recs.push({
        key: `geyser-trim-${geyser.id}`,
        title: `Switch off ${geyser.name} immediately after heating`,
        applianceId: geyser.id,
        applianceName: geyser.name,
        reason: `Water heaters draw high wattage (${geyser.ratedWatts} W); leaving them on standby causes repeated reheating cycles.`,
        instructions:
          'Heat water 15 minutes before use and switch off the wall switch after bathing instead of leaving it idle.',
        estMonthlyKwhSaved: savedKwh,
        estMonthlyInrSaved: savedInr,
        confidence: 'medium',
        category: 'habit',
      });
    }
  }

  const fridge = summary.applianceEstimates.find((a) => a.category === 'refrigerator');
  if (fridge) {
    const savedKwh = Number((fridge.monthlyKwh * 0.08).toFixed(1));
    const savedInr = marginalMonthlySavingsInr(savedKwh, totalKwh, household);
    if (savedKwh >= 2) {
      recs.push({
        key: `fridge-care-${fridge.id}`,
        title: `Optimize ${fridge.name} cooling & rear clearance`,
        applianceId: fridge.id,
        applianceName: fridge.name,
        reason: `Refrigerators run continuously every day (${fridge.monthlyKwh} kWh/mo estimated). Never shut off power automatically.`,
        instructions:
          'Keep 4°C fridge / -18°C freezer, allow hot food to cool first, leave 10 cm clearance behind the coils, and check door gasket seals.',
        estMonthlyKwhSaved: savedKwh,
        estMonthlyInrSaved: savedInr,
        confidence: 'low',
        category: 'habit',
      });
    }
  }

  const oldFans = summary.applianceEstimates.filter((a) => a.category === 'fan' && a.ratedWatts >= 60);
  if (oldFans.length > 0) {
    const fan = oldFans[0];
    const bldcWatts = 28;
    const savedWatts = Math.max(0, fan.ratedWatts - bldcWatts);
    const savedKwh = Number(((savedWatts / 1000) * fan.dailyHours * fan.daysPerMonth).toFixed(1));
    const savedInr = marginalMonthlySavingsInr(savedKwh, totalKwh, household);
    if (savedKwh >= 4) {
      recs.push({
        key: `fan-bldc-${fan.id}`,
        title: `Consider a BLDC upgrade for ${fan.name}`,
        applianceId: fan.id,
        applianceName: fan.name,
        reason: `Standard fans rated around ${fan.ratedWatts} W draw more than double a 28 W BLDC fan across ${fan.dailyHours} hrs/day.`,
        instructions:
          'Compare upfront upgrade cost (~₹2,800–₹3,500) against monthly bill savings in the Appliance Detail ROI calculator before replacing.',
        estMonthlyKwhSaved: savedKwh,
        estMonthlyInrSaved: savedInr,
        confidence: 'medium',
        category: 'upgrade',
      });
    }
  }

  if (summary.subsidyCliffAlert?.status === 'exceeded') {
    const neededMonthly = Number((summary.subsidyCliffAlert.unitsDelta / 2).toFixed(1));
    const billDrop = Math.round(
      computeMonthlyBill(totalKwh, household).totalBill -
        computeMonthlyBill(250, household).totalBill,
    );
    recs.unshift({
      key: 'tnpdcl-cliff-500',
      title: `Drop ${neededMonthly} kWh/month to reclaim 100 free TNPDCL units`,
      applianceId: null,
      applianceName: 'Whole Household',
      reason: summary.subsidyCliffAlert.message,
      instructions:
        'Combine a slight AC setpoint increase with trimming standby water-heater or evening lighting hours to finish under 500 units per 2-month billing cycle.',
      estMonthlyKwhSaved: neededMonthly,
      estMonthlyInrSaved: Math.max(0, billDrop),
      confidence: 'high',
      category: 'tariff',
    });
  }

  const lights = summary.applianceEstimates.filter((a) => a.category === 'lighting');
  if (lights.length > 0) {
    const totalLightKwh = lights.reduce((s, l) => s + l.monthlyKwh, 0);
    const savedKwh = Number((totalLightKwh * 0.2).toFixed(1));
    const savedInr = marginalMonthlySavingsInr(savedKwh, totalKwh, household);
    if (savedKwh >= 1.5) {
      recs.push({
        key: 'lighting-daylight',
        title: 'Trim unnecessary daytime & empty-room lighting',
        applianceId: lights[0].id,
        applianceName: 'Home Lighting',
        reason: `Estimated lighting usage is ${totalLightKwh.toFixed(1)} kWh/month.`,
        instructions: 'Use natural daylight in the morning and switch off room lights immediately when leaving.',
        estMonthlyKwhSaved: savedKwh,
        estMonthlyInrSaved: savedInr,
        confidence: 'low',
        category: 'lighting',
      });
    }
  }

  return recs;
}

export function calculateUpgradeRoi(
  currentAppliance: ApplianceDTO,
  newWatts: number,
  upgradeCostInr: number,
  effectiveRatePerKwh: number,
) {
  const current = estimateApplianceKwh(currentAppliance).monthlyKwh;
  const replacement = estimateApplianceKwh({
    ratedWatts: newWatts,
    dailyHours: currentAppliance.dailyHours,
    loadFactor: currentAppliance.loadFactor,
    daysPerMonth: currentAppliance.daysPerMonth,
  }).monthlyKwh;
  const monthlyKwhSaved = Math.max(0, Number((current - replacement).toFixed(2)));
  const monthlyInrSaved = Math.round(monthlyKwhSaved * Math.max(0, effectiveRatePerKwh));
  const paybackMonths = monthlyInrSaved > 0 ? Math.ceil(upgradeCostInr / monthlyInrSaved) : null;
  return { currentKwh: current, replacementKwh: replacement, monthlyKwhSaved, monthlyInrSaved, paybackMonths };
}

export const CHALLENGES_CATALOG: ChallengeDTO[] = [
  {
    key: 'verify-3-appliances',
    title: 'Verify 3 appliance specs',
    period: 'weekly',
    description: 'Replace rough estimates with exact model labels or user-confirmed ratings for any three appliances.',
    estKwhImpact: 0,
    badgeLabel: 'Clarity First',
  },
  {
    key: 'ac-26c-week',
    title: 'Try 26°C cooling for 7 evenings',
    period: 'weekly',
    description: 'Pair a 26°C AC setting with gentle fan airflow to reduce compressor run time without losing comfort.',
    estKwhImpact: 6,
    badgeLabel: 'Steady Cooling',
  },
  {
    key: 'no-standby-geyser',
    title: 'Zero idle water-heater hours',
    period: 'weekly',
    description: 'Turn off the water heater right after heating rather than letting it reheat through the day.',
    estKwhImpact: 5,
    badgeLabel: 'No Standby Waste',
  },
  {
    key: 'under-500-cycle',
    title: 'Stay below 500 bi-monthly units',
    period: 'monthly',
    description: 'Keep your projected two-month Tamil Nadu cycle within the subsidized tier when realistic for your home.',
    estKwhImpact: 20,
    badgeLabel: 'Slab Guardian',
  },
  {
    key: 'monthly-target-hit',
    title: 'Meet your household bill target',
    period: 'monthly',
    description: 'Apply practical habits and efficiency adjustments until projected spending meets or beats your monthly goal.',
    estKwhImpact: 18,
    badgeLabel: 'Target Met',
  },
];

export const COMMUNITY_BENCHMARKS = [
  { pseudonym: 'Adyar-Home', pctReduced: 16.4, city: 'Chennai' },
  { pseudonym: 'Madurai-Breeze', pctReduced: 13.8, city: 'Madurai' },
  { pseudonym: 'Kovai-Solar', pctReduced: 11.2, city: 'Coimbatore' },
  { pseudonym: 'Trichy-Quiet', pctReduced: 9.5, city: 'Tiruchirappalli' },
  { pseudonym: 'Salem-Saver', pctReduced: 7.9, city: 'Salem' },
];

export function formatInr(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

export function getApplianceImage(category: string): string | null {
  switch (category) {
    case 'ac':
      return '/src/assets/images/wattistry_ac_unit_1798555961682.jpg';
    case 'refrigerator':
      return '/src/assets/images/wattistry_fridge_1798555962995.jpg';
    case 'washing_machine':
      return '/src/assets/images/wattistry_washer_1798555963078.jpg';
    case 'television':
      return '/src/assets/images/wattistry_living_tv_1798555963269.jpg';
    default:
      return null;
  }
}
