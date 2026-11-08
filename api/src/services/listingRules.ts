import type {
  Availability,
  ExchangeMode,
  ItemCondition,
  ListingType,
} from "../generated/prisma/enums.js";

// The listing rules in ONE place. Used by:
//   - schemas/listing.schema.ts       to validate POST /listings
//   - GET /listing-options            so clients build their forms from the API and
//                                     never hard-code which modes fit which type
// The migration's CHECK constraints mirror the allowed-modes table; change both together.
//
// Typed as Record<EnumType, ...>: if a value is ever added to a Prisma enum, TypeScript
// refuses to compile until it gets a label and rules here. Key order = display order.

export const LISTING_LIMITS = {
  titleMin: 5,
  titleMax: 80,
  descriptionMin: 20,
  descriptionMax: 2000,
} as const;

interface ListingTypeRule {
  label: string;
  description: string;
  allowedExchangeModes: readonly ExchangeMode[];
  requiresCondition: boolean; // physical items: say what state it's in
  requiresRightsDeclaration: boolean; // digital: "these are mine to share"
}

export const LISTING_TYPE_RULES: Record<ListingType, ListingTypeRule> = {
  physical_resource: {
    label: "Physical item",
    description: "Books, calculators, lab kits: anything you can hand over in person",
    allowedExchangeModes: ["swap", "lend", "give_away"],
    requiresCondition: true,
    requiresRightsDeclaration: false,
  },
  digital_resource: {
    label: "Digital notes",
    description: "Your own original notes, slides or files. No pirated or copyrighted books.",
    // Lending makes no sense for a copy that never comes back.
    allowedExchangeModes: ["swap", "give_away"],
    requiresCondition: false,
    requiresRightsDeclaration: true,
  },
  skill: {
    label: "Skill or help",
    description: "Tutoring, programming help, design feedback and similar",
    allowedExchangeModes: ["skill_exchange", "free_help"],
    requiresCondition: false,
    requiresRightsDeclaration: false,
  },
};

interface LabelledOption {
  label: string;
  description: string;
}

export const EXCHANGE_MODE_LABELS: Record<ExchangeMode, LabelledOption> = {
  swap: { label: "Swap", description: "Trade it for something of yours" },
  lend: { label: "Lend", description: "Borrow it and return it by an agreed date" },
  give_away: { label: "Give away", description: "Free, nothing expected back" },
  skill_exchange: { label: "Skill exchange", description: "Help in return for help or an item" },
  free_help: { label: "Free help", description: "Help with nothing expected back" },
};

export const CONDITION_LABELS: Record<ItemCondition, LabelledOption> = {
  new: { label: "New", description: "Unused" },
  like_new: { label: "Like new", description: "Used, no visible wear" },
  good: { label: "Good", description: "Some wear, fully usable" },
  fair: { label: "Fair", description: "Noticeable wear or notes inside, still usable" },
  worn: { label: "Worn", description: "Heavily used; check the description" },
};

export const AVAILABILITY_LABELS: Record<Availability, LabelledOption> = {
  weekday_mornings: { label: "Weekday mornings", description: "Mon–Fri, before 12:00" },
  weekday_afternoons: { label: "Weekday afternoons", description: "Mon–Fri, 12:00–17:00" },
  weekday_evenings: { label: "Weekday evenings", description: "Mon–Fri, after 17:00" },
  weekends: { label: "Weekends", description: "Saturday and Sunday" },
};

// "Skill or help can be offered as: Skill exchange, Free help"
export function allowedModesMessage(type: ListingType): string {
  const rule = LISTING_TYPE_RULES[type];
  const names = rule.allowedExchangeModes.map((mode) => EXCHANGE_MODE_LABELS[mode].label);
  return `${rule.label} can be offered as: ${names.join(", ")}`;
}

// The rules that compare fields with each other, as a list of problems (empty = valid).
// Used for create (on the request body) AND edit (on the listing as it WOULD be after
// the change), so a partial edit can never sneak a listing into an invalid state.
export interface ListingShape {
  type: ListingType;
  exchangeModes: readonly ExchangeMode[];
  condition: ItemCondition | null | undefined;
  rightsDeclared: boolean;
}

export interface RuleIssue {
  field: string;
  message: string;
}

export function listingRuleIssues(listing: ListingShape): RuleIssue[] {
  const rule = LISTING_TYPE_RULES[listing.type];
  const issues: RuleIssue[] = [];

  if (!listing.exchangeModes.every((mode) => rule.allowedExchangeModes.includes(mode))) {
    issues.push({ field: "exchangeModes", message: allowedModesMessage(listing.type) });
  }

  if (rule.requiresCondition && !listing.condition) {
    issues.push({ field: "condition", message: "Choose the item's condition" });
  }
  if (!rule.requiresCondition && listing.condition) {
    issues.push({ field: "condition", message: "Condition only applies to physical items" });
  }

  if (rule.requiresRightsDeclaration && !listing.rightsDeclared) {
    issues.push({
      field: "rightsDeclaration",
      message: "Confirm these are your own materials or that you have the right to share them",
    });
  }
  if (!rule.requiresRightsDeclaration && listing.rightsDeclared) {
    issues.push({
      field: "rightsDeclaration",
      message: "The rights declaration only applies to digital notes",
    });
  }

  return issues;
}
