import { useEffect, useEffectEvent } from "react";
import { flushSync } from "react-dom";
import type { Drop } from "@/lib/spaces";

/**
 * Dragging items between places.
 *
 * - Mouse: an item lifts after it moves a little.
 * - Touch: an item on a shelf lifts after a short hold, so scrolling and tapping
 *   keep working. One in the bottom tray lifts as soon as it moves up.
 * - Resting on a room's chip opens that room.
 *
 * Every drop has another way: tap an item in the tray and then a place, or use
 * "Move" on the item's own page.
 *
 * The page marks its parts with data-item, data-slot (a place ID, or empty for
 * "no place"), data-room and data-rooms.
 */
const HOLD_MS = 320;
const REST_MS = 420;
const LIFT_DISTANCE = 8;
const SCROLL_DISTANCE = 10;
const EDGE = 90;
const EDGE_BOTTOM = 170;
const SCROLL_STEP = 9;
const GHOST_MAX = 84;
const LABEL_GAP = 34;
const LABEL_MARGIN = 8;
const CLICK_AFTER_DROP_MS = 60;

interface Drag {
  ghost?: HTMLElement;
  hold?: ReturnType<typeof setTimeout>;
  itemId: string;
  label?: HTMLElement;
  needsHold: boolean;
  pointerId: number;
  rest?: ReturnType<typeof setTimeout>;
  room?: Element | null;
  slot?: Element | null;
  source: HTMLElement;
  startX: number;
  startY: number;
  touch: boolean;
  x: number;
  y: number;
}

interface Handlers {
  enabled: boolean;
  /** What a drop here would do. Nothing when the item cannot be dropped. */
  labelFor: (itemId: string, placeId: string | null) => string | undefined;
  onDrop: (itemId: string, drop: Drop, from: DOMRect) => void;
  onLift: (itemId: string) => void;
  onRoom: (roomId: string) => void;
}

const slotValue = (slot: Element) => slot.getAttribute("data-slot") || null;

const makeGhost = (drag: Drag) => {
  const thumb = drag.source.querySelector<HTMLElement>(".thumb") ?? drag.source;
  const box = thumb.getBoundingClientRect();
  const ghost = thumb.cloneNode(true) as HTMLElement;
  ghost.classList.add("ghost");
  const scale = Math.min(1.08, GHOST_MAX / box.width);
  Object.assign(ghost.style, {
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    scale: String(scale),
    transformOrigin: `${drag.x - box.left}px ${drag.y - box.top}px`,
  });
  const label = document.createElement("div");
  label.className = "drop-label";
  for (const element of [ghost, label]) {
    document.body.insertAdjacentElement("beforeend", element);
  }
  return { ghost, label };
};

const disarm = (drag: Drag) => {
  clearTimeout(drag.hold);
  clearTimeout(drag.rest);
  drag.source.classList.remove("arming");
};

const startOf = (event: PointerEvent): Drag | undefined => {
  const source = (event.target as Element).closest<HTMLElement>("[data-item]");
  if (event.button || !source?.dataset.item) {
    return;
  }
  const touch = event.pointerType !== "mouse";
  return {
    itemId: source.dataset.item,
    needsHold: touch && !source.hasAttribute("data-loose"),
    pointerId: event.pointerId,
    source,
    startX: event.clientX,
    startY: event.clientY,
    touch,
    x: event.clientX,
    y: event.clientY,
  };
};

/** Whether a press that has not lifted yet should lift, wait or give up. */
const nextStep = (drag: Drag) => {
  const dx = Math.abs(drag.x - drag.startX);
  const dy = Math.abs(drag.y - drag.startY);
  const distance = Math.hypot(dx, dy);
  if (drag.needsHold) {
    return distance > SCROLL_DISTANCE ? "stop" : "wait";
  }
  // Sideways in the tray is a scroll, not a drag.
  return distance < LIFT_DISTANCE || (drag.touch && dx > dy) ? "wait" : "lift";
};

/** Leaves the place under the pointer where it was when the page changes shape. */
const keepInPlace = (element: Element | null, change: () => void) => {
  const top = element?.getBoundingClientRect().top ?? 0;
  change();
  window.scrollBy(0, (element?.getBoundingClientRect().top ?? 0) - top);
};

const markOver = (before?: Element | null, after?: Element | null) => {
  if (before !== after) {
    before?.classList.remove("over");
    after?.classList.add("over");
  }
};

const showLabel = (active: Drag, text?: string) => {
  const { ghost, label } = active;
  if (!(ghost && label)) {
    return;
  }
  label.classList.toggle("on", Boolean(text));
  if (text) {
    label.textContent = text;
    const width = label.offsetWidth;
    const left = Math.min(
      window.innerWidth - width - LABEL_MARGIN,
      active.x - width / 2
    );
    const top =
      active.y -
      Math.min(GHOST_MAX, ghost.getBoundingClientRect().height) -
      LABEL_GAP;
    label.style.translate = `${Math.max(LABEL_MARGIN, left)}px ${Math.max(LABEL_MARGIN, top)}px`;
  }
};

