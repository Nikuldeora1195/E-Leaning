import LessonEditorForm from "./LessonEditorForm";
import MediaPreview from "./MediaPreview";
import { ArrowDownIcon, ArrowUpIcon } from "../ui/Icons";

const LessonCard = ({
  lesson,
  lessonIndex,
  totalLessons,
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
  onMoveLesson,
}) => (
  <div className="rounded-[24px] border border-[#e9e4f5] bg-[#faf8ff]">
    <div className="flex flex-col gap-3 border-b border-[#e9e4f5] bg-white px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#f3effe] text-xs font-semibold text-[#6d28d9]">
          {lessonIndex + 1}
        </span>
        <h3 className="min-w-0 break-words text-lg font-semibold text-[#1b1433]">
          {lesson.title}
        </h3>
        {isStudent && (
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              done
                ? "bg-[#eaf9f0] text-[#157a49]"
                : "bg-[#f3effe] text-[#6d28d9]"
            }`}
          >
            {done ? "Completed" : "Pending"}
          </span>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {isTeacher && onMoveLesson && (
          <>
            <button
              type="button"
              disabled={lessonIndex === 0 || Boolean(busyId)}
              onClick={() => onMoveLesson(lessonIndex, -1)}
              aria-label={`Move lesson ${lesson.title} up`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#d5cce9] text-[#4a4263] transition hover:bg-[#f3effe] disabled:opacity-40"
            >
              <ArrowUpIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={lessonIndex === totalLessons - 1 || Boolean(busyId)}
              onClick={() => onMoveLesson(lessonIndex, 1)}
              aria-label={`Move lesson ${lesson.title} down`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#d5cce9] text-[#4a4263] transition hover:bg-[#f3effe] disabled:opacity-40"
            >
              <ArrowDownIcon className="h-4 w-4" />
            </button>
          </>
        )}
        {isTeacher && (
          <>
            <button
              type="button"
              onClick={() => onStartEdit(lesson)}
              className="rounded-full border border-[#d5cce9] px-4 py-2 text-xs font-semibold text-[#4a4263] transition hover:bg-[#faf8ff]"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => onRequestDelete(lesson)}
              disabled={busyId === lesson._id}
              className="rounded-full border border-[#f5c2c2] px-4 py-2 text-xs font-semibold text-[#b42318] transition hover:bg-[#fef2f2] disabled:opacity-70"
            >
              Delete
            </button>
          </>
        )}
        {isStudent && (
          <button
            type="button"
            onClick={() => onComplete(lesson._id)}
            disabled={done}
            className={`rounded-full px-5 py-2 text-xs font-semibold transition ${
              done
                ? "cursor-default bg-[#eaf9f0] text-[#157a49]"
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
          <div className="rounded-2xl bg-white p-5">
            <p className="whitespace-pre-line font-serif text-[16px] leading-8 text-[#3f3757]">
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
