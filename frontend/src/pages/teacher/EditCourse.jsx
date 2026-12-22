import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  getCourseById,
  togglePublishCourse,
  updateCourse,
} from "../../api/teacherCourseApi";
import {
  uploadCourseThumbnail,
  removeCourseThumbnail,
} from "../../api/courseApi";
import { getErrorMessage } from "../../api/axiosInstance";
import { COURSE_CATEGORIES } from "../../config/categories";
import { APP_CONFIG } from "../../config/brand";
import toast from "react-hot-toast";
import TeacherLayout from "../../components/app/TeacherLayout";
import CourseArtwork from "../../components/ui/CourseArtwork";
import usePageTitle from "../../utils/usePageTitle";

const EditCourse = () => {
  usePageTitle(`Edit Course | ${APP_CONFIG.name}`);
  const { id } = useParams();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    title: "",
    description: "",
    category: "other",
  });
  const [thumbnailUrl, setThumbnailUrl] = useState("");
  const [isPublished, setIsPublished] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [toggling, setToggling] = useState(false);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    getCourseById(id)
      .then((res) => {
        setForm({
          title: res.data.title,
          description: res.data.description,
          category: res.data.category || "other",
        });
        setThumbnailUrl(res.data.thumbnailUrl || res.data.thumbnail?.url || "");
        setIsPublished(Boolean(res.data.isPublished));
        setLoadError("");
        setLoading(false);
      })
      .catch((err) => {
        const message = getErrorMessage(err, "Failed to load course");
        setLoadError(message);
        toast.error(message);
        setLoading(false);
      });
  }, [id]);

  const handleTogglePublish = async () => {
    setToggling(true);
    const toastId = toast.loading(
      isPublished ? "Unpublishing..." : "Publishing..."
    );
    try {
      const res = await togglePublishCourse(id);
      setIsPublished(res.data.isPublished);
      toast.success(res.data.message, { id: toastId });
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Failed to update publish status"),
        { id: toastId }
      );
    } finally {
      setToggling(false);
    }
  };

  const handleThumbnailUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Thumbnail image must be 5 MB or smaller");
      return;
    }

    setUploadingThumb(true);
    setUploadProgress(0);
    const toastId = toast.loading("Uploading thumbnail...");
    try {
      const res = await uploadCourseThumbnail(id, file, (event) => {
        if (event.total) {
          setUploadProgress(Math.round((event.loaded * 100) / event.total));
        }
      });
      setThumbnailUrl(res.data.thumbnailUrl || "");
      toast.success("Thumbnail updated", { id: toastId });
    } catch (err) {
      toast.error(getErrorMessage(err, "Thumbnail upload failed"), {
        id: toastId,
      });
    } finally {
      setUploadingThumb(false);
      e.target.value = "";
    }
  };

  const handleRemoveThumbnail = async () => {
    setUploadingThumb(true);
    const toastId = toast.loading("Removing thumbnail...");
    try {
      await removeCourseThumbnail(id);
      setThumbnailUrl("");
      toast.success("Thumbnail removed", { id: toastId });
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to remove thumbnail"), {
        id: toastId,
      });
    } finally {
      setUploadingThumb(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    const toastId = toast.loading("Updating course...");
    try {
      await updateCourse(id, form);
      toast.success("Course updated successfully", { id: toastId });
      navigate("/teacher/courses");
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update course"), {
        id: toastId,
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <TeacherLayout title="">
        <div className="flex h-64 items-center justify-center">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-[#e7e0fb] border-t-[#6d28d9]"></div>
        </div>
      </TeacherLayout>
    );
  }

  if (loadError) {
    return (
      <TeacherLayout title="">
        <div className="mx-auto max-w-2xl rounded-[28px] border border-[#f5d0d0] bg-white p-10 text-center shadow-sm">
          <h1 className="text-2xl font-semibold text-[#1f1637]">
            Course Unavailable
          </h1>
          <p className="mt-2 text-sm text-[#6b6680]">{loadError}</p>
          <button
            type="button"
            onClick={() => navigate("/teacher/courses")}
            className="mt-6 rounded-full bg-[#6d28d9] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5b21b6]"
          >
            Back to Courses
          </button>
        </div>
      </TeacherLayout>
    );
  }

  return (
    <TeacherLayout title="">
      <div className="mx-auto max-w-5xl space-y-8">
        <section className="rounded-[28px] border border-[#ece8f7] bg-white px-6 py-8 shadow-sm sm:px-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="space-y-3">
              <span className="inline-flex rounded-full bg-[#f4f0ff] px-4 py-1 text-sm font-medium text-[#6d28d9]">
                Edit Course
              </span>
              <h1 className="text-3xl font-semibold text-[#1f1637]">
                Update course details
              </h1>
              <p className="max-w-2xl text-base text-[#6b6680]">
                Edit the main course details, cover thumbnail, category, and
                manage curriculum, quizzes, or assignments.
              </p>
            </div>

            <button
              type="button"
              onClick={() => navigate("/teacher/courses")}
              className="rounded-full border border-[#d9cff6] px-4 py-2 text-sm font-medium text-[#6d28d9] transition hover:bg-[#f7f3ff]"
            >
              Back to Courses
            </button>
          </div>
        </section>

        <section className="grid gap-6 lg:grid-cols-[1fr_0.9fr]">
          <div className="space-y-6">
            <div className="rounded-[28px] border border-[#ece8f7] bg-white p-6 shadow-sm sm:p-8">
              <h2 className="mb-4 text-lg font-semibold text-[#1f1637]">
                Course Cover Thumbnail
              </h2>
              <div className="overflow-hidden rounded-2xl border border-[#ece8f7]">
                <CourseArtwork
                  title={form.title}
                  thumbnailUrl={thumbnailUrl}
                  category={form.category}
                  className="h-44"
                />
              </div>
              {uploadingThumb && uploadProgress > 0 && uploadProgress < 100 && (
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#e9e4f5]">
                  <div
                    className="h-full rounded-full bg-[#6d28d9] transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <label className="cursor-pointer rounded-full bg-[#f3effe] px-4 py-2 text-xs font-semibold text-[#6d28d9] transition hover:bg-[#e9e2fb]">
                  {uploadingThumb ? "Uploading..." : thumbnailUrl ? "Replace Thumbnail" : "Upload Thumbnail"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/gif,image/webp"
                    disabled={uploadingThumb}
                    onChange={handleThumbnailUpload}
                    className="sr-only"
                  />
                </label>
                {thumbnailUrl && (
                  <button
                    type="button"
                    disabled={uploadingThumb}
                    onClick={handleRemoveThumbnail}
                    className="rounded-full border border-[#f3d1d1] px-4 py-2 text-xs font-semibold text-[#b42318] transition hover:bg-[#fef2f2] disabled:opacity-60"
                  >
                    Remove Thumbnail
                  </button>
                )}
                <span className="text-xs text-[#7a7392]">
                  JPG, PNG, GIF, or WebP up to 5 MB.
                </span>
              </div>
            </div>

            <div className="rounded-[28px] border border-[#ece8f7] bg-white p-6 shadow-sm sm:p-8">
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="space-y-2">
                  <label
                    htmlFor="edit-course-title"
                    className="block text-sm font-medium text-[#4f4864]"
                  >
                    Course Title
                  </label>
                  <input
                    id="edit-course-title"
                    type="text"
                    className="w-full rounded-2xl border border-[#ddd6f3] px-4 py-3 text-sm text-[#1f1637] outline-none transition focus:border-[#6d28d9]"
                    value={form.title}
                    onChange={(e) =>
                      setForm({ ...form, title: e.target.value })
                    }
                    required
                    maxLength={100}
                  />
                  <p className="text-xs text-[#7a7392]">
                    {form.title.length}/100 characters
                  </p>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="edit-course-category"
                    className="block text-sm font-medium text-[#4f4864]"
                  >
                    Category
                  </label>
                  <select
                    id="edit-course-category"
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value })
                    }
                    className="w-full rounded-2xl border border-[#ddd6f3] bg-white px-4 py-3 text-sm text-[#1f1637] outline-none transition focus:border-[#6d28d9]"
                  >
                    {COURSE_CATEGORIES.map((item) => (
                      <option key={item.slug} value={item.slug}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="edit-course-description"
                    className="block text-sm font-medium text-[#4f4864]"
                  >
                    Course Description
                  </label>
                  <textarea
                    id="edit-course-description"
                    className="w-full resize-none rounded-2xl border border-[#ddd6f3] px-4 py-3 text-sm text-[#1f1637] outline-none transition focus:border-[#6d28d9]"
                    rows={7}
                    value={form.description}
                    onChange={(e) =>
                      setForm({ ...form, description: e.target.value })
                    }
                    required
                    maxLength={500}
                  />
                  <p className="text-xs text-[#7a7392]">
                    {form.description.length}/500 characters
                  </p>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 rounded-full bg-[#6d28d9] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#5b21b6] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving ? "Saving..." : "Save Changes"}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate("/teacher/courses")}
                    disabled={saving}
                    className="rounded-full border border-[#ddd6f3] px-5 py-3 text-sm font-semibold text-[#4f4864] transition hover:bg-[#f7f3ff] disabled:opacity-60"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-[28px] border border-[#ece8f7] bg-white p-6 shadow-sm">
              <h2 className="text-xl font-semibold text-[#1f1637]">
                Course Actions
              </h2>
              <div className="mt-5 space-y-3">
                <button
                  type="button"
                  onClick={() => navigate(`/courses/${id}/content`)}
                  className="w-full rounded-full bg-[#6d28d9] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#5b21b6]"
                >
                  Manage Content
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/teacher/course/${id}/assignments`)}
                  className="w-full rounded-full border border-[#d9cff6] px-5 py-3 text-sm font-semibold text-[#6d28d9] transition hover:bg-[#f7f3ff]"
                >
                  Manage Assignments
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/courses/${id}`)}
                  className="w-full rounded-full border border-[#d9cff6] px-5 py-3 text-sm font-semibold text-[#6d28d9] transition hover:bg-[#f7f3ff]"
                >
                  Preview Course Details
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/courses/${id}/add-section`)}
                  className="w-full rounded-full border border-[#d9cff6] px-5 py-3 text-sm font-semibold text-[#6d28d9] transition hover:bg-[#f7f3ff]"
                >
                  Add Section
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/teacher/course/${id}/quiz/create`)}
                  className="w-full rounded-full border border-[#d9cff6] px-5 py-3 text-sm font-semibold text-[#6d28d9] transition hover:bg-[#f7f3ff]"
                >
                  Manage Quiz
                </button>
                <button
                  type="button"
                  disabled={toggling}
                  onClick={handleTogglePublish}
                  className={`w-full rounded-full px-5 py-3 text-sm font-semibold transition disabled:opacity-60 ${
                    isPublished
                      ? "border border-[#f3d19e] bg-[#fffaf0] text-[#b54708] hover:bg-[#fef3c7]"
                      : "border border-[#cde8d7] bg-[#f4fcf6] text-[#18794e] hover:bg-[#e8fbef]"
                  }`}
                >
                  {toggling
                    ? "Updating..."
                    : isPublished
                    ? "Unpublish Course"
                    : "Publish Course"}
                </button>
              </div>
            </div>

            <div className="rounded-[28px] bg-[#faf8ff] p-6">
              <h2 className="text-xl font-semibold text-[#1f1637]">
                Quick Tips
              </h2>
              <div className="mt-4 space-y-2 text-sm text-[#6b6680]">
                <p>Use a clear title and category so learners can discover it.</p>
                <p>Thumbnails use geometric fallback artwork automatically if omitted.</p>
                <p>Add sections, lessons, quizzes, and assignments in order.</p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </TeacherLayout>
  );
};

export default EditCourse;
