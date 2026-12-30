import { useHydrated } from "@tanstack/react-router";
import { Minus, Plus } from "lucide-react";
import type { FormEvent, ReactNode } from "react";
import { useId, useState } from "react";
import { TextInput } from "@/components/ui/text-input";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import type {
  Category,
  Condition,
  ItemFields,
  OwnerType,
} from "@/lib/inventory";
import {
  CATEGORIES,
  CONDITIONS,
  ITEM_NAME_MAX,
  NOTES_MAX,
  OWNER_TYPES,
  QUANTITY_MAX,
} from "@/lib/inventory";

const ChoiceChips = <T extends string>({
  disabled,
  label,
  onChange,
  options,
  value,
}: {
  disabled?: (option: T) => boolean;
  label: string;
  onChange: (option: T) => void;
  options: { label: string; value: T }[];
  value: T;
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
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
};

const QuantityInput = ({
  error,
  onChange,
  value,
}: {
  error?: string;
  onChange: (value: string) => void;
  value: string;
}) => {
  const { t } = useI18n();
  const step = (by: number) =>
    onChange(
      String(Math.min(QUANTITY_MAX, Math.max(1, (Number(value) || 0) + by)))
    );
  return (
    <div className="stepper">
      <button
        aria-label={t("item.decrease")}
        className="press"
        disabled={Number(value) <= 1}
        onClick={() => step(-1)}
        type="button"
      >
        <Minus aria-hidden size={18} />
      </button>
      <TextInput
        autoComplete="off"
        error={error}
        inputMode="numeric"
        label={t("item.quantity")}
        onChange={(event) => onChange(event.target.value)}
        value={value}
      />
      <button
        aria-label={t("item.increase")}
        className="press"
        onClick={() => step(1)}
        type="button"
      >
        <Plus aria-hidden size={18} />
      </button>
    </div>
  );
};

const EMPTY: ItemFields = {
  name: "",
  category: "uncategorized",
  condition: "unknown",
  ownerType: "shared",
  quantity: 1,
  notes: "",
};

/** CP-02 and IV-03. The caller decides what saving means. */
export const ItemForm = ({
  canMakePersonal = true,
  children,
  error,
  footer,
  initial = EMPTY,
  onSubmit,
  pending,
  submitLabel,
}: {
  canMakePersonal?: boolean;
  /** Extra fields shown before the notes. */
  children?: ReactNode;
  error?: MessageKey;
  /** Shown just above the submit button. */
  footer?: ReactNode;
  initial?: ItemFields;
  onSubmit: (fields: ItemFields, form: FormData) => void;
  pending: boolean;
  submitLabel: string;
}) => {
  const { t } = useI18n();
  const buttonLabel = pending ? t("common.saving") : submitLabel;
  const hydrated = useHydrated();
  const conditionId = useId();
  const notesId = useId();
  const [category, setCategory] = useState<Category>(initial.category);
  const [ownerType, setOwnerType] = useState<OwnerType>(initial.ownerType);
  const [quantity, setQuantity] = useState(String(initial.quantity));
  const [invalid, setInvalid] = useState<"name" | "quantity">();
  const personalLocked = initial.ownerType === "shared" && !canMakePersonal;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name")).trim();
    const count = Number(quantity);
    const countIsValid =
      Number.isInteger(count) && count >= 1 && count <= QUANTITY_MAX;
    if (!(name && countIsValid)) {
      setInvalid(name ? "quantity" : "name");
      return;
    }
    setInvalid(undefined);
    onSubmit(
      {
        name,
        category,
        ownerType,
        quantity: count,
        condition: form.get("condition") as Condition,
        notes: String(form.get("notes")).trim(),
      },
      form
    );
  };

  return (
    <form className="form" method="post" noValidate onSubmit={submit}>
      <TextInput
        autoComplete="off"
        defaultValue={initial.name}
        error={invalid === "name" ? t("item.nameRequired") : undefined}
        label={t("item.name")}
        maxLength={ITEM_NAME_MAX}
        name="name"
        placeholder={t("item.namePlaceholder")}
        required
      />
      <ChoiceChips
        label={t("item.category")}
        onChange={setCategory}
        options={CATEGORIES.map((value) => ({
          value,
          label: t(`category.${value}`),
        }))}
        value={category}
      />
      <div className="columns">
        <QuantityInput
          error={invalid === "quantity" ? t("item.quantityInvalid") : undefined}
          onChange={setQuantity}
          value={quantity}
        />
        <div className="field">
          <label htmlFor={conditionId}>{t("item.condition")}</label>
          <select
            defaultValue={initial.condition}
            id={conditionId}
            name="condition"
          >
            {CONDITIONS.map((condition) => (
              <option key={condition} value={condition}>
                {t(`condition.${condition}`)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="stack">
        <ChoiceChips
          disabled={(option) => option === "personal" && personalLocked}
          label={t("item.owner")}
          onChange={setOwnerType}
          options={OWNER_TYPES.map((value) => ({
            value,
            label: t(`owner.${value}`),
          }))}
          value={ownerType}
        />
        <p className="secondary small">
          {t(personalLocked ? "owner.lockedHint" : `owner.${ownerType}Hint`)}
        </p>
      </div>
      {children}
      <div className="field">
        <label htmlFor={notesId}>{t("item.notes")}</label>
        <textarea
          defaultValue={initial.notes}
          id={notesId}
          maxLength={NOTES_MAX}
          name="notes"
          rows={3}
        />
      </div>
      {footer}
      {error ? (
        <p className="note error" role="alert">
          {t(error)}
        </p>
      ) : null}
      <button
        className="button press"
        disabled={pending || !hydrated}
        type="submit"
      >
        {buttonLabel}
      </button>
    </form>
  );
};
