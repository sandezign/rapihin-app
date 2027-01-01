import bodyFont from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";
import {
  createRootRoute,
  HeadContent,
  Scripts,
  useHydrated,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { DEFAULT_LOCALE } from "@/i18n/config";
import { I18nProvider } from "@/i18n/provider";
import type { AppContext } from "@/server/functions";
import { getAppContext } from "@/server/functions";
import appCss from "@/styles/app.css?url";

const RootDocument = ({ children }: { children: ReactNode }) => {
  // Missing when loading the app context itself failed.
  const { locale = DEFAULT_LOCALE } =
    Route.useRouteContext() as Partial<AppContext>;
  const hydrated = useHydrated();
  return (
    <html data-hydrated={hydrated} lang={locale}>
      <head>
        <HeadContent />
      </head>
      <body>
        <I18nProvider locale={locale}>{children}</I18nProvider>
        <Scripts />
      </body>
    </html>
  );
};

export const Route = createRootRoute({
  beforeLoad: () => getAppContext(),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, viewport-fit=cover",
      },
      { name: "theme-color", content: "#FBFAF7" },
      { title: "Rapihin" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "icon", href: "/icons/icon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
      {
        rel: "preload",
        href: bodyFont,
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
    ],
  }),
  shellComponent: RootDocument,
});
