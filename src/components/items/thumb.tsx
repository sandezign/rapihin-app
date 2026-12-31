import { Drawing } from "@/components/drawing";
import type { Category, ItemSummary } from "@/lib/inventory";
import { photoUrl } from "@/lib/photo";

/** The item's photo, or its category's drawing when it has none. */
export const Thumb = ({
  drawingSize = 32,
  item,
}: {
  drawingSize?: number;
  item: { category: Category; photoId: string | null };
}) => (
  <span aria-hidden className="thumb">
    {item.photoId ? (
      <img
        alt=""
        height={240}
        loading="lazy"
        src={photoUrl(item.photoId, "thumb")}
        width={240}
      />
    ) : (
      <Drawing name={item.category} size={drawingSize} />
    )}
  </span>
);

const STACK_MAX = 3;

export const ThumbStack = ({ items }: { items: ItemSummary[] }) => (
  <span aria-hidden className="thumb-stack">
    {items.slice(0, STACK_MAX).map((item) => (
      <Thumb drawingSize={24} item={item} key={item.id} />
    ))}
  </span>
);