/** Holding an item near an edge scrolls the page or the row of rooms. */
const scrollNearEdge = ({ slot, x, y }: Drag) => {
  const rooms = document
    .elementFromPoint(x, y)
    ?.closest<HTMLElement>("[data-rooms]");
  if (rooms) {
    const box = rooms.getBoundingClientRect();
    if (x < box.left + EDGE / 2) {
      rooms.scrollLeft -= SCROLL_STEP;
    } else if (x > box.right - EDGE / 2) {
      rooms.scrollLeft += SCROLL_STEP;
    }
  } else if (y < EDGE) {
    window.scrollBy(0, -SCROLL_STEP);
  } else if (
    y > window.innerHeight - EDGE_BOTTOM - EDGE &&
    !slot?.matches(".bottom-tray")
  ) {
    window.scrollBy(0, SCROLL_STEP);
  }
};

export const useItemDrag = ({ enabled, ...handlers }: Handlers) => {
  const labelFor = useEffectEvent(handlers.labelFor);
  const onDrop = useEffectEvent(handlers.onDrop);
  const onLift = useEffectEvent(handlers.onLift);
  const onRoom = useEffectEvent(handlers.onRoom);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    let drag: Drag | undefined;
    let frame = 0;
    let dropped = false;

    const restOn = (active: Drag, room: Element | null) => {
      if (active.room === room) {
        return;
      }
      clearTimeout(active.rest);
      markOver(active.room, room);
      active.room = room;
      const roomId = room?.getAttribute("data-room");
      if (roomId) {
        active.rest = setTimeout(() => onRoom(roomId), REST_MS);
      }
    };

    const track = (active: Drag) => {
      if (active.ghost) {
        active.ghost.style.translate = `${active.x - active.startX}px ${active.y - active.startY}px`;
      }
      const under = document.elementFromPoint(active.x, active.y);
      const slot = under?.closest("[data-slot]") ?? null;
      const text = slot ? labelFor(active.itemId, slotValue(slot)) : undefined;
      const target = text ? slot : null;
      markOver(active.slot, target);
      active.slot = target;
      showLabel(active, text);
      restOn(active, under?.closest("[data-room]") ?? null);
    };

    const scroll = () => {
      frame = 0;
      if (!drag?.ghost) {
        return;
      }
      scrollNearEdge(drag);
      track(drag);
      frame = requestAnimationFrame(scroll);
    };

    const lift = (active: Drag) => {
      disarm(active);
      Object.assign(active, makeGhost(active));
      if (active.touch) {
        navigator.vibrate?.(10);
      }
      document.body.classList.add("dragging");
      keepInPlace(active.source.closest(".slot"), () =>
        flushSync(() => onLift(active.itemId))
      );
      track(active);
      frame = requestAnimationFrame(scroll);
    };

    const finish = (accepted: boolean) => {
      const active = drag;
      drag = undefined;
      cancelAnimationFrame(frame);
      if (!active) {
        return;
      }
      disarm(active);
      if (!active.ghost) {
        return;
      }
      dropped = true;
      setTimeout(() => {
        dropped = false;
      }, CLICK_AFTER_DROP_MS);
      const from = active.ghost.getBoundingClientRect();
      const slot = accepted ? active.slot : null;
      markOver(active.slot);
      markOver(active.room);
      active.ghost.remove();
      active.label?.remove();
      document.body.classList.remove("dragging");
      onDrop(
        active.itemId,
        slot ? { placeId: slotValue(slot) } : undefined,
        from
      );
    };

    const onDown = (event: PointerEvent) => {
      const next = drag ? undefined : startOf(event);
      if (!next) {
        return;
      }
      drag = next;
      if (next.needsHold) {
        next.source.classList.add("arming");
        next.hold = setTimeout(() => lift(next), HOLD_MS);
      }
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== drag?.pointerId) {
        return;
      }
      drag.x = event.clientX;
      drag.y = event.clientY;
      if (drag.ghost) {
        track(drag);
        return;
      }
      const step = nextStep(drag);
      if (step === "lift") {
        lift(drag);
      } else if (step === "stop") {
        finish(false);
      }
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerId === drag?.pointerId) {
        finish(event.type === "pointerup");
      }
    };
    const onCancel = () => finish(false);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        finish(false);
      }
    };
    // Once lifted, the page must not scroll under the finger, the browser's own
    // long-press menu must not open, and the drop must not count as a tap.
    const onTouchMove = (event: TouchEvent) => {
      if (drag?.ghost && event.cancelable) {
        event.preventDefault();
      }
    };
    const onMenu = (event: Event) => {
      if (drag?.touch) {
        event.preventDefault();
      }
    };
    const onClick = (event: MouseEvent) => {
      if (dropped) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    const controller = new AbortController();
    const { signal } = controller;
    document.addEventListener("pointerdown", onDown, { signal });
    document.addEventListener("pointermove", onMove, { signal });
    document.addEventListener("pointerup", onUp, { signal });
    document.addEventListener("pointercancel", onUp, { signal });
    document.addEventListener("keydown", onKey, { signal });
    document.addEventListener("contextmenu", onMenu, { signal });
    document.addEventListener("click", onClick, { capture: true, signal });
    document.addEventListener("touchmove", onTouchMove, {
      passive: false,
      signal,
    });
    window.addEventListener("blur", onCancel, { signal });
    return () => {
      controller.abort();
      cancelAnimationFrame(frame);
      if (drag) {
        disarm(drag);
        drag.ghost?.remove();
        drag.label?.remove();
        document.body.classList.remove("dragging");
      }
    };
  }, [enabled]);
};
