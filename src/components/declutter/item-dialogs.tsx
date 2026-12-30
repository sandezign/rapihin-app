import { useRef, useState } from "react";
import { useToast } from "@/components/toast";
import { FormDialog } from "@/components/ui/form-dialog";
import { TextInput } from "@/components/ui/text-input";
import { useI18n } from "@/i18n/provider";
import type { ItemSummary } from "@/lib/inventory";
import { useSave } from "@/lib/use-save";
import { saveRelease, separateItem } from "@/server/declutter/functions";
import { DecisionFields } from "./decision-fields";
import { useDecision } from "./use-decision";

interface ItemDialogProps {
  item: ItemSummary;
  onClose: () => void;
}

export const DecideDialog = ({ item, onClose }: ItemDialogProps) => {
  const { t } = useI18n();
  const showToast = useToast();
  const { error, fields, pending, submit } = useDecision(item);
  return (
    <FormDialog
      description={item.name}
      error={error}
      onClose={onClose}
      onSubmit={async () => {
        if (await submit()) {
          showToast(t("decision.saved"));
          onClose();
        }
      }}
      pending={pending}
      submitLabel={t("common.save")}
      title={t("decision.title")}
    >
      <DecisionFields {...fields} />
    </FormDialog>
  );
};

/** The explicit confirmation that something physically left (BR-07, BR-19). */
export const ReleaseDialog = ({ item, onClose }: ItemDialogProps) => {
  const { t } = useI18n();
  const showToast = useToast();
  const { error, pending, save } = useSave();
  return (
    <FormDialog
      description={t("release.confirmBody", {
        name: item.name,
        quantity: item.quantity,
      })}
      error={error}
      onClose={onClose}
      onSubmit={async () => {
        const target = { id: item.id, expectedVersion: item.version };
        if (await save(() => saveRelease({ data: target }))) {
          showToast(t("release.done", { name: item.name }));
          onClose();
        }
      }}
      pending={pending}
      submitLabel={t("release.confirmYes")}
      title={t("release.confirmTitle", { name: item.name })}
    />
  );
};

export const SplitDialog = ({ item, onClose }: ItemDialogProps) => {
  const { t } = useI18n();
  const showToast = useToast();
  const { error, pending, save } = useSave();
  const [invalid, setInvalid] = useState(false);
  const requestId = useRef<string>(undefined);
  const max = item.quantity - 1;

  const submit = async (form: FormData) => {
    const quantity = Number(form.get("quantity"));
    const valid =
      Number.isInteger(quantity) && quantity >= 1 && quantity <= max;
    setInvalid(!valid);
    if (!valid) {
      return;
    }
    requestId.current ??= crypto.randomUUID();
    const data = {
      id: item.id,
      expectedVersion: item.version,
      quantity,
      requestId: requestId.current,
    };
    if (await save(() => separateItem({ data }))) {
      showToast(t("split.saved"));
      onClose();
    }
  };

  return (
    <FormDialog
      description={t("split.body")}
      error={error}
      onClose={onClose}
      onSubmit={submit}
      pending={pending}
      submitLabel={t("split.submit")}
      title={t("split.title")}
    >
      <TextInput
        autoComplete="off"
        defaultValue="1"
        error={invalid ? t("split.invalid", { max }) : undefined}
        inputMode="numeric"
        label={t("split.quantity", { max })}
        name="quantity"
      />
    </FormDialog>
  );
};
