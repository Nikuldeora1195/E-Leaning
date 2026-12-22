import LessonEditorForm from "./LessonEditorForm";
import MediaPreview from "./MediaPreview";

const LessonCard = ({
  lesson,
  isStudent,
  isTeacher,
  done,
  editing,
  editValue,
  busyId,
  onStartEdit,
  onEditChange,
  onUploadEditFile,
  onSaveEdit,
  onCancelEdit,
  onRequestDelete,
  onComplete,
}) => (
  <div className="rounded-[28px] border border-[#ece8f7] bg-[#fcfbff]">
    <div className="flex flex-col gap-4 border-b border-[#ece8f7] bg-white px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-xl font-semibold text-[#1f1637]">
          {lesson.title}
        </h3>
        {isStudent && (
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              done
                ? "bg-[#e8fbef] text-[#18794e]"
                : "bg-[#f4f0ff] text-[#6d28d9]"
            }`}
          >
            {done ? "Completed" : "Pending"}
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        {isTeacher && (
          <>
            <button
              type="button"
              onClick={() => onStartEdit(lesson)}
              className="rounded-full border border-[#ddd6f3] px-4 py-2 text-sm font-semibold text-[#4f4864] transition hover:bg-white"
            >
              Edit Lesson
            </button>
            <button
              type="button"
              onClick={() => onRequestDelete(lesson)}
              disabled={busyId === lesson._id}
              className="rounded-full border border-[#f2c5c5] px-4 py-2 text-sm font-semibold text-[#b42318] transition hover:bg-[#fff5f5] disabled:opacity-70"
            >
              Delete Lesson
            </button>
          </>
        )}
        {isStudent && (
          <button
            type="button"
            onClick={() => onComplete(lesson._id)}
            disabled={done}
            className={`rounded-full px-5 py-2.5 text-sm font-semibold transition ${
              done
                ? "cursor-default bg-[#e8fbef] text-[#18794e]"
                : "bg-[#6d28d9] text-white hover:bg-[#5b21b6]"
            }`}
          >
            {done ? "Completed" : "Mark Complete"}
          </button>
        )}
      </div>
    </div>

    <div className="space-y-5 p-5 sm:p-6">
      {editing ? (
        <LessonEditorForm
          value={editValue}
          onChange={onEditChange}
          onUploadFile={onUploadEditFile}
          onSubmit={onSaveEdit}
          onSecondary={onCancelEdit}
          submitLabel="Save Lesson"
          secondaryLabel="Cancel"
          busy={busyId === lesson._id}
          rows={8}
        />
      ) : (
        <>
          <div className="rounded-3xl bg-white p-5">
            <p className="whitespace-pre-line font-serif text-[17px] leading-8 text-[#433b5d]">
              {lesson.content}
            </p>
          </div>
          <MediaPreview item={lesson} />
        </>
      )}
    </div>
  </div>
);

export default LessonCard;
