import { useRef } from "react";
import { NameDialog } from "@/components/ui/name-dialog";
import { useI18n } from "@/i18n/provider";
import type { Place } from "@/lib/inventory";
import { PLACE_NAME_MAX } from "@/lib/inventory";
import { savePlace } from "@/server/spaces/functions";

const LABELS = {
  room: { title: "spaces.addRoom", label: "spaces.roomName" },
  storage: { title: "spaces.addStorage", label: "spaces.storageName" },
  section: { title: "spaces.addSection", label: "spaces.sectionName" },
} as const;

/** SP-01 and SP-03. The parent decides whether this adds a room, storage or section. */
export const AddPlaceDialog = ({
  onClose,
  parent,
}: {
  onClose: () => void;
  parent: Pick<Place, "id" | "type"> | null;
}) => {
  const { t } = useI18n();
  const requestId = useRef<string>(undefined);
  const childType = parent?.type === "room" ? "storage" : "section";
  const { label, title } = LABELS[parent ? childType : "room"];
  return (
    <NameDialog
      label={t(label)}
      maxLength={PLACE_NAME_MAX}
      onClose={onClose}
      onSave={(name) => {
        requestId.current ??= crypto.randomUUID();
        return savePlace({
          data: {
            name,
            parentId: parent?.id ?? null,
            requestId: requestId.current,
          },
        });
      }}
      requiredMessage="spaces.nameRequired"
      title={t(title)}
    />
  );
};
