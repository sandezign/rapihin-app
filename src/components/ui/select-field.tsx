import type { ComponentPropsWithRef } from "react";
import { useId } from "react";

interface SelectFieldProps extends ComponentPropsWithRef<"select"> {
  error?: string;
  label: string;
}

/** A labelled select, laid out like `TextInput`. */
export const SelectField = ({
  error,
  id,
  label,
  ...props
}: SelectFieldProps) => {
  const generated = useId();
  const selectId = id ?? generated;
  const errorId = `${selectId}-error`;
  return (
    <div className="field">
      <label htmlFor={selectId}>{label}</label>
      <select
        {...props}
        aria-describedby={error ? errorId : undefined}
        aria-invalid={error ? true : undefined}
        id={selectId}
      />
      {error ? (
        <p className="field-error" id={errorId} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
};
