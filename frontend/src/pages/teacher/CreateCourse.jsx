import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { createCourse } from "../../api/teacherCourseApi";
import { uploadCourseThumbnail } from "../../api/courseApi";
import { getErrorMessage } from "../../api/axiosInstance";
import { COURSE_CATEGORIES } from "../../config/categories";
import { APP_CONFIG } from "../../config/brand";
import toast from "react-hot-toast";
import TeacherLayout from "../../components/app/TeacherLayout";
import usePageTitle from "../../utils/usePageTitle";

const CreateCourse = () => {
  usePageTitle(`Create Course | ${APP_CONFIG.name}`);
  const navigate = useNavigate();
  const redirectTimerRef = useRef(null);

  const [form, setForm] = useState({
    title: "",
    description: "",
    category: "development",
  });
  const [thumbnailFile, setThumbnailFile] = useState(null);
  const [thumbnailPreview, setThumbnailPreview] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
      if (thumbnailPreview) {
        URL.revokeObjectURL(thumbnailPreview);
      }
    };
  }, [thumbnailPreview]);

  const handleThumbnailChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Thumbnail image must be 5 MB or smaller");
      return;
    }
    if (thumbnailPreview) URL.revokeObjectURL(thumbnailPreview);
    setThumbnailFile(file);
    setThumbnailPreview(URL.createObjectURL(file));
  };

  const clearThumbnail = () => {
    if (thumbnailPreview) URL.revokeObjectURL(thumbnailPreview);
    setThumbnailFile(null);
    setThumbnailPreview("");
    setUploadProgress(0);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setUploadProgress(0);

    const toastId = toast.loading("Creating course...");
    try {
      const response = await createCourse(form);
      const createdId = response.data?.course?._id;

      if (createdId && thumbnailFile) {
        toast.loading("Uploading thumbnail...", { id: toastId });
        try {
          await uploadCourseThumbnail(createdId, thumbnailFile, (event) => {
            if (event.total) {
              setUploadProgress(Math.round((event.loaded * 100) / event.total));
            }
          });
        } catch (uploadErr) {
          toast.error(
            `Course created, but thumbnail failed: ${getErrorMessage(
              uploadErr,
              "upload error"
            )}`,
            { id: toastId }
          );
          navigate(`/teacher/courses/${createdId}/edit`);
          return;
        }
      }

      toast.success("Course created successfully", { id: toastId });
      setForm({ title: "", description: "", category: "development" });
      clearThumbnail();

      if (createdId) {
        redirectTimerRef.current = setTimeout(() => {
          navigate(`/teacher/courses/${createdId}/edit`);
        }, 500);
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to create course"), {
        id: toastId,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <TeacherLayout title="">
      <div className="mx-auto max-w-4xl space-y-8">
        <section className="rounded-[28px] border border-[#ece8f7] bg-white px-6 py-8 shadow-sm sm:px-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="space-y-3">
              <span className="inline-flex rounded-full bg-[#f4f0ff] px-4 py-1 text-sm font-medium text-[#6d28d9]">
                Create Course
              </span>
              <h1 className="text-3xl font-semibold text-[#1f1637]">
                Start a new course
              </h1>
              <p className="max-w-2xl text-base text-[#6b6680]">
                Add course details, choose a category, and optionally upload a
                cover thumbnail. You can add sections, lessons, quizzes, and
                assignments next.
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

        <section className="rounded-[28px] border border-[#ece8f7] bg-white p-6 shadow-sm sm:p-8">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid gap-6 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <label
                  htmlFor="course-title"
                  className="block text-sm font-medium text-[#4f4864]"
                >
                  Course Title
                </label>
                <input
                  id="course-title"
                  type="text"
                  className="w-full rounded-2xl border border-[#ddd6f3] px-4 py-3 text-sm text-[#1f1637] outline-none transition focus:border-[#6d28d9]"
                  placeholder="Enter course title"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  required
                  maxLength={100}
                />
                <p className="text-xs text-[#7a7392]">
                  {form.title.length}/100 characters
                </p>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="course-category"
                  className="block text-sm font-medium text-[#4f4864]"
                >
                  Category
                </label>
                <select
                  id="course-category"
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
                  htmlFor="course-thumbnail"
                  className="block text-sm font-medium text-[#4f4864]"
                >
                  Course Thumbnail (optional)
                </label>
                <input
                  id="course-thumbnail"
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  onChange={handleThumbnailChange}
                  className="block w-full rounded-2xl border border-[#ddd6f3] bg-white px-3 py-2 text-xs text-[#4f4864] file:mr-3 file:rounded-full file:border-0 file:bg-[#f3effe] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#6d28d9]"
                />
                <p className="text-xs text-[#7a7392]">
                  JPG, PNG, GIF, or WebP up to 5 MB.
                </p>
              </div>
            </div>

            {thumbnailPreview && (
              <div className="flex flex-col gap-3 rounded-2xl border border-[#ece8f7] bg-[#faf8ff] p-4 sm:flex-row sm:items-center">
                <img
                  src={thumbnailPreview}
                  alt="Thumbnail preview"
                  className="h-24 w-40 rounded-xl object-cover"
                />
                <div className="flex-1 space-y-2">
                  <p className="text-sm font-medium text-[#1f1637]">
                    {thumbnailFile?.name}
                  </p>
                  {uploadProgress > 0 && uploadProgress < 100 && (
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#e9e4f5]">
                      <div
                        className="h-full rounded-full bg-[#6d28d9] transition-all"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={clearThumbnail}
                  className="rounded-full border border-[#f3d1d1] px-3.5 py-1.5 text-xs font-semibold text-[#b42318] hover:bg-[#fef2f2]"
                >
                  Remove
                </button>
              </div>
            )}

            <div className="space-y-2">
              <label
                htmlFor="course-description"
                className="block text-sm font-medium text-[#4f4864]"
              >
                Course Description
              </label>
              <textarea
                id="course-description"
                className="w-full resize-none rounded-2xl border border-[#ddd6f3] px-4 py-3 text-sm text-[#1f1637] outline-none transition focus:border-[#6d28d9]"
                rows={7}
                placeholder="Describe what students will learn in this course"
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

            <div className="rounded-[24px] bg-[#faf8ff] p-5">
              <h2 className="text-lg font-semibold text-[#1f1637]">
                What happens next?
              </h2>
              <div className="mt-3 space-y-2 text-sm text-[#6b6680]">
                <p>1. Save the course details and optional cover image.</p>
                <p>2. Add sections, lessons, and media.</p>
                <p>3. Create a quiz or assignments if needed.</p>
                <p>4. Publish when the course is ready.</p>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="submit"
                disabled={
                  loading || !form.title.trim() || !form.description.trim()
                }
                className="flex-1 rounded-full bg-[#6d28d9] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#5b21b6] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Creating..." : "Create Course"}
              </button>

              <button
                type="button"
                onClick={() => navigate("/teacher/courses")}
                disabled={loading}
                className="rounded-full border border-[#ddd6f3] px-5 py-3 text-sm font-semibold text-[#4f4864] transition hover:bg-[#f7f3ff] disabled:opacity-60"
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      </div>
    </TeacherLayout>
  );
};

export default CreateCourse;
