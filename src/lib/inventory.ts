/** Stored codes. Labels are translated, so switching language never changes data (BR-22). */
export const CATEGORIES = [
  "clothing",
  "books",
  "papers",
  "komono",
  "sentimental",
  "uncategorized",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CONDITIONS = [
  "unknown",
  "new",
  "good",
  "fair",
  "damaged",
] as const;
export type Condition = (typeof CONDITIONS)[number];

export const OWNER_TYPES = ["shared", "personal"] as const;
export type OwnerType = (typeof OWNER_TYPES)[number];

export const PLACE_TYPES = ["room", "storage", "section"] as const;
export type PlaceType = (typeof PLACE_TYPES)[number];

export const LIFECYCLES = [
  "active",
  "pending_approval",
  "pending_release",
  "archived",
] as const;

export const AVAILABILITIES = [
  "stored",
  "in_use",
  "borrowed",
  "maintenance",
  "unknown",
] as const;

export const DECISIONS = [
  "unevaluated",
  "keep",
  "relocate",
  "repair",
  "sell",
  "donate",
  "recycle",
  "discard",
  "review_later",
] as const;

export const ITEM_EVENTS = [
  "created",
  "updated",
  "moved",
  "location_confirmed",
  "photo_added",
  "photo_removed",
] as const;
export type ItemEventType = (typeof ITEM_EVENTS)[number];

export const ITEM_NAME_MAX = 120;
export const PLACE_NAME_MAX = 60;
export const NOTES_MAX = 1000;
export const QUANTITY_MAX = 100_000;
export const PHOTOS_MAX = 6;

/** The fields a person fills in. Location has its own action, with its own history. */
export interface ItemFields {
  category: Category;
  condition: Condition;
  name: string;
  notes: string;
  ownerType: OwnerType;
  quantity: number;
}

export interface Place {
  id: string;
  itemCount: number;
  name: string;
  parentId: string | null;
  /** Names from the room down to this place. */
  path: string[];
  type: PlaceType;
  version: number;
}

export interface ItemSummary {
  category: Category;
  id: string;
  name: string;
  ownerType: OwnerType;
  photoId: string | null;
  placePath: string[] | null;
  quantity: number;
}

export interface ItemEvent {
  actorName: string;
  from: string[] | null;
  id: string;
  occurredAt: number;
  quantity: { from: number; to: number } | null;
  to: string[] | null;
  type: ItemEventType;
}

export interface ItemDetail extends ItemSummary {
  /** Whether the viewer may turn this shared item into their own. */
  canMakePersonal: boolean;
  condition: Condition;
  createdAt: number;
  events: ItemEvent[];
  locationConfirmedAt: number | null;
  locationUpdatedAt: number | null;
  notes: string;
  photoIds: string[];
  placeId: string | null;
  version: number;
}
