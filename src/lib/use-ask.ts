import { useState } from "react";
import type { MessageKey } from "@/i18n/translate";
import type { Result } from "./result";

/**
 * One assistant request at a time. Unlike `useSave` it reloads nothing, because
 * asking the assistant never changes data. Returns null on failure.
 */
export const useAsk = () => {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<MessageKey>();

  const ask = async <T>(
    request: () => Promise<Result<T>>
  ): Promise<T | null> => {
    setPending(true);
    setError(undefined);
    try {
      const result = await request();
      if (result.ok) {
        return result.data;
      }
      setError(`error.${result.code}`);
    } catch {
      setError("error.assistant_unavailable");
    } finally {
      setPending(false);
    }
    return null;
  };

  return { ask, error, pending, setError };
};
