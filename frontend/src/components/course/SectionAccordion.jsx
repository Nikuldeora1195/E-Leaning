import LessonCard from "./LessonCard";
import LessonEditorForm from "./LessonEditorForm";
import { ArrowDownIcon, ArrowUpIcon } from "../ui/Icons";

const SectionAccordion = ({
  section,
  sectionIndex,
  totalSections,
  isOpen,
  isStudent,
  isTeacher,
  completedLessons,
  busyId,
  editingSection,
  editSectionTitle,
  editLessonId,
  editLesson,
  draftLesson,
  onToggle,
  onMoveSection,
  onMoveLesson,
  onStartEditSection,
  onEditSectionTitleChange,
  onSaveSection,
  onCancelEditSection,
  onRequestDeleteSection,
  onStartEditLesson,
  onEditLessonChange,
  onUploadEditFile,
  onSaveLesson,
  onCancelEditLesson,
  onRequestDeleteLesson,
  onCompleteLesson,
  onDraftChange,
  onUploadDraftFile,
  onAddLesson,
  onClearDraft,
}) => {
  const sectionProgress =
    section.lessons.length > 0
      ? Math.round(
          (section.lessons.filter((lesson) =>
            completedLessons.includes(lesson._id)
          ).length /
            section.lessons.length) *
            100
        )
      : 0;

  return (
    <article className="lmx-card overflow-hidden">
      <div className="border-b border-[#f0ecf8] bg-[#faf8ff] px-5 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <button
            type="button"
            onClick={() => onToggle(section._id)}
            className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#6d28d9] text-sm font-semibold text-white">
              {sectionIndex + 1}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-semibold text-[#1b1433]">
                {section.title}
              </h2>
              <p className="mt-0.5 text-xs text-[#6e6785]">
                {section.lessons.length}{" "}
                {section.lessons.length === 1 ? "lesson" : "lessons"}
                {isStudent && section.lessons.length > 0 && (
                  <> • {sectionProgress}% done</>
                )}
              </p>
            </div>
          </button>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isTeacher && onMoveSection && (
              <>
                <button
                  type="button"
                  disabled={sectionIndex === 0 || Boolean(busyId)}
                  onClick={() => onMoveSection(sectionIndex, -1)}
                  aria-label={`Move section ${section.title} up`}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#d5cce9] bg-white text-[#4a4263] transition hover:bg-[#f3effe] disabled:opacity-40"
                >
                  <ArrowUpIcon className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={sectionIndex === totalSections - 1 || Boolean(busyId)}
                  onClick={() => onMoveSection(sectionIndex, 1)}
                  aria-label={`Move section ${section.title} down`}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#d5cce9] bg-white text-[#4a4263] transition hover:bg-[#f3effe] disabled:opacity-40"
                >
                  <ArrowDownIcon className="h-4 w-4" />
                </button>
              </>
            )}
            {isTeacher && (
              <>
                <button
                  type="button"
                  onClick={() => onStartEditSection(section)}
                  className="rounded-full border border-[#d5cce9] bg-white px-4 py-2 text-xs font-semibold text-[#4a4263] transition hover:bg-[#f3effe]"
                >
                  Rename
                </button>
                <button
                  type="button"
                  onClick={() => onRequestDeleteSection(section)}
                  disabled={busyId === section._id}
                  className="rounded-full border border-[#f5c2c2] bg-white px-4 py-2 text-xs font-semibold text-[#b42318] transition hover:bg-[#fef2f2] disabled:opacity-70"
                >
                  Delete
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => onToggle(section._id)}
              className="rounded-full border border-[#d5cce9] bg-white px-4 py-2 text-xs font-semibold text-[#6d28d9] transition hover:bg-[#f3effe]"
            >
              {isOpen ? "Hide" : "Open"}
            </button>
          </div>
        </div>

        {editingSection && isTeacher && (
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              aria-label="Section title"
              value={editSectionTitle}
              onChange={(e) => onEditSectionTitleChange(e.target.value)}
              className="lmx-input flex-1"
            />
            <button
              type="button"
              onClick={() => onSaveSection(section._id)}
              className="lmx-btn-primary"
            >
              Save
            </button>
            <button
              type="button"
              onClick={onCancelEditSection}
              className="lmx-btn-secondary"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {isOpen && (
        <div className="space-y-5 p-5 sm:p-6">
          {section.lessons.map((lesson, lessonIndex) => (
            <LessonCard
              key={lesson._id}
              lesson={lesson}
              lessonIndex={lessonIndex}
              totalLessons={section.lessons.length}
              isStudent={isStudent}
              isTeacher={isTeacher}
              done={completedLessons.includes(lesson._id)}
              editing={editLessonId === lesson._id}
              editValue={editLesson}
              busyId={busyId}
              onStartEdit={onStartEditLesson}
              onEditChange={onEditLessonChange}
              onUploadEditFile={onUploadEditFile}
              onSaveEdit={onSaveLesson}
              onCancelEdit={onCancelEditLesson}
              onRequestDelete={onRequestDeleteLesson}
              onComplete={onCompleteLesson}
              onMoveLesson={
                isTeacher
                  ? (idx, dir) => onMoveLesson(section._id, idx, dir)
                  : null
              }
            />
          ))}

          {section.lessons.length === 0 && (
            <div className="rounded-2xl bg-[#faf8ff] px-5 py-8 text-center text-sm text-[#6e6785]">
              No lessons in this section yet.
            </div>
          )}

          {isTeacher && (
            <div className="rounded-[24px] border border-dashed border-[#d5cce9] bg-[#faf8ff] p-5 sm:p-6">
              <h3 className="text-base font-semibold text-[#1b1433]">
                Add Lesson
              </h3>
              <div className="mt-4">
                <LessonEditorForm
                  value={draftLesson}
                  onChange={(field, value) =>
                    onDraftChange(section._id, field, value)
                  }
                  onUploadFile={(field, file) =>
                    onUploadDraftFile(section._id, field, file)
                  }
                  onSubmit={() => onAddLesson(section._id)}
                  onSecondary={() => onClearDraft(section._id)}
                  submitLabel="Add Lesson"
                  secondaryLabel="Clear"
                  busy={busyId === section._id}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  );
};

export default SectionAccordion;
