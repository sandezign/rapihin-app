import { getRouteApi } from "@tanstack/react-router";
import { useMemo } from "react";
import { useI18n } from "@/i18n/provider";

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
