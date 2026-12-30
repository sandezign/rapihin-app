import { getRouteApi } from "@tanstack/react-router";
import { useMemo } from "react";
import { useI18n } from "@/i18n/provider";
import { todayIn } from "@/lib/declutter";

const app = getRouteApi("/_app");

/** Dates are shown in the household's time zone, the same for every member. */
export const useFormatDate = () => {
  const { locale } = useI18n();
  const { workspace } = app.useRouteContext();
  return useMemo(() => {
    const format = new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeZone: workspace.timezone,
    });
    return (timestamp: number) => format.format(timestamp);
  }, [locale, workspace.timezone]);
};

/** For stored calendar dates (YYYY-MM-DD), which belong to no time zone. */
export const useFormatDay = () => {
  const { locale } = useI18n();
  return useMemo(() => {
    const format = new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeZone: "UTC",
    });
    return (day: string) => format.format(new Date(`${day}T00:00:00Z`));
  }, [locale]);
};

/** Today's date in the household's time zone. */
export const useToday = () => todayIn(app.useRouteContext().workspace.timezone);
