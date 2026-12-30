import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import type { MessageKey } from "@/i18n/translate";
import type { Result } from "./result";

/**
 * Runs one save at a time. Whatever the outcome, the page reloads its data, so
 * after a conflict the person sees the latest version. Returns null on failure.
 */
export const useSave = () => {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<MessageKey>();

  const save = async <T>(
    request: () => Promise<Result<T>>
  ): Promise<{ data: T } | null> => {
    setPending(true);
    setError(undefined);
    try {
      const result = await request();
      await router.invalidate();
      if (result.ok) {
        return { data: result.data };
      }
      setError(`error.${result.code}`);
    } catch {
      setError("error.unexpected");
    } finally {
      setPending(false);
    }
    return null;
  };

  return { error, pending, save, setError };
};
