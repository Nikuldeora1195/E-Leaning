import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { AuthContext } from "../../context/AuthContext";
import ConfirmModal from "../../components/ui/ConfirmModal";
import { EmptyState, LoadingSpinner } from "../../components/ui/StateBlocks";
import SectionAccordion from "../../components/course/SectionAccordion";
import usePageTitle from "../../utils/usePageTitle";
import { getErrorMessage } from "../../api/axiosInstance";
import {
  createLesson,
  createSection,
  deleteLesson,
  deleteSection,
  getCourseContent,
  updateLesson,
  updateSection,
  uploadMedia,
} from "../../api/contentApi";
import {
  completeLesson,
  getMyEnrollments,
  getQuizByCourse,
} from "../../api/courseApi";
import QuizSection from "../student/QuizSection";

const blankLesson = { title: "", content: "", imageUrl: "", videoUrl: "" };

const CourseContent = () => {
  usePageTitle("Course Content | LearnMax");
  const { courseId } = useParams();
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);
  const isTeacher = user?.role === "teacher";
  const isStudent = user?.role === "student";
  const isAdmin = user?.role === "admin";
  const requestSeqRef = useRef(0);

  const [sections, setSections] = useState([]);
  const [expanded, setExpanded] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState("");
  const [quiz, setQuiz] = useState(null);
  const [completedLessons, setCompletedLessons] = useState([]);
  const [progress, setProgress] = useState(0);
  const [newSectionTitle, setNewSectionTitle] = useState("");
  const [draftLessons, setDraftLessons] = useState({});
  const [editSectionId, setEditSectionId] = useState("");
  const [editSectionTitle, setEditSectionTitle] = useState("");
  const [editLessonId, setEditLessonId] = useState("");
  const [editLesson, setEditLesson] = useState(blankLesson);
  const [busyId, setBusyId] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(null);

  const totalLessons = sections.reduce(
    (sum, section) => sum + section.lessons.length,
    0
  );

  const syncDrafts = (contentSections) => {
    setDraftLessons((current) => {
      const next = {};
      contentSections.forEach((section) => {
        next[section._id] = current[section._id] || { ...blankLesson };
      });
      return next;
    });
  };

  const loadContent = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    try {
      setLoading(true);
      setAccessError("");
      const contentRes = await getCourseContent(courseId);
      const [quizRes, enrollRes] = await Promise.all([
        getQuizByCourse(courseId).catch(() => ({ data: null })),
        isStudent
          ? getMyEnrollments().catch(() => ({ data: [] }))
          : Promise.resolve({ data: [] }),
      ]);

      if (seq !== requestSeqRef.current) return;

      const courseSections = contentRes.data || [];
      setSections(courseSections);
      setExpanded(new Set(courseSections.map((section) => section._id)));
      syncDrafts(courseSections);
      setQuiz(quizRes.data || null);

      if (isStudent) {
        const currentEnrollment = (enrollRes.data || []).find(
          (item) => item.course?._id === courseId
        );
        setCompletedLessons(
          (currentEnrollment?.completedLessons || []).map((id) => id.toString())
        );
        setProgress(currentEnrollment?.progress || 0);
      }
    } catch (error) {
      if (seq !== requestSeqRef.current) return;
      const status = error.response?.status;
      if (status === 403 || status === 404) {
        setAccessError(
          getErrorMessage(
            error,
            "You do not have access to this course content."
          )
        );
        setSections([]);
        setQuiz(null);
      } else {
        toast.error(getErrorMessage(error, "Failed to load course content"));
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [courseId, isStudent]);

  useEffect(() => {
    loadContent();
  }, [loadContent]);

  const toggleSection = (id) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const setDraftField = (sectionId, field, value) => {
    setDraftLessons((prev) => ({
      ...prev,
      [sectionId]: { ...(prev[sectionId] || blankLesson), [field]: value },
    }));
  };

  const uploadFile = async (file, field, onSuccess) => {
    if (!file) return;
    const toastId = toast.loading(
      field === "imageUrl" ? "Uploading image..." : "Uploading video..."
    );
    try {
      const res = await uploadMedia(file);
      onSuccess(res.data.url);
      toast.success(
        field === "imageUrl" ? "Image uploaded" : "Video uploaded",
        { id: toastId }
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to upload file"), {
        id: toastId,
      });
    }
  };

  const handleAddSection = async () => {
    if (!newSectionTitle.trim()) return toast.error("Please enter a section title");
    const toastId = toast.loading("Adding section...");
    setBusyId("add-section");
    try {
      await createSection({ title: newSectionTitle.trim(), courseId });
      setNewSectionTitle("");
      toast.success("Section added", { id: toastId });
      await loadContent();
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to add section"), {
        id: toastId,
      });
    } finally {
      setBusyId("");
    }
  };

  const handleUpdateSection = async (sectionId) => {
    if (!editSectionTitle.trim()) return toast.error("Section title cannot be empty");
    const toastId = toast.loading("Saving section...");
    setBusyId(sectionId);
    try {
      await updateSection(sectionId, { title: editSectionTitle.trim() });
      setEditSectionId("");
      setEditSectionTitle("");
      toast.success("Section updated", { id: toastId });
      await loadContent();
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to update section"), {
        id: toastId,
      });
    } finally {
      setBusyId("");
    }
  };

  const handleDeleteSection = async (sectionId) => {
    const toastId = toast.loading("Deleting section...");
    setBusyId(sectionId);
    try {
      await deleteSection(sectionId);
      toast.success("Section deleted", { id: toastId });
      setConfirmDelete(null);
      await loadContent();
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to delete section"), {
        id: toastId,
      });
    } finally {
      setBusyId("");
    }
  };

  const handleAddLesson = async (sectionId) => {
    const lesson = draftLessons[sectionId] || blankLesson;
    if (!lesson.title.trim() || !lesson.content.trim()) {
      return toast.error("Please fill lesson title and content");
    }
    const toastId = toast.loading("Adding lesson...");
    setBusyId(sectionId);
    try {
      await createLesson({
        title: lesson.title.trim(),
        content: lesson.content.trim(),
        imageUrl: lesson.imageUrl,
        videoUrl: lesson.videoUrl,
        sectionId,
      });
      setDraftLessons((prev) => ({ ...prev, [sectionId]: { ...blankLesson } }));
      toast.success("Lesson added", { id: toastId });
      await loadContent();
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to add lesson"), {
        id: toastId,
      });
    } finally {
      setBusyId("");
    }
  };

  const startEditLesson = (lesson) => {
    setEditLessonId(lesson._id);
    setEditLesson({
      title: lesson.title || "",
      content: lesson.content || "",
      imageUrl: lesson.imageUrl || "",
      videoUrl: lesson.videoUrl || "",
    });
  };

  const handleUpdateLesson = async () => {
    if (!editLesson.title.trim() || !editLesson.content.trim()) {
      return toast.error("Lesson title and content are required");
    }
    const toastId = toast.loading("Saving lesson...");
    setBusyId(editLessonId);
    try {
      await updateLesson(editLessonId, {
        title: editLesson.title.trim(),
        content: editLesson.content.trim(),
        imageUrl: editLesson.imageUrl,
        videoUrl: editLesson.videoUrl,
      });
      setEditLessonId("");
      setEditLesson(blankLesson);
      toast.success("Lesson updated", { id: toastId });
      await loadContent();
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to update lesson"), {
        id: toastId,
      });
    } finally {
      setBusyId("");
    }
  };

  const handleDeleteLesson = async (lessonId) => {
    const toastId = toast.loading("Deleting lesson...");
    setBusyId(lessonId);
    try {
      await deleteLesson(lessonId);
      if (editLessonId === lessonId) {
        setEditLessonId("");
        setEditLesson(blankLesson);
      }
      toast.success("Lesson deleted", { id: toastId });
      setConfirmDelete(null);
      await loadContent();
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to delete lesson"), {
        id: toastId,
      });
    } finally {
      setBusyId("");
    }
  };

  const handleCompleteLesson = async (lessonId) => {
    const toastId = toast.loading("Marking lesson complete...");
    try {
      const res = await completeLesson(lessonId);
      setCompletedLessons(
        (res.data.completedLessons || []).map((item) => item.toString())
      );
      setProgress(res.data.progress || 0);
      toast.success("Lesson completed", { id: toastId });
    } catch (error) {
      toast.error(
        getErrorMessage(error, "Failed to mark lesson as complete"),
        { id: toastId }
      );
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f8f7fb]">
        <LoadingSpinner className="min-h-screen" />
      </div>
    );
  }

  if (accessError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8f7fb] px-4 py-10">
        <div className="w-full max-w-xl rounded-[32px] border border-[#f5d0d0] bg-white p-10 text-center shadow-sm">
          <span className="inline-flex rounded-full bg-[#fff1f1] px-4 py-1 text-sm font-medium text-[#b42318]">
            Access Denied
          </span>
          <h1 className="mt-6 text-3xl font-semibold text-[#1f1637]">
            Content Unavailable
          </h1>
          <p className="mt-3 text-sm leading-7 text-[#6b6680]">{accessError}</p>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="mt-8 rounded-full bg-[#6d28d9] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#5b21b6]"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f6f4fb] p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <section className="rounded-4xl border border-[#ece8f7] bg-[linear-gradient(135deg,#f7f3ff_0%,#ffffff_55%,#f4f0ff_100%)] p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-3">
              <span className="inline-flex rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-[#6d28d9]">
                {isAdmin
                  ? "Admin Read-Only Inspection"
                  : isTeacher
                  ? "Course Builder"
                  : "Learning Workspace"}
              </span>
              <h1 className="max-w-3xl text-3xl font-semibold tracking-tight text-[#1f1637] sm:text-4xl">
                {isAdmin
                  ? "Inspect course sections, lessons, and quiz"
                  : isTeacher
                  ? "Manage sections, lessons, and media in one place"
                  : "Learn with clean lesson notes, images, and video support"}
              </h1>
              <p className="max-w-2xl text-base leading-7 text-[#665f7b]">
                {isAdmin
                  ? "You are viewing this course in read-only moderation mode."
                  : isTeacher
                  ? "Edit, delete, and organize course content without leaving this page."
                  : "Move section by section, mark lessons complete, and come back anytime."}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                to={`/courses/${courseId}`}
                className="rounded-full border border-[#d9cff6] bg-white px-5 py-3 text-sm font-semibold text-[#6d28d9] transition hover:bg-[#f7f3ff]"
              >
                Course Details
              </Link>
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="rounded-full border border-[#d9cff6] bg-white px-5 py-3 text-sm font-semibold text-[#6d28d9] transition hover:bg-[#f7f3ff]"
              >
                Back
              </button>
              {quiz && isStudent && (
                <button
                  type="button"
                  onClick={() => navigate(`/courses/${courseId}/quiz`)}
                  className="rounded-full bg-[#6d28d9] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#5b21b6]"
                >
                  Take Quiz
                </button>
              )}
            </div>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <div className="rounded-3xl bg-white/90 p-5">
              <p className="text-sm text-[#7a7392]">Sections</p>
              <p className="mt-2 text-3xl font-semibold text-[#1f1637]">
                {sections.length}
              </p>
            </div>
            <div className="rounded-3xl bg-white/90 p-5">
              <p className="text-sm text-[#7a7392]">Lessons</p>
              <p className="mt-2 text-3xl font-semibold text-[#1f1637]">
                {totalLessons}
              </p>
            </div>
            <div className="rounded-3xl bg-white/90 p-5">
              <p className="text-sm text-[#7a7392]">
                {isStudent ? "Progress" : "Mode"}
              </p>
              <p className="mt-2 text-3xl font-semibold text-[#1f1637]">
                {isStudent ? `${progress}%` : isAdmin ? "Read-Only" : "Edit"}
              </p>
            </div>
          </div>
        </section>

        {isStudent && totalLessons > 0 && (
          <section className="rounded-[28px] border border-[#ece8f7] bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-4 text-sm">
              <span className="text-[#6b6680]">
                {completedLessons.length} of {totalLessons} lessons completed
              </span>
              <span className="font-semibold text-[#1f1637]">
                {progress}% complete
              </span>
            </div>
            <div className="mt-4 h-3 rounded-full bg-[#ece8f7]">
              <div
                className="h-3 rounded-full bg-[#6d28d9]"
                style={{ width: `${progress}%` }}
              ></div>
            </div>
          </section>
        )}

        {isTeacher && (
          <section className="grid gap-6 xl:grid-cols-[0.9fr_1.4fr]">
            <div className="rounded-[28px] border border-[#ece8f7] bg-white p-6 shadow-sm">
              <h2 className="text-2xl font-semibold text-[#1f1637]">
                Add Section
              </h2>
              <p className="mt-2 text-sm leading-6 text-[#6b6680]">
                Create clear sections before adding detailed lessons.
              </p>
              <div className="mt-5 space-y-4">
                <input
                  type="text"
                  value={newSectionTitle}
                  onChange={(e) => setNewSectionTitle(e.target.value)}
                  placeholder="Example: Introduction"
                  className="w-full rounded-2xl border border-[#ddd6f3] px-4 py-3 text-sm text-[#1f1637] outline-none transition focus:border-[#6d28d9]"
                />
                <button
                  type="button"
                  onClick={handleAddSection}
                  disabled={busyId === "add-section"}
                  className="w-full rounded-full bg-[#6d28d9] py-3 text-sm font-semibold text-white transition hover:bg-[#5b21b6] disabled:opacity-70"
                >
                  {busyId === "add-section" ? "Adding..." : "Add Section"}
                </button>
              </div>
            </div>
            <div className="rounded-[28px] border border-[#ece8f7] bg-white p-6 shadow-sm">
              <h2 className="text-2xl font-semibold text-[#1f1637]">
                Content Style
              </h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-3">
                <div className="rounded-[22px] bg-[#faf8ff] p-4 text-sm leading-6 text-[#6b6680]">
                  <p className="font-semibold text-[#1f1637]">Readable notes</p>
                  Keep lessons short and natural.
                </div>
                <div className="rounded-[22px] bg-[#faf8ff] p-4 text-sm leading-6 text-[#6b6680]">
                  <p className="font-semibold text-[#1f1637]">Useful visuals</p>
                  Add images or videos when they help learning.
                </div>
                <div className="rounded-[22px] bg-[#faf8ff] p-4 text-sm leading-6 text-[#6b6680]">
                  <p className="font-semibold text-[#1f1637]">Quick edits</p>
                  Manage everything from this page.
                </div>
              </div>
            </div>
          </section>
        )}

        {sections.length === 0 ? (
          <EmptyState
            title="No content yet"
            description={
              isTeacher
                ? "Add a section and start building lessons."
                : "This course has no content yet."
            }
          />
        ) : (
          <section className="space-y-6">
            {sections.map((section, sectionIndex) => (
              <SectionAccordion
                key={section._id}
                section={section}
                sectionIndex={sectionIndex}
                isOpen={expanded.has(section._id)}
                isStudent={isStudent}
                isTeacher={isTeacher}
                completedLessons={completedLessons}
                busyId={busyId}
                editingSection={editSectionId === section._id}
                editSectionTitle={editSectionTitle}
                editLessonId={editLessonId}
                editLesson={editLesson}
                draftLesson={draftLessons[section._id] || blankLesson}
                onToggle={toggleSection}
                onStartEditSection={(sec) => {
                  setEditSectionId(sec._id);
                  setEditSectionTitle(sec.title);
                }}
                onEditSectionTitleChange={setEditSectionTitle}
                onSaveSection={handleUpdateSection}
                onCancelEditSection={() => {
                  setEditSectionId("");
                  setEditSectionTitle("");
                }}
                onRequestDeleteSection={(sec) =>
                  setConfirmDelete({
                    type: "section",
                    id: sec._id,
                    title: sec.title,
                  })
                }
                onStartEditLesson={startEditLesson}
                onEditLessonChange={(field, value) =>
                  setEditLesson((prev) => ({ ...prev, [field]: value }))
                }
                onUploadEditFile={(field, file) =>
                  uploadFile(file, field, (url) =>
                    setEditLesson((prev) => ({ ...prev, [field]: url }))
                  )
                }
                onSaveLesson={handleUpdateLesson}
                onCancelEditLesson={() => {
                  setEditLessonId("");
                  setEditLesson(blankLesson);
                }}
                onRequestDeleteLesson={(lesson) =>
                  setConfirmDelete({
                    type: "lesson",
                    id: lesson._id,
                    title: lesson.title,
                  })
                }
                onCompleteLesson={handleCompleteLesson}
                onDraftChange={setDraftField}
                onUploadDraftFile={(secId, field, file) =>
                  uploadFile(file, field, (url) =>
                    setDraftField(secId, field, url)
                  )
                }
                onAddLesson={handleAddLesson}
                onClearDraft={(secId) =>
                  setDraftLessons((prev) => ({
                    ...prev,
                    [secId]: { ...blankLesson },
                  }))
                }
              />
            ))}
          </section>
        )}

        {quiz && (isTeacher || isAdmin) && (
          <section className="rounded-[28px] border border-[#ece8f7] bg-white p-6 shadow-sm">
            <h2 className="text-2xl font-semibold text-[#1f1637]">
              Quiz Preview
            </h2>
            <div className="mt-6">
              <QuizSection quiz={quiz} />
            </div>
          </section>
        )}
      </div>

      <ConfirmModal
        open={Boolean(confirmDelete)}
        title={
          confirmDelete?.type === "section"
            ? "Delete this section?"
            : "Delete this lesson?"
        }
        message={
          confirmDelete?.type === "section"
            ? `Delete "${confirmDelete.title}" and all lessons inside it? Student progress will be recalculated automatically.`
            : `Delete "${confirmDelete?.title}"? Student progress will be recalculated automatically.`
        }
        confirmLabel={
          confirmDelete?.type === "section" ? "Delete Section" : "Delete Lesson"
        }
        variant="danger"
        busy={Boolean(confirmDelete && busyId === confirmDelete.id)}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (!confirmDelete) return;
          if (confirmDelete.type === "section") {
            handleDeleteSection(confirmDelete.id);
          } else {
            handleDeleteLesson(confirmDelete.id);
          }
        }}
      />
    </div>
  );
};

export default CourseContent;
