export type TariffMode = 'tnpdcl_lt1a' | 'custom_slabs' | 'flat_rate';
export type VerificationStatus = 'verified' | 'user_provided' | 'estimated';
export type ConfidenceLevel = 'high' | 'medium' | 'low';
export type OccupancyMode = 'home' | 'away' | 'cooking';

export interface TariffSlab {
  upto: number | null; // null means infinity
  rate: number;
  label: string;
}

export interface HouseholdDTO {
  id: number;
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
  hasLoadedSample: boolean;
}

export interface RoomDTO {
  id: number;
  householdId: number;
  name: string;
  roomType: string;
}

export interface ApplianceDTO {
  id: number;
  roomId: number;
  householdId: number;
  name: string;
  category: string;
  brand: string | null;
  modelNumber: string | null;
  beeStars: number | null;
  capacityLabel: string | null;
  ageYears: number | null;
  ratedWatts: number;
  loadFactor: number;
  dailyHours: number;
  daysPerMonth: number;
  annualKwhRated: number | null;
  warrantyInfo: string | null;
  ratingPeriod: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  retrievedAt: string | null;
  verificationStatus: VerificationStatus;
  confidenceLevel: ConfidenceLevel;
  isEssentialLocked: boolean;
  smartPlugSupported: boolean;
}

export interface AutomationRuleDTO {
  id: number;
  householdId: number;
  applianceId: number;
  action: string;
  requireAway: boolean;
  enabled: boolean;
  userApprovedAt: string | null;
}

export interface ExecutionLogDTO {
  id: number;
  householdId: number;
  applianceName: string;
  action: string;
  outcome: 'allowed' | 'blocked';
  reason: string;
  createdAt: string;
}

export interface UserProfileDTO {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  pseudonym: string;
  aiEnabled: boolean;
  communityOptIn: boolean;
}

export interface HouseholdStateDTO {
  user: UserProfileDTO;
  household: HouseholdDTO;
  rooms: RoomDTO[];
  appliances: ApplianceDTO[];
  appliedRecommendations: string[];
  completedChallenges: string[];
  automationRules: AutomationRuleDTO[];
  executionLogs: ExecutionLogDTO[];
  consents: Array<{ consentType: string; granted: boolean; updatedAt: string }>;
}

export interface ScanResultDTO {
  category: string;
  brandGuess: string | null;
  visibleModelText: string | null;
  visibleBeeStars: number | null;
  visibleCapacity: string | null;
  confidence: ConfidenceLevel;
  evidenceNotes: string;
  needsExactModelConfirmation: boolean;
  followUpQuestions: string[];
}

export interface SpecLookupResultDTO {
  found: boolean;
  brand: string;
  modelNumber: string;
  ratedWatts: number | null;
  annualKwhRated: number | null;
  beeStars: number | null;
  capacityLabel: string | null;
  ratingPeriod: string | null;
  warrantyInfo: string | null;
  confidence: ConfidenceLevel;
  sourceName: string | null;
  sourceUrl: string | null;
  retrievalDate: string;
  notes: string;
  citations: Array<{ title: string; url: string }>;
}

export interface RecommendationDTO {
  key: string;
  title: string;
  applianceId: number | null;
  applianceName: string;
  reason: string;
  instructions: string;
  estMonthlyKwhSaved: number;
  estMonthlyInrSaved: number;
  confidence: ConfidenceLevel;
  category: 'cooling' | 'tariff' | 'habit' | 'upgrade' | 'lighting';
}

export interface ChallengeDTO {
  key: string;
  title: string;
  period: 'weekly' | 'monthly';
  description: string;
  estKwhImpact: number;
  badgeLabel: string;
}

export const APPLIANCE_CATEGORIES = [
  { value: 'ac', label: 'Air Conditioner', defaultWatts: 1500, defaultLoadFactor: 0.72, defaultHours: 6, essential: false },
  { value: 'refrigerator', label: 'Refrigerator', defaultWatts: 180, defaultLoadFactor: 0.45, defaultHours: 24, essential: true },
  { value: 'washing_machine', label: 'Washing Machine', defaultWatts: 500, defaultLoadFactor: 0.85, defaultHours: 1, essential: false },
  { value: 'television', label: 'Television', defaultWatts: 110, defaultLoadFactor: 0.9, defaultHours: 4, essential: false },
  { value: 'fan', label: 'Ceiling Fan', defaultWatts: 75, defaultLoadFactor: 0.95, defaultHours: 12, essential: false },
  { value: 'lighting', label: 'Lighting', defaultWatts: 18, defaultLoadFactor: 1, defaultHours: 6, essential: false },
  { value: 'geyser', label: 'Water Heater (Geyser)', defaultWatts: 2000, defaultLoadFactor: 0.95, defaultHours: 0.75, essential: false },
  { value: 'microwave', label: 'Microwave / Oven', defaultWatts: 1200, defaultLoadFactor: 0.7, defaultHours: 0.4, essential: true },
  { value: 'induction', label: 'Induction Cooktop', defaultWatts: 1800, defaultLoadFactor: 0.65, defaultHours: 1, essential: true },
  { value: 'router', label: 'Wi-Fi Router / Network', defaultWatts: 12, defaultLoadFactor: 1, defaultHours: 24, essential: true },
  { value: 'medical', label: 'Medical Equipment', defaultWatts: 100, defaultLoadFactor: 1, defaultHours: 24, essential: true },
  { value: 'water_purifier', label: 'Water Purifier', defaultWatts: 45, defaultLoadFactor: 0.25, defaultHours: 4, essential: true },
  { value: 'other', label: 'Other Appliance', defaultWatts: 150, defaultLoadFactor: 0.85, defaultHours: 2, essential: false },
] as const;

export const ROOM_TYPES = [
  { value: 'living', label: 'Living Room' },
  { value: 'bedroom', label: 'Bedroom' },
  { value: 'kitchen', label: 'Kitchen' },
  { value: 'bathroom', label: 'Bathroom' },
  { value: 'utility', label: 'Utility / Balcony' },
  { value: 'other', label: 'Other Space' },
] as const;
