import type { ComponentPropsWithRef } from "react";
import { useId } from "react";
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
}) => {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select {...props} id={id}>
        <option value="">{emptyLabel}</option>
        {places.map((place) => (
          <option key={place.id} value={place.id}>
            {formatPath(place.path)}
          </option>
        ))}
      </select>
    </div>
  );
};
