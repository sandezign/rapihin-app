import { createServerFn } from "@tanstack/react-start";
import { IS_DEMO } from "@/lib/build";
import { fail } from "@/lib/result";
import { getDb, withMember } from "@/server/context";
import { addSampleData, removeSampleData } from "./service";

/** Only local development (D-47) and the demo (D-48) can load samples. */
const samplesAllowed = () => import.meta.env.DEV || IS_DEMO;

export const loadSampleData = createServerFn({ method: "POST" }).handler(() =>
  samplesAllowed()
    ? withMember((member) => addSampleData(getDb(), member))
    : Promise.resolve(fail("forbidden"))
);

export const clearSampleData = createServerFn({ method: "POST" }).handler(() =>
  samplesAllowed()
    ? withMember((member) => removeSampleData(getDb(), member))
    : Promise.resolve(fail("forbidden"))
);
