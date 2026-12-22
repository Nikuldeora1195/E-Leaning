import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { AuthContext } from "../../context/AuthContext";
import ConfirmModal from "../../components/ui/ConfirmModal";
import Badge from "../../components/ui/Badge";
import { EmptyState, LoadingSpinner } from "../../components/ui/StateBlocks";
import CurriculumSidebar from "../../components/course/CurriculumSidebar";
import MediaPreview from "../../components/course/MediaPreview";
import SectionAccordion from "../../components/course/SectionAccordion";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  AwardIcon,
  CheckCircleIcon,
  ClipboardCheckIcon,
  CloseIcon,
  MenuIcon,
} from "../../components/ui/Icons";
import usePageTitle from "../../utils/usePageTitle";
import { APP_CONFIG } from "../../config/brand";
import { getErrorMessage } from "../../api/axiosInstance";
import {
  createLesson,
  createSection,
  deleteLesson,
  deleteSection,
  getCourseContent,
  reorderLessons,
  reorderSections,
  updateLesson,
  updateSection,
  uploadMedia,
} from "../../api/contentApi";
import {
  completeLesson,
  getCourseById,
  getMyEnrollments,
  getQuizByCourse,
} from "../../api/courseApi";
import QuizSection from "../student/QuizSection";

const blankLesson = {
  title: "",
  content: "",
  imageUrl: "",
  videoUrl: "",
  imageAsset: null,
  videoAsset: null,
};

