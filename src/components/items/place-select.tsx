import type { ComponentPropsWithRef } from "react";
import { SelectField } from "@/components/ui/select-field";
import type { Place } from "@/lib/inventory";
import { formatPath } from "./item-list";

/** Choose any place in the household, or the empty option. */
export const PlaceSelect = ({
  emptyLabel,
  label,
  places,
  ...props
}: ComponentPropsWithRef<"select"> & {
  emptyLabel: string;
  label: string;
  places: Place[];
}) => (
  <SelectField label={label} {...props}>
    <option value="">{emptyLabel}</option>
    {places.map((place) => (
      <option key={place.id} value={place.id}>
        {formatPath(place.path)}
      </option>
    ))}
  </SelectField>
);
