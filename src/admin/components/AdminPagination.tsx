import React from "react";
import { ChevronLeft, ChevronRight, ChevronDown } from "lucide-react";

export interface AdminPaginationProps {
  currentPage: number;
  totalItems: number;
  itemsPerPage: number;
  onPageChange: (page: number) => void;
  onItemsPerPageChange?: (size: number) => void;
  pageSizeOptions?: number[];
  itemUnitName?: string;
  variant?: "footer" | "standalone";
  accent?: "orange" | "blue";
  className?: string;
}

export const AdminPagination: React.FC<AdminPaginationProps> = ({
  currentPage,
  totalItems,
  itemsPerPage,
  onPageChange,
  onItemsPerPageChange,
  pageSizeOptions = [10, 20, 50, 100],
  itemUnitName = "items",
  variant = "footer",
  accent = "orange",
  className = "",
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  const isStandalone = variant === "standalone";
  const isBlue = accent === "blue";

  // Generate page list matching Ant Design style: 1 2 3 4 5 ... totalPages
  const getPageNumbers = (): (number | string)[] => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    if (currentPage <= 4) {
      return [1, 2, 3, 4, 5, "...", totalPages];
    }

    if (currentPage >= totalPages - 3) {
      return [
        1,
        "...",
        totalPages - 4,
        totalPages - 3,
        totalPages - 2,
        totalPages - 1,
        totalPages,
      ];
    }

    return [
      1,
      "...",
      currentPage - 1,
      currentPage,
      currentPage + 1,
      "...",
      totalPages,
    ];
  };

  const pages = getPageNumbers();

  const handlePrev = () => {
    if (currentPage > 1) {
      onPageChange(currentPage - 1);
    }
  };

  const handleNext = () => {
    if (currentPage < totalPages) {
      onPageChange(currentPage + 1);
    }
  };

  const activePageCls = isBlue
    ? "border border-[#0b66f5] dark:border-blue-400 text-[#0b66f5] dark:text-blue-300 font-semibold bg-white dark:bg-slate-900"
    : "border border-[#f97316] dark:border-orange-400 text-[#f97316] dark:text-orange-400 font-semibold bg-white dark:bg-slate-900";

  const inactivePageCls = isBlue
    ? "border border-transparent text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800/80 hover:border-[#0b66f5]/50 hover:text-[#0b66f5] dark:hover:border-blue-400/50 dark:hover:text-blue-300"
    : "border border-transparent text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800/80 hover:border-[#f97316]/50 hover:text-[#f97316] dark:hover:border-orange-400/50 dark:hover:text-orange-400";

  const navBtnHoverCls = isBlue
    ? "hover:text-[#0b66f5] dark:hover:text-blue-300"
    : "hover:text-[#f97316] dark:hover:text-orange-400";

  const selectHoverFocusCls = isBlue
    ? "hover:border-[#0b66f5] focus:border-[#0b66f5] dark:hover:border-blue-400 dark:focus:border-blue-400"
    : "hover:border-[#f97316] focus:border-[#f97316] dark:hover:border-orange-400 dark:focus:border-orange-400";

  return (
    <div
      className={`flex flex-wrap items-center justify-center sm:justify-end gap-2 sm:gap-2.5 text-[13px] select-none ${
        isStandalone
          ? "pt-2 pb-1 px-0 bg-transparent border-0"
          : "p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
      } ${className}`}
    >
      {/* Total items */}
      <div className="text-[13px] font-normal text-slate-700 dark:text-slate-300 shrink-0 mr-1.5 tabular-nums">
        Total {totalItems.toLocaleString()} {itemUnitName}
      </div>

      {/* Previous chevron */}
      <button
        type="button"
        onClick={handlePrev}
        disabled={currentPage <= 1}
        aria-label="Previous page"
        className={`w-8 h-8 flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:text-slate-300 dark:disabled:text-slate-600 disabled:hover:text-slate-300 dark:disabled:hover:text-slate-600 disabled:cursor-not-allowed transition-colors cursor-pointer rounded-md ${navBtnHoverCls}`}
      >
        <ChevronLeft className="w-4 h-4" strokeWidth={1.9} />
      </button>

      {/* Number Buttons */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {pages.map((page, idx) => {
          if (page === "...") {
            return (
              <span
                key={`ellipsis-${idx}`}
                className="w-7 h-8 text-center text-slate-400 dark:text-slate-500 text-xs font-medium tracking-[0.2em] flex items-center justify-center select-none"
              >
                •••
              </span>
            );
          }

          const pageNum = page as number;
          const isActive = pageNum === currentPage;

          return (
            <button
              key={`page-${pageNum}`}
              type="button"
              onClick={() => onPageChange(pageNum)}
              aria-current={isActive ? "page" : undefined}
              className={`min-w-[32px] h-8 px-2.5 flex items-center justify-center text-[13px] font-medium rounded-md transition-colors cursor-pointer tabular-nums ${
                isActive ? activePageCls : inactivePageCls
              }`}
            >
              {pageNum}
            </button>
          );
        })}
      </div>

      {/* Next chevron */}
      <button
        type="button"
        onClick={handleNext}
        disabled={currentPage >= totalPages}
        aria-label="Next page"
        className={`w-8 h-8 flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:text-slate-300 dark:disabled:text-slate-600 disabled:hover:text-slate-300 dark:disabled:hover:text-slate-600 disabled:cursor-not-allowed transition-colors cursor-pointer rounded-md ${navBtnHoverCls}`}
      >
        <ChevronRight className="w-4 h-4" strokeWidth={1.9} />
      </button>

      {/* Page Size Selector */}
      {onItemsPerPageChange && (
        <div className="relative inline-flex items-center ml-1.5">
          <select
            aria-label="Items per page"
            value={itemsPerPage}
            onChange={(e) => {
              const newSize = Number(e.target.value);
              onItemsPerPageChange(newSize);
              onPageChange(1);
            }}
            className={`h-8 appearance-none bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-[13px] font-normal rounded-md pl-3 pr-8 focus:outline-none transition-colors cursor-pointer ${selectHoverFocusCls}`}
          >
            {pageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt} / page
              </option>
            ))}
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
        </div>
      )}
    </div>
  );
};
