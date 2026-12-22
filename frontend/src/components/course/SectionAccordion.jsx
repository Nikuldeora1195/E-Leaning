import LessonCard from "./LessonCard";
import LessonEditorForm from "./LessonEditorForm";

const SectionAccordion = ({
  section,
  sectionIndex,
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
    <article className="overflow-hidden rounded-[30px] border border-[#ece8f7] bg-white shadow-sm">
      <div className="border-b border-[#f1edfb] bg-[#fcfbff] px-6 py-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <button
            type="button"
            onClick={() => onToggle(section._id)}
            className="flex min-w-0 flex-1 items-center gap-4 text-left"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#6d28d9] text-white">
              {sectionIndex + 1}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-xl font-semibold text-[#1f1637]">
                {section.title}
              </h2>
              <p className="mt-1 text-sm text-[#6b6680]">
                {section.lessons.length} lessons
                {isStudent && section.lessons.length > 0 && (
                  <> • {sectionProgress}% done</>
                )}
              </p>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-3">
            {isTeacher && (
              <>
                <button
                  type="button"
                  onClick={() => onStartEditSection(section)}
                  className="rounded-full border border-[#ddd6f3] px-4 py-2 text-sm font-semibold text-[#4f4864] transition hover:bg-white"
                >
                  Edit Section
                </button>
                <button
                  type="button"
                  onClick={() => onRequestDeleteSection(section)}
                  disabled={busyId === section._id}
                  className="rounded-full border border-[#f2c5c5] px-4 py-2 text-sm font-semibold text-[#b42318] transition hover:bg-[#fff5f5] disabled:opacity-70"
                >
                  Delete Section
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => onToggle(section._id)}
              className="rounded-full border border-[#ddd6f3] px-4 py-2 text-sm font-semibold text-[#6d28d9] transition hover:bg-white"
            >
              {isOpen ? "Hide" : "Open"}
            </button>
          </div>
        </div>

        {editingSection && isTeacher && (
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={editSectionTitle}
              onChange={(e) => onEditSectionTitleChange(e.target.value)}
              className="flex-1 rounded-2xl border border-[#ddd6f3] px-4 py-3 text-sm text-[#1f1637] outline-none transition focus:border-[#6d28d9]"
            />
            <button
              type="button"
              onClick={() => onSaveSection(section._id)}
              className="rounded-full bg-[#6d28d9] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#5b21b6]"
            >
              Save
            </button>
            <button
              type="button"
              onClick={onCancelEditSection}
              className="rounded-full border border-[#ddd6f3] px-5 py-3 text-sm font-semibold text-[#4f4864] transition hover:bg-white"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {isOpen && (
        <div className="space-y-6 p-6">
          {section.lessons.map((lesson) => (
            <LessonCard
              key={lesson._id}
              lesson={lesson}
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
            />
          ))}

          {section.lessons.length === 0 && (
            <div className="rounded-3xl bg-[#fcfbff] px-5 py-8 text-center text-sm text-[#6b6680]">
              No lessons in this section yet.
            </div>
          )}

          {isTeacher && (
            <div className="rounded-[28px] border border-dashed border-[#d7caf8] bg-[#faf8ff] p-6">
              <h3 className="text-xl font-semibold text-[#1f1637]">
                Add Lesson
              </h3>
              <div className="mt-5">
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
