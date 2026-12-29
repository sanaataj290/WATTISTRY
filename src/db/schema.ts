import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  pseudonym: text('pseudonym').notNull().default('TN-Saver'),
  aiEnabled: boolean('ai_enabled').notNull().default(true),
  communityOptIn: boolean('community_opt_in').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const households = pgTable('households', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  name: text('name').notNull().default('My Home'),
  city: text('city').notNull().default('Chennai'),
  state: text('state').notNull().default('Tamil Nadu'),
  tariffMode: text('tariff_mode').notNull().default('tnpdcl_lt1a'),
  flatRateInr: real('flat_rate_inr').notNull().default(6.5),
  customSlabsJson: text('custom_slabs_json'),
  dutyPct: real('duty_pct').notNull().default(5),
  monthlyTargetInr: real('monthly_target_inr').notNull().default(3200),
  occupancyMode: text('occupancy_mode').notNull().default('home'),
  emergencyStop: boolean('emergency_stop').notNull().default(false),
  hasLoadedSample: boolean('has_loaded_sample').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const rooms = pgTable('rooms', {
  id: serial('id').primaryKey(),
  householdId: integer('household_id')
    .references(() => households.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  roomType: text('room_type').notNull().default('other'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const appliances = pgTable('appliances', {
  id: serial('id').primaryKey(),
  roomId: integer('room_id')
    .references(() => rooms.id, { onDelete: 'cascade' })
    .notNull(),
  householdId: integer('household_id')
    .references(() => households.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  brand: text('brand'),
  modelNumber: text('model_number'),
  beeStars: integer('bee_stars'),
  capacityLabel: text('capacity_label'),
  ageYears: real('age_years'),
  ratedWatts: real('rated_watts').notNull(),
  loadFactor: real('load_factor').notNull().default(1),
  dailyHours: real('daily_hours').notNull().default(1),
  daysPerMonth: integer('days_per_month').notNull().default(30),
  annualKwhRated: real('annual_kwh_rated'),
  warrantyInfo: text('warranty_info'),
  ratingPeriod: text('rating_period'),
  sourceName: text('source_name'),
  sourceUrl: text('source_url'),
  retrievedAt: text('retrieved_at'),
  verificationStatus: text('verification_status').notNull().default('estimated'),
  confidenceLevel: text('confidence_level').notNull().default('medium'),
  isEssentialLocked: boolean('is_essential_locked').notNull().default(false),
  smartPlugSupported: boolean('smart_plug_supported').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const recommendationActions = pgTable(
  'recommendation_actions',
  {
    id: serial('id').primaryKey(),
    householdId: integer('household_id')
      .references(() => households.id, { onDelete: 'cascade' })
      .notNull(),
    recKey: text('rec_key').notNull(),
    status: text('status').notNull().default('applied'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('rec_household_key_idx').on(table.householdId, table.recKey)],
);

export const challengeProgress = pgTable(
  'challenge_progress',
  {
    id: serial('id').primaryKey(),
    householdId: integer('household_id')
      .references(() => households.id, { onDelete: 'cascade' })
      .notNull(),
    challengeKey: text('challenge_key').notNull(),
    completed: boolean('completed').notNull().default(false),
    completedAt: timestamp('completed_at'),
  },
  (table) => [uniqueIndex('challenge_household_key_idx').on(table.householdId, table.challengeKey)],
);

export const automationRules = pgTable('automation_rules', {
  id: serial('id').primaryKey(),
  householdId: integer('household_id')
    .references(() => households.id, { onDelete: 'cascade' })
    .notNull(),
  applianceId: integer('appliance_id')
    .references(() => appliances.id, { onDelete: 'cascade' })
    .notNull(),
  action: text('action').notNull().default('turn_off'),
  requireAway: boolean('require_away').notNull().default(true),
  enabled: boolean('enabled').notNull().default(false),
  userApprovedAt: timestamp('user_approved_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const executionLogs = pgTable('execution_logs', {
  id: serial('id').primaryKey(),
  householdId: integer('household_id')
    .references(() => households.id, { onDelete: 'cascade' })
    .notNull(),
  applianceName: text('appliance_name').notNull(),
  action: text('action').notNull(),
  outcome: text('outcome').notNull(),
  reason: text('reason').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const privacyConsents = pgTable('privacy_consents', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  consentType: text('consent_type').notNull(),
  granted: boolean('granted').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  household: one(households, { fields: [users.id], references: [households.userId] }),
  consents: many(privacyConsents),
}));

export const householdsRelations = relations(households, ({ one, many }) => ({
  owner: one(users, { fields: [households.userId], references: [users.id] }),
  rooms: many(rooms),
  appliances: many(appliances),
  recommendationActions: many(recommendationActions),
  challengeProgress: many(challengeProgress),
  automationRules: many(automationRules),
  executionLogs: many(executionLogs),
}));

export const roomsRelations = relations(rooms, ({ one, many }) => ({
  household: one(households, { fields: [rooms.householdId], references: [households.id] }),
  appliances: many(appliances),
}));

export const appliancesRelations = relations(appliances, ({ one, many }) => ({
  room: one(rooms, { fields: [appliances.roomId], references: [rooms.id] }),
  household: one(households, { fields: [appliances.householdId], references: [households.id] }),
  automationRules: many(automationRules),
}));
