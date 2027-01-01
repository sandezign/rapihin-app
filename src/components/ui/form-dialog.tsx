import type { FormEvent, ReactNode } from "react";
import { useId, useRef } from "react";
import HoldButton from "@/components/kokonutui/hold-button";
import { Button } from "@/components/ui/button";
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
  holdToSubmit = false,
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
  /** The submit button must be held, for steps that should not be one tap. */
  holdToSubmit?: boolean;
  onClose: () => void;
  onSubmit: (form: FormData) => void;
  pending: boolean;
  submitLabel: string;
  title: string;
}) => {
  const { t } = useI18n();
  const buttonLabel = pending ? t("common.saving") : submitLabel;
  const formId = useId();
  const form = useRef<HTMLFormElement>(null);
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
          <Button compact onClick={onClose} type="button" variant="quiet">
            {t("common.cancel")}
          </Button>
          {holdToSubmit ? (
            <HoldButton
              completeLabel={t("common.saving")}
              disabled={pending || !canSubmit}
              holdingLabel={t("release.holding")}
              onHoldComplete={() => form.current?.requestSubmit()}
            >
              {buttonLabel}
            </HoldButton>
          ) : (
            <button
              className={`button compact press ${danger ? "destructive" : ""}`}
              disabled={pending || !canSubmit}
              form={formId}
              type="submit"
            >
              {buttonLabel}
            </button>
          )}
        </>
      }
      onOpenChange={onClose}
      open
      title={title}
    >
      <form
        className="stack"
        id={formId}
        noValidate
        onSubmit={submit}
        ref={form}
      >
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
