"use client";

import {
  Children,
  Fragment,
  isValidElement,
  useMemo,
  type ChangeEvent,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";
import { Select as BaseSelect } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement>;

interface ParsedOption {
  value: string;
  label: string;
  disabled?: boolean;
}

function extractNodeText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractNodeText).join("");
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractNodeText(node.props.children);
  }
  return "";
}

function parseOptions(children: ReactNode): ParsedOption[] {
  const result: ParsedOption[] = [];

  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;

    if (child.type === Fragment) {
      const fragmentEl = child as ReactElement<{ children?: ReactNode }>;
      result.push(...parseOptions(fragmentEl.props.children));
      return;
    }

    if (child.type === "option") {
      const optionEl = child as ReactElement<{
        value?: string | number;
        disabled?: boolean;
        children?: ReactNode;
      }>;
      const label = extractNodeText(optionEl.props.children).trim();
      const value =
        optionEl.props.value !== undefined
          ? String(optionEl.props.value)
          : label;
      result.push({
        value,
        label: label || value,
        disabled: Boolean(optionEl.props.disabled),
      });
      return;
    }

    if (child.type === "optgroup") {
      const groupEl = child as ReactElement<{ children?: ReactNode }>;
      result.push(...parseOptions(groupEl.props.children));
    }
  });

  return result;
}

export function Select({
  className,
  children,
  value,
  defaultValue,
  onChange,
  disabled,
  required,
  name,
  id,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
}: SelectProps) {
  const options = useMemo(() => parseOptions(children), [children]);

  const items = useMemo(
    () => options.map((opt) => ({ value: opt.value, label: opt.label })),
    [options]
  );

  const labelByValue = useMemo(() => {
    const map = new Map<string, string>();
    for (const opt of options) {
      if (!map.has(opt.value)) {
        map.set(opt.value, opt.label);
      }
    }
    return map;
  }, [options]);

  const controlledValue =
    value !== undefined ? String(value) : undefined;
  const uncontrolledDefault =
    defaultValue !== undefined
      ? String(defaultValue)
      : options[0]?.value;

  const handleValueChange = (nextValue: string | null) => {
    if (!onChange) return;
    const resolved = nextValue ?? "";
    const syntheticEvent = {
      target: { value: resolved, name: name ?? "" },
      currentTarget: { value: resolved, name: name ?? "" },
    } as ChangeEvent<HTMLSelectElement>;
    onChange(syntheticEvent);
  };

  return (
    <BaseSelect.Root
      value={controlledValue}
      defaultValue={controlledValue === undefined ? uncontrolledDefault : undefined}
      onValueChange={handleValueChange}
      disabled={disabled}
      required={required}
      name={name}
      id={id}
      items={items}
      modal={false}
    >
      <BaseSelect.Trigger
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        className={cn(
          "inline-flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-sm text-slate-900 transition-colors focus-visible:border-sky-500 focus-visible:ring-2 focus-visible:ring-sky-100 focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer touch-manipulation",
          className
        )}
      >
        <BaseSelect.Value className="truncate">
          {(selectedValue: string | null) => {
            const key = selectedValue ?? "";
            return labelByValue.get(key) ?? key;
          }}
        </BaseSelect.Value>
        <BaseSelect.Icon className="flex shrink-0 items-center text-slate-400">
          <ChevronDown className="size-4" />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>

      <BaseSelect.Portal>
        <BaseSelect.Positioner
          side="bottom"
          align="start"
          sideOffset={4}
          alignItemWithTrigger={false}
          className="z-[70] outline-none"
        >
          <BaseSelect.Popup className="max-h-64 min-w-[var(--anchor-width)] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 text-slate-900 shadow-lg outline-none">
            <BaseSelect.List className="flex flex-col gap-0.5">
              {options.map((opt, idx) => (
                <BaseSelect.Item
                  key={`${opt.value}-${idx}`}
                  value={opt.value}
                  disabled={opt.disabled}
                  className="relative flex w-full cursor-pointer select-none items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm text-slate-700 outline-none transition-colors data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-sky-50 data-[highlighted]:text-sky-900 data-[selected]:font-semibold data-[selected]:text-sky-700 touch-manipulation"
                >
                  <BaseSelect.ItemText className="truncate">
                    {opt.label}
                  </BaseSelect.ItemText>
                  <BaseSelect.ItemIndicator className="shrink-0 text-sky-600">
                    <Check className="size-4" />
                  </BaseSelect.ItemIndicator>
                </BaseSelect.Item>
              ))}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}
