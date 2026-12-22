import MediaPreview from "./MediaPreview";

const LessonEditorForm = ({
  value,
  onChange,
  onUploadFile,
  onSubmit,
  onSecondary,
  submitLabel,
  secondaryLabel = "Clear",
  busy = false,
  rows = 7,
}) => (
  <div className="space-y-4">
    <div className="grid gap-4 md:grid-cols-2">
      <input
        type="text"
        value={value.title}
        onChange={(e) => onChange("title", e.target.value)}
        placeholder="Lesson title"
        className="rounded-2xl border border-[#ddd6f3] px-4 py-3 text-sm text-[#1f1637] outline-none transition focus:border-[#6d28d9]"
      />
      <input
        type="text"
        value={value.videoUrl}
        onChange={(e) => onChange("videoUrl", e.target.value)}
        placeholder="YouTube or direct video URL"
        className="rounded-2xl border border-[#ddd6f3] px-4 py-3 text-sm text-[#1f1637] outline-none transition focus:border-[#6d28d9]"
      />
    </div>
    <textarea
      rows={rows}
      value={value.content}
      onChange={(e) => onChange("content", e.target.value)}
      placeholder="Write simple lesson notes"
      className="w-full resize-none rounded-3xl border border-[#ddd6f3] px-5 py-4 font-serif text-[16px] leading-8 text-[#433b5d] outline-none transition focus:border-[#6d28d9]"
    />
    <div className="grid gap-4 md:grid-cols-2">
      <input
        type="text"
        value={value.imageUrl}
        onChange={(e) => onChange("imageUrl", e.target.value)}
        placeholder="Direct image URL"
        className="rounded-2xl border border-[#ddd6f3] px-4 py-3 text-sm text-[#1f1637] outline-none transition focus:border-[#6d28d9]"
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="cursor-pointer rounded-2xl border border-dashed border-[#d7caf8] bg-white px-4 py-3 text-center text-sm font-medium text-[#6d28d9] transition hover:bg-[#f7f3ff]">
          Upload Image
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => onUploadFile("imageUrl", e.target.files?.[0])}
          />
        </label>
        <label className="cursor-pointer rounded-2xl border border-dashed border-[#d7caf8] bg-white px-4 py-3 text-center text-sm font-medium text-[#6d28d9] transition hover:bg-[#f7f3ff]">
          Upload Video
          <input
            type="file"
            accept="video/*"
            className="hidden"
            onChange={(e) => onUploadFile("videoUrl", e.target.files?.[0])}
          />
        </label>
      </div>
    </div>
    {(value.imageUrl || value.videoUrl) && <MediaPreview item={value} />}
    <div className="flex flex-wrap gap-3">
      <button
        type="button"
        onClick={onSubmit}
        disabled={busy}
        className="rounded-full bg-[#6d28d9] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#5b21b6] disabled:opacity-70"
      >
        {busy ? "Saving..." : submitLabel}
      </button>
      <button
        type="button"
        onClick={onSecondary}
        className="rounded-full border border-[#ddd6f3] px-6 py-3 text-sm font-semibold text-[#4f4864] transition hover:bg-white"
      >
        {secondaryLabel}
      </button>
    </div>
  </div>
);

export default LessonEditorForm;
