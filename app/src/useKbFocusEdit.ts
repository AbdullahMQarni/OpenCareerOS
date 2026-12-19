import { useEffect } from "react";

/** Open an edit modal once when a row with `focusId` appears in `items`. */
export function useKbFocusEdit<T extends { id: string }>(
  items: T[],
  focusId: string | undefined,
  openEdit: (item: T) => void,
  onHandled?: () => void,
) {
  useEffect(() => {
    if (!focusId) return;
    const item = items.find((row) => row.id === focusId);
    if (item) {
      openEdit(item);
      onHandled?.();
    }
  }, [focusId, items, openEdit, onHandled]);
}
