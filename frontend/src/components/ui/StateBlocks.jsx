export const LoadingSpinner = ({ className = "h-64" }) => (
  <div className={`flex items-center justify-center ${className}`}>
    <div
      className="h-12 w-12 animate-spin rounded-full border-4 border-[#e7e0fb] border-t-[#6d28d9]"
      role="status"
      aria-label="Loading"
    ></div>
  </div>
);

export const ErrorBanner = ({ message, onRetry }) => {
  if (!message) return null;

  return (
    <div
      className="flex flex-col gap-3 rounded-2xl border border-[#f8caca] bg-[#fff5f5] px-4 py-3 text-sm text-[#b42318] sm:flex-row sm:items-center sm:justify-between"
      role="alert"
    >
      <span className="font-medium">{message}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-full border border-[#f2c5c5] bg-white px-4 py-1.5 text-xs font-semibold text-[#b42318] hover:bg-[#fff1f1]"
        >
          Retry
        </button>
      )}
    </div>
  );
};

export const EmptyState = ({ title, description, action }) => (
  <section className="rounded-[28px] border border-dashed border-[#ddd6f3] bg-white px-6 py-16 text-center shadow-sm">
    <h2 className="text-2xl font-semibold text-[#1f1637]">{title}</h2>
    {description && (
      <p className="mt-2 text-sm text-[#6b6680]">{description}</p>
    )}
    {action && <div className="mt-5 flex justify-center">{action}</div>}
  </section>
);
