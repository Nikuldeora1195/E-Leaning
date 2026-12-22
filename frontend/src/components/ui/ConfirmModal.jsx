import { useEffect } from "react";

const ConfirmModal = ({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "danger",
  busy = false,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !busy) {
        onCancel?.();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const confirmClasses =
    variant === "danger"
      ? "bg-[#b42318] text-white hover:bg-[#912018]"
      : "bg-[#6d28d9] text-white hover:bg-[#5b21b6]";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f1637]/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-md rounded-[28px] border border-[#ece8f7] bg-white p-6 shadow-xl sm:p-7">
        <h2
          id="confirm-modal-title"
          className="text-xl font-semibold text-[#1f1637]"
        >
          {title}
        </h2>
        <p className="mt-3 text-sm leading-6 text-[#6b6680]">{message}</p>

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-full border border-[#ddd6f3] px-5 py-2.5 text-sm font-semibold text-[#4f4864] transition hover:bg-[#f7f3ff] disabled:opacity-60"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`rounded-full px-5 py-2.5 text-sm font-semibold transition disabled:opacity-60 ${confirmClasses}`}
          >
            {busy ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmModal;
