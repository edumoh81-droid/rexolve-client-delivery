import { useRef, useState } from "react";
import { FolderUp, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { entriesFromDrop, itemsFromEntries, itemsFromFiles, type PickedItem } from "@/lib/upload-items";
import { cn } from "@/lib/utils";

/** Drop files or whole folders, or pick them. No typing involved. */
export function DropZone({
  name,
  title,
  hint,
  accept,
  disabled,
  onItems,
}: {
  name: string;
  title: string;
  hint: string;
  accept?: string;
  disabled?: boolean;
  onItems: (items: PickedItem[]) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  function fromInput(input: HTMLInputElement) {
    const items = itemsFromFiles(Array.from(input.files ?? []));
    input.value = "";
    if (items.length > 0) onItems(items);
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (disabled) return;
        const entries = entriesFromDrop(e.dataTransfer);
        const plain = Array.from(e.dataTransfer.files);
        void (entries.length > 0 ? itemsFromEntries(entries) : Promise.resolve(itemsFromFiles(plain))).then((items) => {
          if (items.length > 0) onItems(items);
        });
      }}
      className={cn(
        "flex flex-col items-center rounded-lg border border-dashed px-6 py-8 text-center transition-colors",
        over ? "border-primary bg-accent" : "border-input bg-muted/40",
        disabled && "opacity-60",
      )}
    >
      <UploadCloud className="size-6 text-primary" />
      <p className="mt-2 text-sm font-semibold text-foreground">{title}</p>
      <p className="mt-1 max-w-md text-xs text-muted-foreground">{hint}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => fileInput.current?.click()}>
          <UploadCloud />
          Choose files
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => folderInput.current?.click()}>
          <FolderUp />
          Choose folder
        </Button>
      </div>
      <input
        ref={fileInput}
        type="file"
        multiple
        {...(accept ? { accept } : {})}
        className="sr-only"
        tabIndex={-1}
        data-testid={`${name}-files`}
        aria-label={`${title}: files`}
        onChange={(e) => fromInput(e.target)}
      />
      <input
        ref={folderInput}
        type="file"
        multiple
        {...{ webkitdirectory: "" }}
        className="sr-only"
        tabIndex={-1}
        data-testid={`${name}-folder`}
        aria-label={`${title}: folder`}
        onChange={(e) => fromInput(e.target)}
      />
    </div>
  );
}
