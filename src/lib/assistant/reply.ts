import type { Category, ItemSummary, Place } from "@/lib/inventory";
import type { Guidance } from "./guidance";
import type { SearchPlan } from "./intent";

/**
 * What the simulated assistant sends back. Every item in a reply came through
 * the normal visibility rule, and every action is a draft: the interface asks
 * the person to confirm, and the server checks it again (AI-05).
 */
export type AssistantReply =
  | {
      kind: "add_draft";
      category: Category;
      categorySuggested: boolean;
      name: string;
      placeId: string | null;
      placePath: string[] | null;
      /** A place the person named that does not exist yet. */
      placeText: string | null;
      quantity: number;
    }
  | {
      kind: "choose";
      items: ItemSummary[];
      next: "decide" | "move";
      /** Where a chosen item would move to. */
      to?: Pick<Place, "id" | "path">;
    }
  | { kind: "count"; search: SearchPlan; total: number }
  | {
      kind: "decide";
      guidance: Guidance;
      item: ItemSummary;
    }
  | { kind: "found"; items: ItemSummary[]; search: SearchPlan; total: number }
  | { kind: "help" }
  | {
      kind: "move_draft";
      item: ItemSummary;
      to: Pick<Place, "id" | "path">;
    }
  | { kind: "no_place"; placeText: string }
  | { kind: "not_allowed" }
  | { kind: "not_found"; query: string }
  | {
      kind: "review";
      noLocation: number;
      toReview: number;
      unconfirmed: number;
    };
