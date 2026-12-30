import type { ComponentPropsWithRef } from "react";
import { useId } from "react";

type TextInputProps = ComponentPropsWithRef<"input"> & {
  error?: string;
  label: string;
};

export const TextInput = ({ error, label, ...props }: TextInputProps) => {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        {...props}
        aria-describedby={error ? errorId : undefined}
        aria-invalid={error ? true : undefined}
        id={id}
      />
      {error ? (
        <p className="field-error" id={errorId} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
};
