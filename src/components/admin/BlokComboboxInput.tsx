"use client";

import { useMemo, useRef, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { Check, ChevronDown, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export default function BlokComboboxInput({
  value,
  onChange,
  options,
  placeholder = "Contoh: Ciliwung 1",
  required = false,
  disabled = false,
}: {
  value: string;
  onChange: (nextValue: string) => void;
  options: string[];
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [isFiltering, setIsFiltering] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);

  const normalizedQuery = value.trim().toLowerCase();

  const visibleOptions = useMemo(() => {
    if (!isFiltering || !normalizedQuery) {
      return options;
    }
    return options.filter((opt) =>
      opt.toLowerCase().includes(normalizedQuery)
    );
  }, [options, isFiltering, normalizedQuery]);

  const hasExactMatch = useMemo(() => {
    if (!normalizedQuery) return true;
    return options.some((opt) => opt.toLowerCase() === normalizedQuery);
  }, [options, normalizedQuery]);

  const handleSelect = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
    setIsFiltering(false);
  };

  return (
    <Popover.Root
      open={open}
      modal={false}
      onOpenChange={(nextOpen, eventDetails) => {
        if (!nextOpen && eventDetails.reason === "outside-press") {
          const target = eventDetails.event?.target;
          if (target instanceof Node && anchorRef.current?.contains(target)) {
            return;
          }
        }
        setOpen(nextOpen);
        if (!nextOpen) {
          setIsFiltering(false);
        }
      }}
    >
      <div ref={anchorRef} className="relative flex items-center">
        <Input
          type="text"
          value={value}
          onFocus={() => {
            if (!disabled) {
              setOpen(true);
              setIsFiltering(false);
            }
          }}
          onClick={() => {
            if (!disabled) {
              setOpen(true);
              setIsFiltering(false);
            }
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setIsFiltering(true);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              setIsFiltering(false);
            } else if (e.key === "ArrowDown") {
              setOpen(true);
            }
          }}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          className="pr-10"
        />

        <button
          type="button"
          aria-label="Tampilkan daftar gang"
          aria-expanded={open}
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setOpen((prev) => !prev);
            setIsFiltering(false);
          }}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 flex size-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 disabled:pointer-events-none disabled:opacity-50 cursor-pointer touch-manipulation"
        >
          <ChevronDown
            className={cn("size-4 transition-transform", open && "rotate-180")}
          />
        </button>
      </div>

      <Popover.Portal>
        <Popover.Positioner
          anchor={anchorRef}
          side="bottom"
          align="start"
          sideOffset={4}
          className="z-[70] outline-none"
        >
          <Popover.Popup
            initialFocus={false}
            finalFocus={false}
            className="max-h-56 w-[var(--anchor-width)] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 text-slate-900 shadow-lg outline-none"
          >
            <div className="flex flex-col gap-0.5" role="listbox">
              {visibleOptions.map((blok) => {
                const isSelected =
                  blok.toLowerCase() === normalizedQuery && normalizedQuery !== "";
                return (
                  <button
                    key={blok}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelect(blok)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors cursor-pointer touch-manipulation",
                      isSelected
                        ? "bg-sky-50 font-semibold text-sky-700"
                        : "text-slate-700 hover:bg-sky-50 hover:text-sky-900"
                    )}
                  >
                    <span className="truncate">{blok}</span>
                    {isSelected && (
                      <Check className="size-4 shrink-0 text-sky-600" />
                    )}
                  </button>
                );
              })}

              {!hasExactMatch && value.trim() && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSelect(value.trim())}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm font-medium text-sky-700 transition-colors hover:bg-sky-50 cursor-pointer touch-manipulation"
                >
                  <Plus className="size-4 shrink-0" />
                  <span className="truncate">
                    Gunakan &ldquo;{value.trim()}&rdquo;
                  </span>
                </button>
              )}

              {visibleOptions.length === 0 && !value.trim() && (
                <p className="px-2.5 py-2 text-xs text-slate-400">
                  Belum ada daftar gang.
                </p>
              )}
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
