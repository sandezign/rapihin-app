import { WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n } from "@/i18n/provider";

/** Installs the service worker that keeps the app shell and offline page (D-12). */
const useServiceWorker = () => {
  useEffect(() => {
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);
};

const useOnline = () => {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
};

/** D-12: offline shows a message. Edits need a connection, and nothing is kept as a draft. */
export const ConnectionNotice = () => {
  const { t } = useI18n();
  useServiceWorker();
  const online = useOnline();
  return online ? null : (
    <p className="note warning offline-note" role="status">
      <WifiOff aria-hidden size={18} />
      {t("offline.note")}
    </p>
  );
};
