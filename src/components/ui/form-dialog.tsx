import type { FormEvent, ReactNode } from "react";
import { useId } from "react";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import { Dialog } from "./dialog";

/** A dialog with one form, a Cancel button and a submit button. */
export const FormDialog = ({
  canSubmit = true,
  children,
  danger = false,
  description,
  error,
  onClose,
  onSubmit,
  pending,
  submitLabel,
  title,
}: {
  canSubmit?: boolean;
  children?: ReactNode;
  danger?: boolean;
  description?: string;
  error?: MessageKey;
  onClose: () => void;
  onSubmit: (form: FormData) => void;
  pending: boolean;
  submitLabel: string;
  title: string;
}) => {
  const { t } = useI18n();
  const buttonLabel = pending ? t("common.saving") : submitLabel;
  const formId = useId();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit(new FormData(event.currentTarget));
  };
  return (
    <Dialog
      closeLabel={t("common.close")}
      description={description}
      footer={
        <>
          <button
            className="button quiet compact press"
            onClick={onClose}
            type="button"
          >
            {t("common.cancel")}
          </button>
          <button
            className={`button compact press ${danger ? "destructive" : ""}`}
            disabled={pending || !canSubmit}
            form={formId}
            type="submit"
          >
            {buttonLabel}
          </button>
        </>
      }
      onOpenChange={onClose}
      open
      title={title}
    >
      <form className="stack" id={formId} noValidate onSubmit={submit}>
        {children}
        {error ? (
          <p className="field-error" role="alert">
            {t(error)}
          </p>
        ) : null}
      </form>
    </Dialog>
  );
};
