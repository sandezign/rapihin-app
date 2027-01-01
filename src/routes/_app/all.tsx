import { createFileRoute, Link } from "@tanstack/react-router";
import type { PointerEvent } from "react";
import { useRef, useState } from "react";
import type { DrawingName } from "@/components/drawing";
import { Drawing } from "@/components/drawing";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/provider";
import type { Place } from "@/lib/phone-menu";
import { PLACES, usePins } from "@/lib/phone-menu";
import { PLACE_LINKS } from "@/lib/places";
import { unwrap } from "@/lib/unwrap";
import { fetchHome } from "@/server/items/functions";

const DRAWINGS: Record<Place, DrawingName> = {
  items: "komono",
  spaces: "shelf",
  declutter: "sentimental",
  activity: "bell",
  settings: "sofa",
  archive: "arch",
};

const HOLD_MS = 500;
/** Moving further than this is a scroll, not a hold. */
const HOLD_SLACK = 8;

/** Holding a card for half a second adds it to the menu, or takes it out. */
const useHold = (onHold: (place: Place) => void) => {
  const press = useRef<{
    timer: ReturnType<typeof setTimeout>;
    x: number;
    y: number;
  }>(undefined);
  const held = useRef<boolean>(false);
  const release = () => {
    if (press.current) {
      clearTimeout(press.current.timer);
      press.current = undefined;
    }
  };
  return (place: Place) => ({
    onClickCapture: (event: { preventDefault: () => void }) => {
      if (held.current) {
        held.current = false;
        event.preventDefault();
      }
    },
    onContextMenu: (event: { preventDefault: () => void }) =>
      event.preventDefault(),
    onPointerCancel: release,
    onPointerDown: (event: PointerEvent) => {
      held.current = false;
      if (event.button || window.matchMedia("(min-width: 900px)").matches) {
        return;
      }
      release();
      press.current = {
        timer: setTimeout(() => {
          held.current = true;
          navigator.vibrate?.(12);
          onHold(place);
        }, HOLD_MS),
        x: event.clientX,
        y: event.clientY,
      };
    },
    onPointerLeave: release,
    onPointerMove: (event: PointerEvent) => {
      const start = press.current;
      if (
        start &&
        Math.hypot(event.clientX - start.x, event.clientY - start.y) >
          HOLD_SLACK
      ) {
        release();
      }
    },
    onPointerUp: release,
  });
};

/** Every place in the app, and what goes in the phone menu (ADR-001-42). */
const All = () => {
  const { t } = useI18n();
  const showToast = useToast();
  const { next, overview } = Route.useLoaderData();
  const { waiting } = Route.parentRoute.useLoaderData();
  const { pins, toggle } = usePins();
  const [editing, setEditing] = useState(false);

  const pin = (place: Place) => {
    const name = t(PLACE_LINKS[place].label);
    const change = toggle(place);
    if (change === "full") {
      setEditing(true);
      showToast(t("all.full"));
    } else {
      showToast(t(change === "added" ? "all.added" : "all.removed", { name }));
    }
  };
  const holdProps = useHold(pin);

  const about: Record<Place, string> = {
    items: t("all.items", { count: overview.items }),
    spaces: t("all.rooms", { count: overview.rooms }),
    declutter: next
      ? t("all.next", { category: t(`category.${next.category}`) })
      : t("all.reviewed"),
    activity: waiting
      ? t("all.waiting", { count: waiting })
      : t("all.nothingWaiting"),
    settings: t("all.members", { count: overview.members }),
    archive: t("all.archive"),
  };

  return (
    <>
      <header className="section-header">
        <h1>{t("nav.all")}</h1>
        <span className="phone-only">
          <Button
            aria-pressed={editing}
            compact
            onClick={() => setEditing(!editing)}
            type="button"
            variant="quiet"
          >
            {t(editing ? "all.done" : "all.edit")}
          </Button>
        </span>
      </header>
      <p className="secondary small phone-only">
        {t(editing ? "all.editHint" : "all.hint")}
      </p>
      <ul className="place-grid">
        {PLACES.map((place) => {
          const { label, to } = PLACE_LINKS[place];
          const pinned = pins.includes(place);
          const content = (
            <>
              <span>
                <b>{t(label)}</b>
                <span className="secondary small">{about[place]}</span>
              </span>
              <Drawing name={DRAWINGS[place]} size={42} />
              {place === "activity" && waiting ? (
                <span aria-hidden className="count">
                  {waiting}
                </span>
              ) : null}
            </>
          );
          return (
            <li key={place}>
              {editing ? (
                <div className="place-card">
                  {content}
                  <button
                    aria-label={t("all.pinLabel", { name: t(label) })}
                    aria-pressed={pinned}
                    className="place-pin press"
                    onClick={() => pin(place)}
                    type="button"
                  >
                    {t(pinned ? "all.pinned" : "all.add")}
                  </button>
                </div>
              ) : (
                <Link
                  className="place-card press"
                  draggable={false}
                  to={to}
                  {...holdProps(place)}
                >
                  {content}
                  {pinned ? (
                    <span className="place-mark phone-only">
                      {t("all.pinned")}
                    </span>
                  ) : null}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
};

export const Route = createFileRoute("/_app/all")({
  loader: async () => unwrap(await fetchHome()),
  component: All,
});
