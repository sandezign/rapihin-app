import type { ReactNode } from "react";
import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
} from "react";

const VISIBLE_MS = 4000;
/** Longer when there is something to decide, such as an undo (ADR-001-41). */
const VISIBLE_WITH_ACTION_MS = 6000;

interface ToastAction {
  label: string;
  onAction: () => void;
}

type ShowToast = (message: string, action?: ToastAction) => void;

const ToastContext = createContext<ShowToast>(() => undefined);

export const useToast = () => useContext(ToastContext);

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [toast, setToast] = useState<{
    action?: ToastAction;
    message: string;
  }>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const show = useCallback<ShowToast>((message, action) => {
    clearTimeout(timer.current);
    setToast({ action, message });
    timer.current = setTimeout(
      () => setToast(undefined),
      action ? VISIBLE_WITH_ACTION_MS : VISIBLE_MS
    );
  }, []);

  return (
    <ToastContext value={show}>
      {children}
      <output className="toast-region">
        {toast ? (
          <span className="toast enter">
            {toast.message}
            {toast.action ? (
              <button
                onClick={() => {
                  setToast(undefined);
                  toast.action?.onAction();
                }}
                type="button"
              >
                {toast.action.label}
              </button>
            ) : null}
          </span>
        ) : null}
      </output>
    </ToastContext>
  );
};
