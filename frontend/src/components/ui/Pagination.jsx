const Pagination = ({ pagination, onPageChange, disabled = false }) => {
  if (!pagination || pagination.total === 0 || pagination.totalPages <= 1) {
    return null;
  }

  const { page, limit, total, totalPages, hasPrevPage, hasNextPage } = pagination;
  const start = (page - 1) * limit + 1;
  const end = Math.min(page * limit, total);

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-col items-center justify-between gap-4 rounded-[24px] border border-[#ece8f7] bg-white px-5 py-4 shadow-sm sm:flex-row"
    >
      <p className="text-sm text-[#6b6680]">
        Showing <span className="font-semibold text-[#1f1637]">{start}</span>–
        <span className="font-semibold text-[#1f1637]">{end}</span> of{" "}
        <span className="font-semibold text-[#1f1637]">{total}</span>
      </p>

      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={!hasPrevPage || disabled}
          onClick={() => onPageChange(page - 1)}
          className="rounded-full border border-[#ddd6f3] px-4 py-2 text-sm font-medium text-[#4f4864] transition hover:bg-[#f7f3ff] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Previous
        </button>

        <span className="text-sm font-medium text-[#1f1637]">
          Page {page} of {totalPages}
        </span>

        <button
          type="button"
          disabled={!hasNextPage || disabled}
          onClick={() => onPageChange(page + 1)}
          className="rounded-full border border-[#ddd6f3] px-4 py-2 text-sm font-medium text-[#4f4864] transition hover:bg-[#f7f3ff] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Next
        </button>
      </div>
    </nav>
  );
};

export default Pagination;
