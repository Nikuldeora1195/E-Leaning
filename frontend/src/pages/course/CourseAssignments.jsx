import { useCallback, useContext, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { AuthContext } from "../../context/AuthContext";
import StudentLayout from "../../components/app/StudentLayout";
import TeacherLayout from "../../components/app/TeacherLayout";
import AdminLayout from "../../components/app/AdminLayout";
import PageHeader from "../../components/ui/PageHeader";
import Badge from "../../components/ui/Badge";
import ConfirmModal from "../../components/ui/ConfirmModal";
import {
  EmptyState,
  ErrorBanner,
  LoadingSpinner,
} from "../../components/ui/StateBlocks";
import { ArrowLeftIcon } from "../../components/ui/Icons";
import {
  archiveAssignment,
  createAssignment,
  downloadAssignmentAttachment,
  downloadSubmissionAttachment,
  getAssignmentSubmissions,
  getCourseAssignments,
  gradeSubmission,
  submitAssignment,
  togglePublishAssignment,
  updateAssignment,
} from "../../api/assignmentApi";
import { getErrorMessage } from "../../api/axiosInstance";
import { APP_CONFIG } from "../../config/brand";
import usePageTitle from "../../utils/usePageTitle";

const formatLocalDatetimeInput = (value) => {
  if (!value) {
    const fallback = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    return fallback.toISOString().slice(0, 16);
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
};

const formatFileSize = (bytes = 0) => {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const emptyForm = {
  title: "",
  instructions: "",
  dueDate: formatLocalDatetimeInput(),
  maxMarks: 100,
  allowResubmission: true,
  isPublished: true,
};

const CourseAssignments = () => {
  const { courseId } = useParams();
  const { user } = useContext(AuthContext);
  const isTeacher = user?.role === "teacher";
  const isStudent = user?.role === "student";
  const isAdmin = user?.role === "admin";

  const [courseMeta, setCourseMeta] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Teacher editor state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [formFile, setFormFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [busyId, setBusyId] = useState("");
  const [pendingArchive, setPendingArchive] = useState(null);

  // Teacher / Admin submission panel state
  const [activeSubmissions, setActiveSubmissions] = useState(null);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [gradeDrafts, setGradeDrafts] = useState({});
  const [gradingId, setGradingId] = useState("");

  // Student submission state
  const [studentDrafts, setStudentDrafts] = useState({});
  const [studentFiles, setStudentFiles] = useState({});
  const [submittingId, setSubmittingId] = useState("");
  const [studentUploadProgress, setStudentUploadProgress] = useState({});

  usePageTitle(
    courseMeta?.title
      ? `Assignments — ${courseMeta.title} | ${APP_CONFIG.name}`
      : `Assignments | ${APP_CONFIG.name}`
  );

  const loadAssignments = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await getCourseAssignments(courseId);
      setCourseMeta(res.data?.course || null);
      const list = res.data?.assignments || [];
      setAssignments(list);

      if (isStudent) {
        const nextDrafts = {};
        for (const item of list) {
          nextDrafts[item._id] = item.mySubmission?.textResponse || "";
        }
        setStudentDrafts((prev) => ({ ...nextDrafts, ...prev }));
      }
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load assignments."));
    } finally {
      setLoading(false);
    }
  }, [courseId, isStudent]);

  useEffect(() => {
    loadAssignments();
  }, [loadAssignments]);

  const openCreateForm = () => {
    setEditingId("");
    setForm({ ...emptyForm, dueDate: formatLocalDatetimeInput() });
    setFormFile(null);
    setUploadProgress(0);
    setShowForm(true);
  };

  const openEditForm = (assignment) => {
    setEditingId(assignment._id);
    setForm({
      title: assignment.title || "",
      instructions: assignment.instructions || "",
      dueDate: formatLocalDatetimeInput(assignment.dueDate),
      maxMarks: assignment.maxMarks ?? 100,
      allowResubmission: assignment.allowResubmission !== false,
      isPublished: Boolean(assignment.isPublished),
    });
    setFormFile(null);
    setUploadProgress(0);
    setShowForm(true);
  };

  const handleSaveAssignment = async (e) => {
    e.preventDefault();
    setSaving(true);
    setUploadProgress(0);

    try {
      const fd = new FormData();
      fd.append("title", form.title.trim());
      fd.append("instructions", form.instructions.trim());
      fd.append("dueDate", new Date(form.dueDate).toISOString());
      fd.append("maxMarks", String(form.maxMarks));
      fd.append("allowResubmission", String(form.allowResubmission));
      fd.append("isPublished", String(form.isPublished));
      if (formFile) {
        fd.append("attachment", formFile);
      }

      const onProgress = (event) => {
        if (event.total) {
          setUploadProgress(Math.round((event.loaded * 100) / event.total));
        }
      };

      if (editingId) {
        await updateAssignment(editingId, fd, onProgress);
        toast.success("Assignment updated");
      } else {
        await createAssignment(courseId, fd, onProgress);
        toast.success("Assignment created");
      }

      setShowForm(false);
      setEditingId("");
      setFormFile(null);
      await loadAssignments();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to save assignment"));
    } finally {
      setSaving(false);
      setUploadProgress(0);
    }
  };

  const handleTogglePublish = async (assignment) => {
    setBusyId(assignment._id);
    try {
      const res = await togglePublishAssignment(assignment._id);
      toast.success(res.data?.message || "Assignment updated");
      await loadAssignments();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update publish status"));
    } finally {
      setBusyId("");
    }
  };

  const handleConfirmArchive = async () => {
    if (!pendingArchive) return;
    setBusyId(pendingArchive._id);
    try {
      await archiveAssignment(pendingArchive._id);
      toast.success("Assignment archived safely");
      if (activeSubmissions?.assignment?._id === pendingArchive._id) {
        setActiveSubmissions(null);
      }
      setPendingArchive(null);
      await loadAssignments();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to archive assignment"));
    } finally {
      setBusyId("");
    }
  };

  const openSubmissions = async (assignmentId) => {
    setLoadingSubs(true);
    try {
      const res = await getAssignmentSubmissions(assignmentId);
      setActiveSubmissions(res.data);
      const drafts = {};
      for (const sub of res.data?.submissions || []) {
        drafts[sub._id] = {
          marksAwarded:
            sub.marksAwarded !== null && sub.marksAwarded !== undefined
              ? String(sub.marksAwarded)
              : "",
          feedback: sub.feedback || "",
        };
      }
      setGradeDrafts(drafts);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load submissions"));
    } finally {
      setLoadingSubs(false);
    }
  };

  const handleGrade = async (sub) => {
    const draft = gradeDrafts[sub._id] || { marksAwarded: "", feedback: "" };
    const marks = Number(draft.marksAwarded);
    const maxMarks = activeSubmissions?.assignment?.maxMarks ?? 100;

    if (
      draft.marksAwarded === "" ||
      !Number.isFinite(marks) ||
      marks < 0 ||
      marks > maxMarks
    ) {
      toast.error(`Enter marks between 0 and ${maxMarks}`);
      return;
    }

    setGradingId(sub._id);
    try {
      await gradeSubmission(sub._id, {
        marksAwarded: marks,
        feedback: draft.feedback,
      });
      toast.success("Grade saved");
      await openSubmissions(activeSubmissions.assignment._id);
      await loadAssignments();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to save grade"));
    } finally {
      setGradingId("");
    }
  };

  const handleStudentSubmit = async (assignment) => {
    const textResponse = (studentDrafts[assignment._id] || "").trim();
    const file = studentFiles[assignment._id] || null;

    if (!textResponse && !file && !assignment.mySubmission?.hasAttachment) {
      toast.error("Enter a written response or attach a supported file.");
      return;
    }

    setSubmittingId(assignment._id);
    setStudentUploadProgress((prev) => ({ ...prev, [assignment._id]: 0 }));

    try {
      const fd = new FormData();
      fd.append("textResponse", textResponse);
      if (file) fd.append("attachment", file);

      await submitAssignment(assignment._id, fd, (event) => {
        if (event.total) {
          setStudentUploadProgress((prev) => ({
            ...prev,
            [assignment._id]: Math.round((event.loaded * 100) / event.total),
          }));
        }
      });

      toast.success(
        assignment.mySubmission
          ? "Submission updated"
          : "Assignment submitted"
      );
      setStudentFiles((prev) => ({ ...prev, [assignment._id]: null }));
      await loadAssignments();
    } catch (err) {
      toast.error(getErrorMessage(err, "Submission failed"));
    } finally {
      setSubmittingId("");
    }
  };

  const handleDownloadRef = async (assignment) => {
    try {
      await downloadAssignmentAttachment(
        assignment._id,
        assignment.attachment?.originalName || "reference-file"
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to download attachment"));
    }
  };

  const handleDownloadSub = async (submission) => {
    try {
      await downloadSubmissionAttachment(
        submission._id,
        submission.attachment?.originalName || "submission-file"
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to download submission file"));
    }
  };

  const Layout = isAdmin
    ? AdminLayout
    : isTeacher
    ? TeacherLayout
    : StudentLayout;

  const backHref = isAdmin
    ? "/admin/courses"
    : isTeacher
    ? `/teacher/courses/${courseId}/edit`
    : `/courses/${courseId}/content`;

  return (
    <Layout title="">
      <div className="mx-auto max-w-6xl space-y-6">
        <Link
          to={backHref}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#6e6785] hover:text-[#6d28d9]"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          Back to Course
        </Link>

        <PageHeader
          badge={isAdmin ? "Admin Read-Only" : "Assignments"}
          title={
            courseMeta?.title
              ? `${courseMeta.title} — Assignments`
              : "Course Assignments"
          }
          subtitle={
            isTeacher
              ? "Create assignments, attach reference files, and grade student submissions."
              : isAdmin
              ? "Inspect published/draft assignments and review submission statistics in read-only mode."
              : "Review instructions, submit work before deadlines, and read instructor feedback."
          }
          actions={
            isTeacher ? (
              <button
                type="button"
                onClick={openCreateForm}
                className="lmx-btn-primary"
              >
                New Assignment
              </button>
            ) : null
          }
        />

        <ErrorBanner message={error} onRetry={loadAssignments} />

        {/* Teacher Create / Edit Form */}
        {isTeacher && showForm && (
          <section className="lmx-card p-6 sm:p-8">
            <h2 className="text-xl font-semibold text-[#1b1433]">
              {editingId ? "Edit Assignment" : "Create Assignment"}
            </h2>
            <form onSubmit={handleSaveAssignment} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="asgn-title" className="lmx-label">
                    Title
                  </label>
                  <input
                    id="asgn-title"
                    type="text"
                    required
                    maxLength={160}
                    value={form.title}
                    onChange={(e) =>
                      setForm({ ...form, title: e.target.value })
                    }
                    className="lmx-input"
                    placeholder="e.g., Week 2 API Design Exercise"
                  />
                </div>

                <div>
                  <label htmlFor="asgn-due" className="lmx-label">
                    Due Date
                  </label>
                  <input
                    id="asgn-due"
                    type="datetime-local"
                    required
                    value={form.dueDate}
                    onChange={(e) =>
                      setForm({ ...form, dueDate: e.target.value })
                    }
                    className="lmx-input"
                  />
                </div>

                <div>
                  <label htmlFor="asgn-marks" className="lmx-label">
                    Maximum Marks
                  </label>
                  <input
                    id="asgn-marks"
                    type="number"
                    min={1}
                    max={1000}
                    required
                    value={form.maxMarks}
                    onChange={(e) =>
                      setForm({ ...form, maxMarks: e.target.value })
                    }
                    className="lmx-input"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="asgn-instructions" className="lmx-label">
                  Instructions
                </label>
                <textarea
                  id="asgn-instructions"
                  rows={5}
                  required
                  maxLength={5000}
                  value={form.instructions}
                  onChange={(e) =>
                    setForm({ ...form, instructions: e.target.value })
                  }
                  className="lmx-input resize-y"
                  placeholder="Describe deliverables, evaluation criteria, and formatting notes."
                />
              </div>

              <div>
                <label htmlFor="asgn-file" className="lmx-label">
                  Optional Reference Document (PDF, DOCX, TXT, or Image, max 15
                  MB)
                </label>
                <input
                  id="asgn-file"
                  type="file"
                  accept=".pdf,.docx,.txt,image/jpeg,image/png,image/gif,image/webp"
                  onChange={(e) => setFormFile(e.target.files?.[0] || null)}
                  className="block w-full rounded-2xl border border-[#ddd6f3] bg-white px-3 py-2 text-xs text-[#4f4864] file:mr-3 file:rounded-full file:border-0 file:bg-[#f3effe] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#6d28d9]"
                />
                {saving && uploadProgress > 0 && uploadProgress < 100 && (
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#e9e4f5]">
                    <div
                      className="h-full rounded-full bg-[#6d28d9] transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-6 text-sm text-[#4a4263]">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.allowResubmission}
                    onChange={(e) =>
                      setForm({ ...form, allowResubmission: e.target.checked })
                    }
                    className="h-4 w-4 rounded accent-[#6d28d9]"
                  />
                  Allow resubmission before due date
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.isPublished}
                    onChange={(e) =>
                      setForm({ ...form, isPublished: e.target.checked })
                    }
                    className="h-4 w-4 rounded accent-[#6d28d9]"
                  />
                  Publish immediately
                </label>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="lmx-btn-primary"
                >
                  {saving
                    ? "Saving..."
                    : editingId
                    ? "Save Changes"
                    : "Create Assignment"}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setShowForm(false);
                    setEditingId("");
                    setFormFile(null);
                  }}
                  className="lmx-btn-secondary"
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}

        {loading ? (
          <LoadingSpinner />
        ) : assignments.length === 0 ? (
          <EmptyState
            title="No assignments yet"
            description={
              isTeacher
                ? "Create your first assignment to collect student submissions."
                : "No assignments have been published for this course yet."
            }
          />
        ) : (
          <section className="space-y-5">
            {assignments.map((assignment) => {
              const mySub = assignment.mySubmission;
              const isGraded = mySub?.status === "graded";
              const canSubmit =
                isStudent &&
                !assignment.isPastDue &&
                !isGraded &&
                (!mySub || assignment.allowResubmission);

              return (
                <article
                  key={assignment._id}
                  className="lmx-card space-y-4 p-6"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {(isTeacher || isAdmin) && (
                          <Badge
                            tone={assignment.isPublished ? "success" : "neutral"}
                          >
                            {assignment.isPublished ? "Published" : "Draft"}
                          </Badge>
                        )}
                        <Badge
                          tone={assignment.isPastDue ? "danger" : "primary"}
                        >
                          Due{" "}
                          {new Date(assignment.dueDate).toLocaleString(
                            undefined,
                            { dateStyle: "medium", timeStyle: "short" }
                          )}
                        </Badge>
                        <Badge tone="neutral">
                          Max {assignment.maxMarks} marks
                        </Badge>
                        {isStudent && mySub && (
                          <Badge tone={isGraded ? "success" : "warning"}>
                            {isGraded
                              ? `Graded: ${mySub.marksAwarded}/${assignment.maxMarks}`
                              : mySub.status === "resubmitted"
                              ? "Resubmitted"
                              : "Submitted"}
                          </Badge>
                        )}
                      </div>
                      <h2 className="break-words text-xl font-semibold text-[#1b1433]">
                        {assignment.title}
                      </h2>
                    </div>

                    {(isTeacher || isAdmin) && assignment.stats && (
                      <div className="flex shrink-0 gap-3 text-center text-xs">
                        <div className="rounded-xl bg-[#faf8ff] px-3 py-2">
                          <p className="font-semibold text-[#1b1433]">
                            {assignment.stats.totalSubmissions}
                          </p>
                          <p className="text-[#6e6785]">Submissions</p>
                        </div>
                        <div className="rounded-xl bg-[#faf8ff] px-3 py-2">
                          <p className="font-semibold text-[#157a49]">
                            {assignment.stats.gradedSubmissions}
                          </p>
                          <p className="text-[#6e6785]">Graded</p>
                        </div>
                      </div>
                    )}
                  </div>

                  <p className="whitespace-pre-line text-sm leading-6 text-[#4a4263]">
                    {assignment.instructions}
                  </p>

                  {assignment.hasAttachment && (
                    <button
                      type="button"
                      onClick={() => handleDownloadRef(assignment)}
                      className="inline-flex items-center gap-2 rounded-full border border-[#d9cff6] bg-[#faf8ff] px-4 py-2 text-xs font-semibold text-[#6d28d9] hover:bg-[#f3effe]"
                    >
                      Download Reference: {assignment.attachment?.originalName}{" "}
                      {formatFileSize(assignment.attachment?.bytes)
                        ? `(${formatFileSize(assignment.attachment?.bytes)})`
                        : ""}
                    </button>
                  )}

                  {/* Teacher / Admin actions */}
                  {(isTeacher || isAdmin) && (
                    <div className="flex flex-wrap gap-2 border-t border-[#f0ecf8] pt-4">
                      <button
                        type="button"
                        onClick={() => openSubmissions(assignment._id)}
                        className="lmx-btn-primary px-4 py-2 text-xs"
                      >
                        {isAdmin ? "Inspect Submissions" : "Review & Grade"}
                      </button>
                      {isTeacher && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditForm(assignment)}
                            className="lmx-btn-secondary px-4 py-2 text-xs"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={busyId === assignment._id}
                            onClick={() => handleTogglePublish(assignment)}
                            className="lmx-btn-secondary px-4 py-2 text-xs"
                          >
                            {assignment.isPublished ? "Unpublish" : "Publish"}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === assignment._id}
                            onClick={() => setPendingArchive(assignment)}
                            className="rounded-full border border-[#f2c5c5] px-4 py-2 text-xs font-semibold text-[#b42318] hover:bg-[#fff5f5] disabled:opacity-60"
                          >
                            Archive
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {/* Student Submission & Feedback Area */}
                  {isStudent && (
                    <div className="space-y-4 border-t border-[#f0ecf8] pt-4">
                      {isGraded && (
                        <div className="rounded-2xl border border-[#cde8d7] bg-[#f4fcf6] p-4 text-sm">
                          <p className="font-semibold text-[#18794e]">
                            Awarded Marks: {mySub.marksAwarded} /{" "}
                            {assignment.maxMarks}
                          </p>
                          {mySub.feedback && (
                            <p className="mt-1.5 whitespace-pre-line text-[#166534]">
                              Feedback: {mySub.feedback}
                            </p>
                          )}
                        </div>
                      )}

                      {mySub && (
                        <div className="rounded-2xl bg-[#faf8ff] p-4 text-xs text-[#4a4263]">
                          <p className="font-semibold text-[#1b1433]">
                            Last submitted:{" "}
                            {new Date(mySub.submittedAt).toLocaleString()}
                          </p>
                          {mySub.textResponse && (
                            <p className="mt-2 whitespace-pre-line text-sm">
                              {mySub.textResponse}
                            </p>
                          )}
                          {mySub.hasAttachment && (
                            <button
                              type="button"
                              onClick={() => handleDownloadSub(mySub)}
                              className="mt-2 inline-flex rounded-full border border-[#d9cff6] bg-white px-3 py-1.5 font-semibold text-[#6d28d9] hover:bg-[#f3effe]"
                            >
                              Download My File:{" "}
                              {mySub.attachment?.originalName}
                            </button>
                          )}
                        </div>
                      )}

                      {canSubmit ? (
                        <div className="space-y-3">
                          <label
                            htmlFor={`sub-text-${assignment._id}`}
                            className="lmx-label"
                          >
                            {mySub ? "Update Your Submission" : "Your Response"}
                          </label>
                          <textarea
                            id={`sub-text-${assignment._id}`}
                            rows={4}
                            value={studentDrafts[assignment._id] || ""}
                            onChange={(e) =>
                              setStudentDrafts((prev) => ({
                                ...prev,
                                [assignment._id]: e.target.value,
                              }))
                            }
                            placeholder="Write your solution summary, notes, or links..."
                            className="lmx-input resize-y"
                          />
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <input
                              type="file"
                              aria-label="Attach submission file"
                              accept=".pdf,.docx,.txt,image/jpeg,image/png,image/gif,image/webp"
                              onChange={(e) =>
                                setStudentFiles((prev) => ({
                                  ...prev,
                                  [assignment._id]: e.target.files?.[0] || null,
                                }))
                              }
                              className="text-xs text-[#4a4263] file:mr-3 file:rounded-full file:border-0 file:bg-[#f3effe] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#6d28d9]"
                            />
                            <button
                              type="button"
                              disabled={submittingId === assignment._id}
                              onClick={() => handleStudentSubmit(assignment)}
                              className="lmx-btn-primary shrink-0 px-5 py-2.5 text-xs"
                            >
                              {submittingId === assignment._id
                                ? "Submitting..."
                                : mySub
                                ? "Update Submission"
                                : "Submit Assignment"}
                            </button>
                          </div>
                          {submittingId === assignment._id &&
                            studentUploadProgress[assignment._id] > 0 &&
                            studentUploadProgress[assignment._id] < 100 && (
                              <div className="h-2 w-full overflow-hidden rounded-full bg-[#e9e4f5]">
                                <div
                                  className="h-full rounded-full bg-[#6d28d9] transition-all"
                                  style={{
                                    width: `${
                                      studentUploadProgress[assignment._id]
                                    }%`,
                                  }}
                                />
                              </div>
                            )}
                        </div>
                      ) : !isGraded ? (
                        <p className="text-xs text-[#6e6785]">
                          {assignment.isPastDue
                            ? "The deadline has passed. Submissions are closed."
                            : "Resubmissions are disabled for this assignment."}
                        </p>
                      ) : null}
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        )}

        {/* Teacher / Admin Submissions Review Drawer Card */}
        {(isTeacher || isAdmin) && (loadingSubs || activeSubmissions) && (
          <section className="lmx-card space-y-5 p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f0ecf8] pb-4">
              <div>
                <h2 className="text-xl font-semibold text-[#1b1433]">
                  Submissions:{" "}
                  {activeSubmissions?.assignment?.title || "Loading..."}
                </h2>
                {activeSubmissions?.summary && (
                  <p className="mt-1 text-xs text-[#6e6785]">
                    {activeSubmissions.summary.totalSubmissions} total •{" "}
                    {activeSubmissions.summary.gradedSubmissions} graded •{" "}
                    {activeSubmissions.summary.pendingSubmissions} pending
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveSubmissions(null)}
                className="lmx-btn-secondary px-4 py-2 text-xs"
              >
                Close
              </button>
            </div>

            {loadingSubs ? (
              <LoadingSpinner />
            ) : (activeSubmissions?.submissions || []).length === 0 ? (
              <p className="text-sm text-[#6e6785]">
                No students have submitted this assignment yet.
              </p>
            ) : (
              <div className="space-y-4">
                {activeSubmissions.submissions.map((sub) => {
                  const draft = gradeDrafts[sub._id] || {
                    marksAwarded: "",
                    feedback: "",
                  };
                  return (
                    <div
                      key={sub._id}
                      className="space-y-3 rounded-2xl border border-[#e9e4f5] bg-[#faf8ff] p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[#1b1433]">
                            {sub.student?.name || "Student"}
                          </p>
                          <p className="text-xs text-[#6e6785]">
                            {sub.student?.email} • Submitted{" "}
                            {new Date(sub.submittedAt).toLocaleString()}
                          </p>
                        </div>
                        <Badge
                          tone={sub.status === "graded" ? "success" : "warning"}
                        >
                          {sub.status === "graded"
                            ? `Graded (${sub.marksAwarded}/${activeSubmissions.assignment.maxMarks})`
                            : sub.status}
                        </Badge>
                      </div>

                      {sub.textResponse && (
                        <p className="whitespace-pre-line rounded-xl bg-white p-3 text-sm text-[#3f3757]">
                          {sub.textResponse}
                        </p>
                      )}

                      {sub.hasAttachment && (
                        <button
                          type="button"
                          onClick={() => handleDownloadSub(sub)}
                          className="inline-flex rounded-full border border-[#d9cff6] bg-white px-4 py-1.5 text-xs font-semibold text-[#6d28d9] hover:bg-[#f3effe]"
                        >
                          Download: {sub.attachment?.originalName}
                        </button>
                      )}

                      {isTeacher ? (
                        <div className="grid gap-3 border-t border-[#e9e4f5] pt-3 sm:grid-cols-[140px_1fr_auto] sm:items-end">
                          <div>
                            <label
                              htmlFor={`marks-${sub._id}`}
                              className="lmx-label text-xs"
                            >
                              Marks (/{activeSubmissions.assignment.maxMarks})
                            </label>
                            <input
                              id={`marks-${sub._id}`}
                              type="number"
                              min={0}
                              max={activeSubmissions.assignment.maxMarks}
                              step="0.5"
                              value={draft.marksAwarded}
                              onChange={(e) =>
                                setGradeDrafts((prev) => ({
                                  ...prev,
                                  [sub._id]: {
                                    ...draft,
                                    marksAwarded: e.target.value,
                                  },
                                }))
                              }
                              className="lmx-input py-2"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`feedback-${sub._id}`}
                              className="lmx-label text-xs"
                            >
                              Feedback
                            </label>
                            <input
                              id={`feedback-${sub._id}`}
                              type="text"
                              maxLength={3000}
                              value={draft.feedback}
                              onChange={(e) =>
                                setGradeDrafts((prev) => ({
                                  ...prev,
                                  [sub._id]: {
                                    ...draft,
                                    feedback: e.target.value,
                                  },
                                }))
                              }
                              placeholder="Constructive feedback for the student"
                              className="lmx-input py-2"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={gradingId === sub._id}
                            onClick={() => handleGrade(sub)}
                            className="lmx-btn-primary px-5 py-2 text-xs"
                          >
                            {gradingId === sub._id ? "Saving..." : "Save Grade"}
                          </button>
                        </div>
                      ) : sub.feedback ? (
                        <p className="text-xs text-[#4a4263]">
                          <strong>Instructor Feedback:</strong> {sub.feedback}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      <ConfirmModal
        open={Boolean(pendingArchive)}
        title="Archive this assignment?"
        message={
          pendingArchive
            ? `"${pendingArchive.title}" will be hidden from students, while all historical submissions and feedback stay safely preserved.`
            : ""
        }
        confirmLabel="Archive Assignment"
        variant="danger"
        busy={Boolean(pendingArchive && busyId === pendingArchive._id)}
        onCancel={() => setPendingArchive(null)}
        onConfirm={handleConfirmArchive}
      />
    </Layout>
  );
};

export default CourseAssignments;
