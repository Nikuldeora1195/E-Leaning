import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  deleteCourse,
  getMyCourses,
  togglePublishCourse,
} from "../../api/teacherCourseApi";
import toast from "react-hot-toast";
import TeacherLayout from "../../components/app/TeacherLayout";
import ConfirmModal from "../../components/ui/ConfirmModal";
import CourseArtwork from "../../components/ui/CourseArtwork";
import usePageTitle from "../../utils/usePageTitle";

const MyCourses = () => {
  usePageTitle("My Courses | LearnMax");

  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [busyId, setBusyId] = useState("");
  const [pendingDelete, setPendingDelete] = useState(null);

  const loadCourses = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await getMyCourses();
      setCourses(res.data || []);
    } catch (err) {
      const message = err.response?.data?.message || "Failed to load courses";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  const handleTogglePublish = async (course) => {
    setBusyId(course._id);
    const toastId = toast.loading(
      course.isPublished ? "Unpublishing..." : "Publishing..."
    );
    try {
      const res = await togglePublishCourse(course._id);
      setCourses((prev) =>
        prev.map((item) =>
          item._id === course._id
            ? { ...item, isPublished: res.data.isPublished }
            : item
        )
      );
      toast.success(res.data.message, { id: toastId });
    } catch (err) {
      toast.error(
        err.response?.data?.message || "Failed to update publish status",
        { id: toastId }
      );
    } finally {
      setBusyId("");
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setBusyId(pendingDelete._id);
    const toastId = toast.loading("Archiving course...");
    try {
      await deleteCourse(pendingDelete._id);
      setCourses((prev) =>
        prev.filter((item) => item._id !== pendingDelete._id)
      );
      toast.success("Course archived safely", { id: toastId });
      setPendingDelete(null);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to archive course", {
        id: toastId,
      });
    } finally {
      setBusyId("");
    }
  };

  const filteredCourses = courses.filter((course) => {
    if (filter === "published") return course.isPublished;
    if (filter === "draft") return !course.isPublished;
    return true;
  });

  const totalCourses = courses.length;
  const publishedCourses = courses.filter((course) => course.isPublished).length;
  const draftCourses = totalCourses - publishedCourses;

  return (
    <TeacherLayout title="">
      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-[#e7e0fb] border-t-[#6d28d9]"></div>
        </div>
      ) : (
        <div className="space-y-8">
          <section className="rounded-[28px] border border-[#ece8f7] bg-white px-6 py-8 shadow-sm sm:px-8">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="space-y-3">
                <span className="inline-flex rounded-full bg-[#f4f0ff] px-4 py-1 text-sm font-medium text-[#6d28d9]">
                  My Courses
                </span>
                <h1 className="text-3xl font-semibold text-[#1f1637] sm:text-4xl">
                  Manage your teaching content
                </h1>
                <p className="max-w-2xl text-base text-[#6b6680]">
                  Create, edit, publish, unpublish, and organize all your courses
                  from one place.
                </p>
              </div>

              <Link
                to="/teacher/courses/create"
                className="inline-flex rounded-full bg-[#6d28d9] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#5b21b6]"
              >
                Create Course
              </Link>
            </div>
          </section>

          {error && (
            <div className="flex flex-col gap-3 rounded-2xl border border-[#f8caca] bg-[#fff5f5] px-4 py-3 text-sm text-[#b42318] sm:flex-row sm:items-center sm:justify-between">
              <span className="font-medium">{error}</span>
              <button
                type="button"
                onClick={loadCourses}
                className="rounded-full border border-[#f2c5c5] bg-white px-4 py-1.5 text-xs font-semibold text-[#b42318] hover:bg-[#fff1f1]"
              >
                Retry
              </button>
            </div>
          )}

          <section className="grid gap-4 md:grid-cols-3">
            <div className="rounded-3xl border border-[#ece8f7] bg-white p-6 shadow-sm">
              <p className="text-sm font-medium text-[#7a7392]">Total Courses</p>
              <p className="mt-3 text-4xl font-semibold text-[#1f1637]">
                {totalCourses}
              </p>
            </div>
            <div className="rounded-3xl border border-[#ece8f7] bg-white p-6 shadow-sm">
              <p className="text-sm font-medium text-[#7a7392]">Published</p>
              <p className="mt-3 text-4xl font-semibold text-[#1f1637]">
                {publishedCourses}
              </p>
            </div>
            <div className="rounded-3xl border border-[#ece8f7] bg-white p-6 shadow-sm">
              <p className="text-sm font-medium text-[#7a7392]">Drafts</p>
              <p className="mt-3 text-4xl font-semibold text-[#1f1637]">
                {draftCourses}
              </p>
            </div>
          </section>

          <section className="flex flex-wrap gap-3">
            {[
              { key: "all", label: `All (${totalCourses})` },
              { key: "published", label: `Published (${publishedCourses})` },
              { key: "draft", label: `Drafts (${draftCourses})` },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={`rounded-full px-5 py-2.5 text-sm font-medium transition ${
                  filter === item.key
                    ? "bg-[#6d28d9] text-white"
                    : "border border-[#ddd6f3] bg-white text-[#4f4864] hover:bg-[#f7f3ff]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </section>

          {filteredCourses.length === 0 ? (
            <section className="rounded-[28px] border border-dashed border-[#ddd6f3] bg-white px-6 py-16 text-center shadow-sm">
              <h3 className="text-2xl font-semibold text-[#1f1637]">
                {filter === "all"
                  ? "No courses created yet"
                  : filter === "published"
                  ? "No published courses yet"
                  : "No draft courses yet"}
              </h3>
              <p className="mt-2 text-sm text-[#6b6680]">
                Create a course to start building your teaching space.
              </p>
              <Link
                to="/teacher/courses/create"
                className="mt-5 inline-flex rounded-full bg-[#6d28d9] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#5b21b6]"
              >
                Create Course
              </Link>
            </section>
          ) : (
            <section className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {filteredCourses.map((course) => (
                <article
                  key={course._id}
                  className="flex flex-col overflow-hidden rounded-[28px] border border-[#ece8f7] bg-white shadow-sm"
                >
                  <CourseArtwork
                    title={course.title}
                    thumbnailUrl={course.thumbnailUrl}
                    category={course.category}
                    className="h-36"
                  />
                  <div className="border-b border-[#f1edfb] bg-[#faf8ff] p-6">
                    <span
                      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                        course.isPublished
                          ? "bg-[#e8fbef] text-[#18794e]"
                          : "bg-[#f4f0ff] text-[#6d28d9]"
                      }`}
                    >
                      {course.isPublished ? "Published" : "Draft"}
                    </span>
                    <h3 className="mt-3 text-xl font-semibold text-[#1f1637]">
                      {course.title}
                    </h3>
                    <p className="mt-3 line-clamp-3 text-sm leading-6 text-[#6b6680]">
                      {course.description}
                    </p>
                  </div>

                  <div className="mt-auto space-y-2.5 p-6">
                    <Link
                      to={`/courses/${course._id}/content`}
                      className="block rounded-full bg-[#6d28d9] px-5 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-[#5b21b6]"
                    >
                      Manage Content
                    </Link>

                    <div className="grid grid-cols-2 gap-2">
                      <Link
                        to={`/courses/${course._id}`}
                        className="rounded-full border border-[#d9cff6] px-4 py-2.5 text-center text-sm font-semibold text-[#6d28d9] transition hover:bg-[#f7f3ff]"
                      >
                        Preview
                      </Link>
                      <Link
                        to={`/teacher/courses/${course._id}/edit`}
                        className="rounded-full border border-[#d9cff6] px-4 py-2.5 text-center text-sm font-semibold text-[#6d28d9] transition hover:bg-[#f7f3ff]"
                      >
                        Edit
                      </Link>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <Link
                        to={`/teacher/course/${course._id}/quiz/create`}
                        className="rounded-full border border-[#d9cff6] px-4 py-2.5 text-center text-sm font-semibold text-[#6d28d9] transition hover:bg-[#f7f3ff]"
                      >
                        Manage Quiz
                      </Link>
                      <Link
                        to={`/teacher/course/${course._id}/assignments`}
                        className="rounded-full border border-[#d9cff6] px-4 py-2.5 text-center text-sm font-semibold text-[#6d28d9] transition hover:bg-[#f7f3ff]"
                      >
                        Assignments
                      </Link>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleTogglePublish(course)}
                      disabled={busyId === course._id}
                      className={`w-full rounded-full px-5 py-2.5 text-sm font-semibold transition disabled:opacity-60 ${
                        course.isPublished
                          ? "border border-[#f3d19e] bg-[#fffaf0] text-[#b54708] hover:bg-[#fef3c7]"
                          : "border border-[#cde8d7] bg-[#f4fcf6] text-[#18794e] hover:bg-[#e8fbef]"
                      }`}
                    >
                      {course.isPublished
                        ? "Unpublish Course"
                        : "Publish Course"}
                    </button>

                    <button
                      type="button"
                      onClick={() => setPendingDelete(course)}
                      disabled={busyId === course._id}
                      className="w-full rounded-full border border-[#f2c5c5] px-5 py-2.5 text-sm font-semibold text-[#b42318] transition hover:bg-[#fff5f5] disabled:opacity-60"
                    >
                      Archive Course
                    </button>
                  </div>
                </article>
              ))}
            </section>
          )}
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Archive this course?"
        message={
          pendingDelete
            ? `"${pendingDelete.title}" will be archived and hidden from students. Existing enrollments and issued certificates remain safely preserved.`
            : ""
        }
        confirmLabel="Archive Course"
        variant="danger"
        busy={Boolean(pendingDelete && busyId === pendingDelete._id)}
        onCancel={() => setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </TeacherLayout>
  );
};

export default MyCourses;
