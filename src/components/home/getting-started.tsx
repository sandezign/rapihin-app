import { Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { Camera, LayoutGrid, MapPin, UserPlus } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { useI18n } from "@/i18n/provider";

/** ADR-001-40: until these are met, Home shows one next step at a time. */
const PLACED_GOAL = 3;
const MEMBERS_GOAL = 2;
const SKIP_KEY = "rapihin.start.skipInvite";

const StepCard = ({
  action,
  body,
  icon: Icon,
  skip,
}: {
  action: ReactNode;
  body: string;
  icon: LucideIcon;
  skip?: ReactNode;
}) => (
  <section className="card padded stack">
    <div className="row">
      <span className="tile">
        <Icon aria-hidden size={22} />
      </span>
      <span className="row-text secondary">{body}</span>
    </div>
    <div className="columns">
      {action}
      {skip}
    </div>
  </section>
);

/**
 * The one next step for a home that is still getting started. Limited members
 * see nothing, because they cannot add items, places or invitations.
 */
export const GettingStarted = ({
  editable,
  itemCount,
  memberCount,
  placedCount,
  roomCount,
}: {
  editable: boolean;
  itemCount: number;
  memberCount: number;
  placedCount: number;
  roomCount: number;
}) => {
  const { t } = useI18n();
  const [skipped, setSkipped] = useState(false);

  useEffect(() => {
    setSkipped(window.localStorage.getItem(SKIP_KEY) === "1");
  }, []);

  if (!editable) {
    return null;
  }

  if (roomCount === 0) {
    return (
      <StepCard
        action={
          <Link className={buttonClass({ variant: "quiet" })} to="/spaces">
            {t("home.first.organize")}
          </Link>
        }
        body={t("home.first.organizeBody")}
        icon={LayoutGrid}
      />
    );
  }

  if (itemCount === 0) {
    return (
      <StepCard
        action={
          <Link className={buttonClass({ variant: "quiet" })} to="/items/new">
            {t("home.first.capture")}
          </Link>
        }
        body={t("home.first.captureBody")}
        icon={Camera}
      />
    );
  }

  if (placedCount < PLACED_GOAL) {
    const remaining = placedCount === 0 ? null : PLACED_GOAL - placedCount;
    return (
      <StepCard
        action={
          <Link
            className={buttonClass({ variant: "quiet" })}
            search={{ place: "none" }}
            to="/items"
          >
            {remaining === null
              ? t("start.placeFirst")
              : t("start.placeMore", { count: remaining })}
          </Link>
        }
        body={
          remaining === null
            ? t("start.placeFirstBody")
            : t("start.placeMoreBody")
        }
        icon={MapPin}
      />
    );
  }

  if (memberCount < MEMBERS_GOAL && !skipped) {
    const skip = () => {
      window.localStorage.setItem(SKIP_KEY, "1");
      setSkipped(true);
    };
    return (
      <StepCard
        action={
          <Link className={buttonClass({ variant: "quiet" })} to="/settings">
            {t("start.invite")}
          </Link>
        }
        body={t("start.inviteBody")}
        icon={UserPlus}
        skip={
          <button className="text-link plain" onClick={skip} type="button">
            {t("start.skip")}
          </button>
        }
      />
    );
  }

  return null;
};
