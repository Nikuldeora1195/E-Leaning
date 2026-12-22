import {
  CheckCircleIcon,
  CircleIcon,
  ClipboardCheckIcon,
  AwardIcon,
} from "../ui/Icons";

const CurriculumSidebar = ({
  sections,
  activeLessonId,
  completedLessons,
  progress,
  isStudent,
  hasQuiz,
  enrollmentId,
  isCompleted,
  onSelectLesson,
  onOpenQuiz,
  onOpenCertificate,
}) => {
  const totalLessons = sections.reduce((sum, s) => sum + s.lessons.length, 0);

  return (
    <div className="flex h-full flex-col">
      {isStudent && (
        <div className="mb-5 rounded-2xl border border-[#e9e4f5] bg-[#faf8ff] p-4">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="text-[#6e6785]">Course Progress</span>
            <span className="font-semibold text-[#1b1433]">{progress}%</span>
          </div>
          <div className="mt-2 h-2 rounded-full bg-[#e9e4f5]">
            <div
              className="h-2 rounded-full bg-[#6d28d9] transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-[#6e6785]">
            {completedLessons.length} of {totalLessons} lessons completed
          </p>
        </div>
      )}

      <nav
        aria-label="Course curriculum"
        className="flex-1 space-y-4 overflow-y-auto pr-1"
      >
        {sections.map((section, sectionIndex) => (
          <div key={section._id} className="space-y-1.5">
            <p className="px-2 text-xs font-semibold uppercase tracking-wide text-[#6e6785]">
              {sectionIndex + 1}. {section.title}
            </p>
            {section.lessons.length === 0 ? (
              <p className="px-2 text-xs text-[#9c94b4]">No lessons yet</p>
            ) : (
              <ul className="space-y-1">
                {section.lessons.map((lesson) => {
                  const isActive = lesson._id === activeLessonId;
                  const done = completedLessons.includes(lesson._id);

                  return (
                    <li key={lesson._id}>
                      <button
                        type="button"
                        onClick={() => onSelectLesson(lesson._id)}
                        aria-current={isActive ? "step" : undefined}
                        className={`flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm transition ${
                          isActive
                            ? "bg-[#f3effe] font-semibold text-[#5b21b6]"
                            : "text-[#4a4263] hover:bg-[#faf8ff]"
                        }`}
                      >
                        <span className="mt-0.5 shrink-0">
                          {isStudent && done ? (
                            <CheckCircleIcon className="h-4 w-4 text-[#157a49]" />
                          ) : (
                            <CircleIcon
                              className={`h-4 w-4 ${
                                isActive ? "text-[#6d28d9]" : "text-[#c5bdd9]"
                              }`}
                            />
                          )}
                        </span>
                        <span className="min-w-0 break-words leading-5">
                          {lesson.title}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ))}
      </nav>

      {isStudent && (hasQuiz || (isCompleted && enrollmentId)) && (
        <div className="mt-5 space-y-2 border-t border-[#e9e4f5] pt-4">
          {hasQuiz && (
            <button
              type="button"
              onClick={onOpenQuiz}
              className="lmx-btn-primary w-full py-2.5 text-xs"
            >
              <ClipboardCheckIcon className="h-4 w-4" />
              Take Course Quiz
            </button>
          )}
          {isCompleted && enrollmentId && (
            <button
              type="button"
              onClick={onOpenCertificate}
              className="lmx-btn-secondary w-full py-2.5 text-xs text-[#157a49]"
            >
              <AwardIcon className="h-4 w-4" />
              View Certificate
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default CurriculumSidebar;
