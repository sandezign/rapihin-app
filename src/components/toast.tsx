import type { ReactNode } from "react";
import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
} from "react";

const VISIBLE_MS = 4000;

const ToastContext = createContext<(message: string) => void>(() => undefined);

export const useToast = () => useContext(ToastContext);

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [message, setMessage] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const show = useCallback((next: string) => {
    clearTimeout(timer.current);
    setMessage(next);
    timer.current = setTimeout(() => setMessage(""), VISIBLE_MS);
  }, []);

  return (
    <ToastContext value={show}>
      {children}
      <output className="toast-region">
        {message ? <span className="toast enter">{message}</span> : null}
      </output>
    </ToastContext>
  );
};
