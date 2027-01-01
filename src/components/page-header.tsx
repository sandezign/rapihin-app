import { useCanGoBack, useRouter } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { IconButton } from "@/components/ui/button";
import { useI18n } from "@/i18n/provider";

/** Title row for a detail screen. Back returns to wherever the person came from. */
export const PageHeader = ({
  action,
  fallback,
  title,
}: {
  action?: ReactNode;
  fallback: "/declutter" | "/home" | "/items" | "/spaces";
  title: string;
}) => {
  const { t } = useI18n();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  return (
    <header className="page-header">
      <IconButton
        aria-label={t("common.back")}
        onClick={() =>
          canGoBack ? router.history.back() : router.navigate({ to: fallback })
        }
        type="button"
      >
        <ChevronLeft aria-hidden />
      </IconButton>
      <h1>{title}</h1>
      {action}
    </header>
  );
};
