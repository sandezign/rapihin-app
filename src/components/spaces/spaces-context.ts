import { createContext, useContext } from "react";
import type { ItemSummary } from "@/lib/inventory";

interface SpacesState {
  countAt: (placeId: string) => number;
  /** The item being dragged, which leaves a faint gap behind. */
  draggingId?: string;
  /** The item someone searched for. Everything else steps back. */
  foundId?: string | null;
  /** True while an item is dragged or picked up, so places invite it. */
  holding: boolean;
  itemsAt: (placeId: string) => ItemSummary[];
  /** Set only when an item was picked up with a tap or the keyboard. */
  put?: (placeId: string) => void;
}

export const SpacesContext = createContext<SpacesState>({
  countAt: () => 0,
  holding: false,
  itemsAt: () => [],
});

export const useSpaces = () => useContext(SpacesContext);
