import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { Logo } from "@/components/brand";
import { LanguageSwitch } from "@/components/language-switch";
import { buttonClass } from "@/components/ui/button";
import { useI18n } from "@/i18n/provider";

/** AU-01 Welcome */
const Welcome = () => {
  const { t } = useI18n();
  return (
    <main className="focused-page enter">
      <Logo size={56} />
      <div className="stack">
        <h1>{t("welcome.title")}</h1>
        <p className="lead">{t("welcome.body")}</p>
      </div>
      <Link className={buttonClass()} to="/auth">
        {t("welcome.start")}
      </Link>
      <LanguageSwitch />
    </main>
  );
};

export const Route = createFileRoute("/")({
  beforeLoad: ({ context }) => {
    if (context.user) {
      throw redirect({ to: "/home" });
    }
  },
  component: Welcome,
});
