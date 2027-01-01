import type { ReactNode } from "react";
import { useId } from "react";

/** A radio group shown as chips. */
export const ChoiceChips = <T extends string>({
  disabled,
  label,
  onChange,
  options,
  value,
}: {
  disabled?: (option: T) => boolean;
  label: string;
  onChange: (option: T) => void;
  options: { icon?: ReactNode; label: string; value: T }[];
  value: T | null;
}) => {
  const name = useId();
  return (
    <fieldset className="choices">
      <legend>{label}</legend>
      <div className="chips">
        {options.map((option) => (
          <label className="chip" key={option.value}>
            <input
              checked={option.value === value}
              disabled={disabled?.(option.value)}
              name={name}
              onChange={() => onChange(option.value)}
              type="radio"
            />
            {option.icon}
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
};
