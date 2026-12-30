import { Link, useRouter } from "@tanstack/react-router";
import { CircleAlert, SearchX } from "lucide-react";
import type { ReactNode } from "react";
import { useI18n } from "@/i18n/provider";

const StatusPage = ({
  action,
  body,
  icon,
  title,
}: {
  action: ReactNode;
  body: string;
  icon: ReactNode;
  title: string;
}) => (
  <main className="focused-page">
    <div className="empty">
      <span className="tile">{icon}</span>
      <h2>{title}</h2>
      <p className="secondary">{body}</p>
      {action}
    </div>
  </main>
);

export const ErrorPage = () => {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <StatusPage
      action={
        <button
          className="button press"
          onClick={() => router.invalidate()}
          type="button"
        >
          {t("common.retry")}
        </button>
      }
      body={t("error.body")}
      icon={<CircleAlert aria-hidden />}
      title={t("error.title")}
    />
  );
};

export const NotFoundPage = () => {
  const { t } = useI18n();
  return (
    <StatusPage
      action={
        <Link className="button press" to="/home">
          {t("nav.home")}
        </Link>
      }
      body={t("error.notFoundBody")}
      icon={<SearchX aria-hidden />}
      title={t("error.notFoundTitle")}
    />
  );
};
