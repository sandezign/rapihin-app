import { notFound } from "@tanstack/react-router";
import type { Result } from "@/lib/result";

/** For route loaders: missing or hidden records show "not found", the rest an error. */
export const unwrap = <T>(result: Result<T>): T => {
  if (result.ok) {
    return result.data;
  }
  if (result.code === "not_found") {
    throw notFound();
  }
  throw new Error(result.code);
};
