import { createServerFn } from "@tanstack/react-start";
import { fail } from "@/lib/result";
import { getDb, withMember } from "@/server/context";
import { addSampleData, removeSampleData } from "./service";

/** Sample data exists only in local development, never in a build (D-47). */
const isDevelopment = () => import.meta.env.DEV;

export const loadSampleData = createServerFn({ method: "POST" }).handler(() =>
  isDevelopment()
    ? withMember((member) => addSampleData(getDb(), member))
    : Promise.resolve(fail("forbidden"))
);

export const clearSampleData = createServerFn({ method: "POST" }).handler(() =>
  isDevelopment()
    ? withMember((member) => removeSampleData(getDb(), member))
    : Promise.resolve(fail("forbidden"))
);
