import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import type { Result } from "@/lib/result";
import { useSave } from "@/lib/use-save";
import { FormDialog } from "./form-dialog";
import { TextInput } from "./text-input";

/** Asks for one name: a Family Space, room, storage or section. */
export const NameDialog = ({
  initialName = "",
  label,
  maxLength,
  onClose,
  onSave,
  requiredMessage,
  title,
}: {
  initialName?: string;
  label: string;
  maxLength: number;
  onClose: () => void;
  onSave: (name: string) => Promise<Result<unknown>>;
  requiredMessage: MessageKey;
  title: string;
}) => {
  const { t } = useI18n();
  const { error, pending, save, setError } = useSave();

  const submit = async (form: FormData) => {
    const name = String(form.get("name")).trim();
    if (!name) {
      setError(requiredMessage);
      return;
    }
    if (await save(() => onSave(name))) {
      onClose();
    }
  };

  return (
    <FormDialog
      onClose={onClose}
      onSubmit={submit}
      pending={pending}
      submitLabel={t("common.save")}
      title={title}
    >
      <TextInput
        autoComplete="off"
        defaultValue={initialName}
        error={error && t(error)}
        label={label}
        maxLength={maxLength}
        name="name"
        required
      />
    </FormDialog>
  );
};
