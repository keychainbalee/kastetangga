"use client";

import { useMemo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

export function PaginationControls({
  totalItems,
  currentPage,
  pageSize,
  onPageChange,
  onPageSizeChange,
  itemLabel = "data",
  pageSizeOptions = [10, 20, 50],
  className = "",
}: {
  totalItems: number;
  currentPage: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  itemLabel?: string;
  pageSizeOptions?: number[];
  className?: string;
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * pageSize;

  const pageNumbers = useMemo(() => {
    const pages: Array<number | "ellipsis"> = [];
    if (totalPages <= 5) {
      for (let i = 1; i <= totalPages; i += 1) pages.push(i);
      return pages;
    }
    pages.push(1);
    if (safePage > 3) pages.push("ellipsis");
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let i = start; i <= end; i += 1) pages.push(i);
    if (safePage < totalPages - 2) pages.push("ellipsis");
    pages.push(totalPages);
    return pages;
  }, [safePage, totalPages]);

  if (totalItems === 0) return null;

  return (
    <div
      className={`p-3.5 sm:px-5 sm:py-3.5 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-3 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 text-xs text-slate-500">
        <span>
          Menampilkan{" "}
          <strong className="text-slate-800">
            {startIndex + 1}–{Math.min(startIndex + pageSize, totalItems)}
          </strong>{" "}
          dari <strong className="text-slate-800">{totalItems}</strong>{" "}
          {itemLabel}
        </span>

        <Select
          aria-label={`Jumlah ${itemLabel} per halaman`}
          value={String(pageSize)}
          onChange={(e) => {
            onPageSizeChange(Number(e.target.value));
            onPageChange(1);
          }}
          className="w-auto h-8 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-700"
        >
          {pageSizeOptions.map((opt) => (
            <option key={opt} value={String(opt)}>
              {opt} / halaman
            </option>
          ))}
        </Select>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={safePage <= 1}
            onClick={() => onPageChange(Math.max(1, safePage - 1))}
            aria-label="Halaman sebelumnya"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sebelumnya</span>
          </Button>

          {pageNumbers.map((page, idx) =>
            page === "ellipsis" ? (
              <span
                key={`ellipsis-${idx}`}
                className="px-1.5 text-xs text-slate-400 select-none"
              >
                …
              </span>
            ) : (
              <Button
                key={page}
                type="button"
                size="xs"
                variant={safePage === page ? "default" : "outline"}
                onClick={() => onPageChange(page)}
                className="min-w-7 px-2"
              >
                {page}
              </Button>
            )
          )}

          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
            aria-label="Halaman berikutnya"
          >
            <span className="hidden sm:inline">Berikutnya</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      )}
    </div>
  );
}