const CourseContent = () => {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);
  const isTeacher = user?.role === "teacher";
  const isStudent = user?.role === "student";
  const isAdmin = user?.role === "admin";
  const requestSeqRef = useRef(0);

  const [courseTitle, setCourseTitle] = useState("Course Content");
  const [sections, setSections] = useState([]);
  const [expanded, setExpanded] = useState(new Set());
  const [activeLessonId, setActiveLessonId] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState("");
  const [quiz, setQuiz] = useState(null);
  const [enrollmentId, setEnrollmentId] = useState("");
  const [completedLessons, setCompletedLessons] = useState([]);
  const [progress, setProgress] = useState(0);
  const [isCompleted, setIsCompleted] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState("");
  const [draftLessons, setDraftLessons] = useState({});
  const [editSectionId, setEditSectionId] = useState("");
  const [editSectionTitle, setEditSectionTitle] = useState("");
  const [editLessonId, setEditLessonId] = useState("");
  const [editLesson, setEditLesson] = useState(blankLesson);
  const [busyId, setBusyId] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(null);

  usePageTitle(`${courseTitle} | ${APP_CONFIG.name}`);

  const flatLessons = useMemo(() => {
    const items = [];
    sections.forEach((section, sIdx) => {
      section.lessons.forEach((lesson) => {
        items.push({ ...lesson, sectionTitle: section.title, sectionIndex: sIdx + 1 });
      });
    });
    return items;
  }, [sections]);

  const activeLessonIndex = useMemo(
    () => flatLessons.findIndex((item) => item._id === activeLessonId),
    [flatLessons, activeLessonId]
  );
  const activeLesson =
    activeLessonIndex >= 0 ? flatLessons[activeLessonIndex] : null;
  const prevLesson = activeLessonIndex > 0 ? flatLessons[activeLessonIndex - 1] : null;
  const nextLesson =
    activeLessonIndex >= 0 && activeLessonIndex < flatLessons.length - 1
      ? flatLessons[activeLessonIndex + 1]
      : null;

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
      const [courseRes, quizRes, enrollRes] = await Promise.all([
        getCourseById(courseId).catch(() => null),
        getQuizByCourse(courseId).catch(() => ({ data: null })),
        isStudent
          ? getMyEnrollments().catch(() => ({ data: [] }))
          : Promise.resolve({ data: [] }),
      ]);

      if (seq !== requestSeqRef.current) return;

      if (courseRes?.data?.title) {
        setCourseTitle(courseRes.data.title);
      }

      const courseSections = contentRes.data || [];
      setSections(courseSections);
      setExpanded(new Set(courseSections.map((section) => section._id)));
      syncDrafts(courseSections);
      setQuiz(quizRes.data || null);

      const allLessons = courseSections.flatMap((s) => s.lessons);
      setActiveLessonId((prev) =>
        prev && allLessons.some((l) => l._id === prev)
          ? prev
          : allLessons[0]?._id || ""
      );

      if (isStudent) {
        const currentEnrollment = (enrollRes.data || []).find(
          (item) => item.course?._id === courseId
        );
        setEnrollmentId(currentEnrollment?._id || "");
        setCompletedLessons(
          (currentEnrollment?.completedLessons || []).map((id) => id.toString())
        );
        setProgress(currentEnrollment?.progress || 0);
        setIsCompleted(Boolean(currentEnrollment?.isCompleted));
      }
    } catch (error) {
      if (seq !== requestSeqRef.current) return;
      const status = error.response?.status;
      if (status === 403 || status === 404) {
        setAccessError(
          getErrorMessage(error, "You do not have access to this course content.")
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
    window.scrollTo(0, 0);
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
      onSuccess(res.data.url, res.data.asset || null);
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

  const handleMoveSection = async (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= sections.length) return;

    const reordered = [...sections];
    [reordered[index], reordered[targetIndex]] = [
      reordered[targetIndex],
      reordered[index],
    ];
    setSections(reordered);
    setBusyId("reorder-sections");

    try {
      await reorderSections(
        courseId,
        reordered.map((s) => s._id)
      );
      toast.success("Section order updated");
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to reorder sections"));
      await loadContent();
    } finally {
      setBusyId("");
    }
  };

  const handleMoveLesson = async (sectionId, index, direction) => {
    const section = sections.find((s) => s._id === sectionId);
    if (!section) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= section.lessons.length) return;

    const nextLessons = [...section.lessons];
    [nextLessons[index], nextLessons[targetIndex]] = [
      nextLessons[targetIndex],
      nextLessons[index],
    ];

    setSections((prev) =>
      prev.map((s) => (s._id === sectionId ? { ...s, lessons: nextLessons } : s))
    );
    setBusyId("reorder-lessons");

    try {
      await reorderLessons(
        sectionId,
        nextLessons.map((l) => l._id)
      );
      toast.success("Lesson order updated");
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to reorder lessons"));
      await loadContent();
    } finally {
      setBusyId("");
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
        imageAsset: lesson.imageAsset || undefined,
        videoAsset: lesson.videoAsset || undefined,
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
      imageAsset: lesson.imageAsset || null,
      videoAsset: lesson.videoAsset || null,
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
        ...(editLesson.imageAsset !== undefined
          ? { imageAsset: editLesson.imageAsset }
          : {}),
        ...(editLesson.videoAsset !== undefined
          ? { videoAsset: editLesson.videoAsset }
          : {}),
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
      setIsCompleted(Boolean(res.data.isCompleted));
      toast.success(
        res.data.isCompleted
          ? "Course completed! Certificate unlocked."
          : "Lesson completed",
        { id: toastId }
      );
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
        <div className="lmx-card w-full max-w-xl border-[#f5c2c2] p-10 text-center">
          <Badge tone="danger">Access Denied</Badge>
          <h1 className="mt-5 text-3xl font-semibold text-[#1b1433]">
            Content Unavailable
          </h1>
          <p className="mt-3 text-sm leading-7 text-[#6e6785]">{accessError}</p>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="lmx-btn-primary mt-8"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  // Focused two-column learning/inspection workspace for Students & Admins
  if (!isTeacher) {
    const activeDone = activeLesson
      ? completedLessons.includes(activeLesson._id)
      : false;

    const sidebarProps = {
      sections,
      activeLessonId,
      completedLessons,
      progress,
      isStudent,
      hasQuiz: Boolean(quiz),
      enrollmentId,
      isCompleted,
      onSelectLesson: (id) => {
        setActiveLessonId(id);
        setSidebarOpen(false);
      },
      onOpenQuiz: () => navigate(`/courses/${courseId}/quiz`),
      onOpenCertificate: () =>
        navigate(`/certificate/enrollment/${enrollmentId}`),
    };

    return (
      <div className="min-h-screen bg-[#f8f7fb]">
        {/* Top workspace bar */}
        <header className="sticky top-0 z-30 border-b border-[#e9e4f5] bg-white/95 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open curriculum menu"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#e9e4f5] text-[#1b1433] lg:hidden"
              >
                <MenuIcon className="h-5 w-5" />
              </button>
              <Link
                to={`/courses/${courseId}`}
                className="hidden items-center gap-1.5 text-sm font-medium text-[#6e6785] hover:text-[#6d28d9] sm:inline-flex"
              >
                <ArrowLeftIcon className="h-4 w-4" />
                Course
              </Link>
              <h1 className="truncate text-sm font-semibold text-[#1b1433] sm:text-base">
                {courseTitle}
              </h1>
              {isAdmin && (
                <Badge tone="warning" className="hidden shrink-0 sm:inline-flex">
                  Admin Read-Only
                </Badge>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Link
                to={
                  isAdmin
                    ? `/admin/course/${courseId}/assignments`
                    : `/courses/${courseId}/assignments`
                }
                className="lmx-btn-secondary hidden px-4 py-2 text-xs sm:inline-flex"
              >
                Assignments
              </Link>
              {isStudent && quiz && (
                <Link
                  to={`/courses/${courseId}/quiz`}
                  className="lmx-btn-secondary hidden px-4 py-2 text-xs sm:inline-flex"
                >
                  <ClipboardCheckIcon className="h-3.5 w-3.5" />
                  Quiz
                </Link>
              )}
              {isStudent && isCompleted && enrollmentId && (
                <Link
                  to={`/certificate/enrollment/${enrollmentId}`}
                  className="lmx-btn-primary px-4 py-2 text-xs"
                >
                  <AwardIcon className="h-3.5 w-3.5" />
                  Certificate
                </Link>
              )}
              <button
                type="button"
                onClick={() =>
                  navigate(isAdmin ? "/admin/courses" : "/my-courses")
                }
                className="rounded-full border border-[#e9e4f5] px-3.5 py-2 text-xs font-semibold text-[#4a4263] hover:bg-[#faf8ff]"
              >
                Exit
              </button>
            </div>
          </div>
        </header>

        <div className="mx-auto flex max-w-[1440px]">
          {/* Desktop curriculum sidebar */}
          <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-80 shrink-0 border-r border-[#e9e4f5] bg-white p-5 lg:block">
            <CurriculumSidebar {...sidebarProps} />
          </aside>

          {/* Mobile curriculum drawer */}
          <div
            className={`fixed inset-0 z-50 lg:hidden ${
              sidebarOpen ? "pointer-events-auto" : "pointer-events-none"
            }`}
          >
            <button
              type="button"
              aria-label="Close curriculum menu"
              onClick={() => setSidebarOpen(false)}
              className={`absolute inset-0 bg-[#1b1433]/35 transition-opacity ${
                sidebarOpen ? "opacity-100" : "opacity-0"
              }`}
            />
            <aside
              className={`relative z-10 flex h-full w-80 max-w-[85vw] flex-col bg-white p-5 shadow-xl transition-transform ${
                sidebarOpen ? "translate-x-0" : "-translate-x-full"
              }`}
            >
              <div className="mb-4 flex items-center justify-between">
                <p className="text-sm font-semibold text-[#1b1433]">
                  Curriculum
                </p>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  aria-label="Close drawer"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#e9e4f5]"
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              </div>
              <div className="min-h-0 flex-1">
                <CurriculumSidebar {...sidebarProps} />
              </div>
            </aside>
          </div>

          {/* Active lesson reader */}
          <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-10">
            {isAdmin && (
              <div className="mb-6 rounded-2xl border border-[#f3d19e] bg-[#fff5e8] px-4 py-3 text-sm text-[#a14b07]">
                You are inspecting this course in read-only admin moderation
                mode. Editing controls are restricted to the course owner.
              </div>
            )}

            {flatLessons.length === 0 ? (
              <EmptyState
                title="No lessons available yet"
                description="The instructor has not added lessons to this course yet."
              />
            ) : activeLesson ? (
              <div className="mx-auto max-w-4xl space-y-6">
                <article className="lmx-card p-6 sm:p-8">
                  <div className="flex flex-col gap-4 border-b border-[#f0ecf8] pb-5 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <p className="text-xs font-semibold uppercase tracking-wide text-[#6d28d9]">
                        Section {activeLesson.sectionIndex}:{" "}
                        {activeLesson.sectionTitle}
                      </p>
                      <h2 className="break-words text-2xl font-semibold text-[#1b1433] sm:text-3xl">
                        {activeLesson.title}
                      </h2>
                    </div>

                    {isStudent && (
                      <button
                        type="button"
                        onClick={() => handleCompleteLesson(activeLesson._id)}
                        disabled={activeDone}
                        className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition ${
                          activeDone
                            ? "cursor-default bg-[#eaf9f0] text-[#157a49]"
                            : "bg-[#6d28d9] text-white hover:bg-[#5b21b6]"
                        }`}
                      >
                        <CheckCircleIcon className="h-4 w-4" />
                        {activeDone ? "Completed" : "Mark Complete"}
                      </button>
                    )}
                  </div>

                  <div className="mt-6 space-y-6">
                    <MediaPreview item={activeLesson} />
                    <div className="whitespace-pre-line font-serif text-[17px] leading-8 text-[#3f3757]">
                      {activeLesson.content}
                    </div>
                  </div>
                </article>

                {/* Prev / Next lesson bar */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  {prevLesson ? (
                    <button
                      type="button"
                      onClick={() => setActiveLessonId(prevLesson._id)}
                      className="lmx-btn-secondary justify-start"
                    >
                      <ArrowLeftIcon className="h-4 w-4 shrink-0" />
                      <span className="max-w-[200px] truncate">
                        {prevLesson.title}
                      </span>
                    </button>
                  ) : (
                    <span />
                  )}

                  {nextLesson ? (
                    <button
                      type="button"
                      onClick={() => setActiveLessonId(nextLesson._id)}
                      className="lmx-btn-primary justify-end"
                    >
                      <span className="max-w-[200px] truncate">
                        {nextLesson.title}
                      </span>
                      <ArrowRightIcon className="h-4 w-4 shrink-0" />
                    </button>
                  ) : isStudent && quiz ? (
                    <Link
                      to={`/courses/${courseId}/quiz`}
                      className="lmx-btn-primary"
                    >
                      <ClipboardCheckIcon className="h-4 w-4" />
                      Continue to Quiz
                    </Link>
                  ) : null}
                </div>

                {quiz && isAdmin && (
                  <section className="lmx-card p-6">
                    <h3 className="text-xl font-semibold text-[#1b1433]">
                      Quiz Answer Key (Admin Read-Only)
                    </h3>
                    <div className="mt-4">
                      <QuizSection quiz={quiz} />
                    </div>
                  </section>
                )}
              </div>
            ) : null}
          </main>
        </div>
      </div>
    );
  }

  // Teacher Course Builder Mode with Section & Lesson Ordering
  return (
    <div className="min-h-screen bg-[#f8f7fb] p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <section className="lmx-card p-6 sm:p-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0 space-y-2">
              <Badge>Course Builder</Badge>
              <h1 className="break-words text-2xl font-semibold text-[#1b1433] sm:text-3xl">
                {courseTitle}
              </h1>
              <p className="text-sm text-[#6e6785]">
                Add, edit, reorder, and delete sections and lessons. Student
                progress recalculates automatically.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2.5">
              <Link
                to={`/courses/${courseId}`}
                className="lmx-btn-secondary py-2.5 text-xs"
              >
                Preview
              </Link>
              <Link
                to={`/teacher/course/${courseId}/quiz/create`}
                className="lmx-btn-secondary py-2.5 text-xs"
              >
                Manage Quiz
              </Link>
              <Link
                to={`/teacher/course/${courseId}/assignments`}
                className="lmx-btn-secondary py-2.5 text-xs"
              >
                Assignments
              </Link>
              <Link
                to="/teacher/courses"
                className="lmx-btn-primary py-2.5 text-xs"
              >
                Back to Courses
              </Link>
            </div>
          </div>
        </section>

        <section className="lmx-card p-6">
          <h2 className="text-lg font-semibold text-[#1b1433]">Add Section</h2>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              aria-label="New section title"
              value={newSectionTitle}
              onChange={(e) => setNewSectionTitle(e.target.value)}
              placeholder="Example: Getting Started"
              className="lmx-input flex-1"
            />
            <button
              type="button"
              onClick={handleAddSection}
              disabled={busyId === "add-section"}
              className="lmx-btn-primary shrink-0"
            >
              {busyId === "add-section" ? "Adding..." : "Add Section"}
            </button>
          </div>
        </section>

        {sections.length === 0 ? (
          <EmptyState
            title="No sections yet"
            description="Create your first section above to begin adding lessons."
          />
        ) : (
          <section className="space-y-5">
            {sections.map((section, sectionIndex) => (
              <SectionAccordion
                key={section._id}
                section={section}
                sectionIndex={sectionIndex}
                totalSections={sections.length}
                isOpen={expanded.has(section._id)}
                isStudent={false}
                isTeacher={true}
                completedLessons={completedLessons}
                busyId={busyId}
                editingSection={editSectionId === section._id}
                editSectionTitle={editSectionTitle}
                editLessonId={editLessonId}
                editLesson={editLesson}
                draftLesson={draftLessons[section._id] || blankLesson}
                onToggle={toggleSection}
                onMoveSection={handleMoveSection}
                onMoveLesson={handleMoveLesson}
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
                  setEditLesson((prev) => ({
                    ...prev,
                    [field]: value,
                    ...(field === "imageUrl" ? { imageAsset: null } : {}),
                    ...(field === "videoUrl" ? { videoAsset: null } : {}),
                  }))
                }
                onUploadEditFile={(field, file) =>
                  uploadFile(file, field, (url, asset) =>
                    setEditLesson((prev) => ({
                      ...prev,
                      [field]: url,
                      ...(field === "imageUrl" ? { imageAsset: asset } : {}),
                      ...(field === "videoUrl" ? { videoAsset: asset } : {}),
                    }))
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
                onDraftChange={(secId, field, value) => {
                  setDraftField(secId, field, value);
                  if (field === "imageUrl") setDraftField(secId, "imageAsset", null);
                  if (field === "videoUrl") setDraftField(secId, "videoAsset", null);
                }}
                onUploadDraftFile={(secId, field, file) =>
                  uploadFile(file, field, (url, asset) => {
                    setDraftField(secId, field, url);
                    if (field === "imageUrl") setDraftField(secId, "imageAsset", asset);
                    if (field === "videoUrl") setDraftField(secId, "videoAsset", asset);
                  })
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

        {quiz && (
          <section className="lmx-card p-6">
            <h2 className="text-xl font-semibold text-[#1b1433]">
              Quiz Preview
            </h2>
            <div className="mt-5">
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
