import type { ApplianceDTO, AutomationRuleDTO, OccupancyMode } from './types.ts';

/**
 * Hardcoded essential appliance denylist — NEVER automatically disconnected.
 */
export const NEVER_DISCONNECT_CATEGORIES = new Set([
  'refrigerator',
  'medical',
  'router',
  'network',
  'induction',
  'microwave',
  'cooking',
  'water_purifier',
]);

export interface PolicyDecision {
  allowed: boolean;
  reason: string;
}

/**
 * Deterministic safety & policy engine.
 * An LLM is never allowed to bypass these checks or command electrical hardware directly.
 */
export function evaluateAutomationCommand(params: {
  appliance: Pick<
    ApplianceDTO,
    'name' | 'category' | 'isEssentialLocked' | 'smartPlugSupported' | 'verificationStatus'
  >;
  rule?: Pick<AutomationRuleDTO, 'enabled' | 'requireAway' | 'userApprovedAt'>;
  occupancyMode: OccupancyMode;
  emergencyStop: boolean;
  roomType?: string;
}): PolicyDecision {
  const { appliance, rule, occupancyMode, emergencyStop, roomType } = params;

  if (emergencyStop) {
    return {
      allowed: false,
      reason: 'Emergency Stop is active. All automated actions are halted until manually cleared.',
    };
  }

  if (NEVER_DISCONNECT_CATEGORIES.has(appliance.category)) {
    return {
      allowed: false,
      reason: `${appliance.name} belongs to a protected essential category (${appliance.category}) and cannot be shut off automatically.`,
    };
  }

  if (appliance.isEssentialLocked) {
    return {
      allowed: false,
      reason: `${appliance.name} is manually locked as essential by the household.`,
    };
  }

  if (!appliance.smartPlugSupported) {
    return {
      allowed: false,
      reason: `No compatible smart hardware (Home Assistant / Matter) is linked to ${appliance.name}. Ordinary appliances cannot be switched remotely.`,
    };
  }

  if (occupancyMode === 'cooking' && roomType === 'kitchen') {
    return {
      allowed: false,
      reason: 'Kitchen activity detected. Kitchen appliances are never interrupted while cooking.',
    };
  }

  if (!rule || !rule.enabled || !rule.userApprovedAt) {
    return {
      allowed: false,
      reason: 'Explicit user-approved automation rule is required before taking any action.',
    };
  }

  if (rule.requireAway && occupancyMode !== 'away') {
    return {
      allowed: false,
      reason: 'Household status is occupied. Defaulting to recommendation rather than automatic switch-off.',
    };
  }

  if (appliance.verificationStatus === 'estimated') {
    return {
      allowed: false,
      reason: 'Safe disconnection has not been established for unverified appliances. Confirm appliance details first.',
    };
  }

  return {
    allowed: true,
    reason: `Approved rule validated: household is away, ${appliance.name} is non-essential and smart-hardware linked.`,
  };
}
