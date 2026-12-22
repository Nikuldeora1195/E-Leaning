import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import AdminLayout from "../../components/app/AdminLayout";
import ConfirmModal from "../../components/ui/ConfirmModal";
import {
  deleteAdminCourse,
  getAdminCourses,
  toggleAdminCoursePublish,
} from "../../api/adminApi";
import usePageTitle from "../../utils/usePageTitle";

const AdminCourses = () => {
  usePageTitle("Manage Courses | LearnMax");

  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState("");
  const [pendingAction, setPendingAction] = useState(null);

  const loadCourses = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await getAdminCourses();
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

  const filteredCourses = useMemo(() => {
    const query = search.toLowerCase();
    return courses.filter((course) => {
      const matchesFilter =
        filter === "all" ||
        (filter === "published" && course.isPublished) ||
        (filter === "draft" && !course.isPublished);

      const matchesSearch =
        course.title?.toLowerCase().includes(query) ||
        course.createdBy?.name?.toLowerCase().includes(query) ||
        course.createdBy?.email?.toLowerCase().includes(query);

      return matchesFilter && matchesSearch;
    });
  }, [courses, filter, search]);

  const stats = {
    total: courses.length,
    published: courses.filter((course) => course.isPublished).length,
    drafts: courses.filter((course) => !course.isPublished).length,
  };

  const filters = [
    { key: "all", label: `All (${stats.total})` },
    { key: "published", label: `Published (${stats.published})` },
    { key: "draft", label: `Drafts (${stats.drafts})` },
  ];

  const executePendingAction = async () => {
    if (!pendingAction) return;
    const { type, course } = pendingAction;
    setBusyId(course._id);

    const toastId = toast.loading(
      type === "delete"
        ? "Archiving course..."
        : course.isPublished
        ? "Unpublishing course..."
        : "Publishing course..."
    );

    try {
      if (type === "delete") {
        await deleteAdminCourse(course._id);
        setCourses((prev) => prev.filter((item) => item._id !== course._id));
        toast.success("Course archived safely", { id: toastId });
      } else {
        const res = await toggleAdminCoursePublish(
          course._id,
          !course.isPublished
        );
        setCourses((prev) =>
          prev.map((item) =>
            item._id === course._id
              ? { ...item, isPublished: res.data.course.isPublished }
              : item
          )
        );
        toast.success(res.data.message, { id: toastId });
      }
      setPendingAction(null);
    } catch (err) {
      toast.error(
        err.response?.data?.message || "Failed to update course",
        { id: toastId }
      );
    } finally {
      setBusyId("");
    }
  };

  return (
    <AdminLayout title="">
      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-[#e7e0fb] border-t-[#6d28d9]"></div>
        </div>
      ) : (
        <div className="space-y-8">
          <section className="rounded-[28px] border border-[#ece8f7] bg-white px-6 py-8 shadow-sm sm:px-8">
            <div className="space-y-3">
              <span className="inline-flex rounded-full bg-[#f4f0ff] px-4 py-1 text-sm font-medium text-[#6d28d9]">
                Admin Courses
              </span>
              <h1 className="text-3xl font-semibold text-[#1f1637] sm:text-4xl">
                Review and moderate courses
              </h1>
              <p className="max-w-2xl text-base text-[#6b6680]">
                Inspect course details and lessons, publish or unpublish courses,
                or safely archive unwanted content while preserving issued
                certificates.
              </p>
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
                {stats.total}
              </p>
            </div>
            <div className="rounded-3xl border border-[#ece8f7] bg-white p-6 shadow-sm">
              <p className="text-sm font-medium text-[#7a7392]">Published</p>
              <p className="mt-3 text-4xl font-semibold text-[#1f1637]">
                {stats.published}
              </p>
            </div>
            <div className="rounded-3xl border border-[#ece8f7] bg-white p-6 shadow-sm">
              <p className="text-sm font-medium text-[#7a7392]">Drafts</p>
              <p className="mt-3 text-4xl font-semibold text-[#1f1637]">
                {stats.drafts}
              </p>
            </div>
          </section>

          <section className="rounded-[28px] border border-[#ece8f7] bg-white p-6 shadow-sm">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-wrap gap-3">
                {filters.map((item) => (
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
              </div>

              <input
                type="text"
                placeholder="Search by course or teacher"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-2xl border border-[#ddd6f3] px-4 py-3 text-sm text-[#1f1637] outline-none transition focus:border-[#6d28d9] md:w-72"
              />
            </div>
          </section>

          {filteredCourses.length === 0 ? (
            <section className="rounded-[28px] border border-dashed border-[#ddd6f3] bg-white px-6 py-16 text-center shadow-sm">
              <h2 className="text-2xl font-semibold text-[#1f1637]">
                No courses found
              </h2>
              <p className="mt-2 text-sm text-[#6b6680]">
                Try another filter or search term.
              </p>
            </section>
          ) : (
            <section className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {filteredCourses.map((course) => (
                <article
                  key={course._id}
                  className="flex flex-col rounded-[28px] border border-[#ece8f7] bg-white shadow-sm"
                >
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
                    <h2 className="mt-3 text-xl font-semibold text-[#1f1637]">
                      {course.title}
                    </h2>
                    <p className="mt-2 line-clamp-3 text-sm leading-6 text-[#6b6680]">
                      {course.description}
                    </p>
                  </div>

                  <div className="flex flex-1 flex-col justify-between space-y-4 p-6">
                    <div className="space-y-3">
                      <div className="rounded-[22px] bg-[#faf8ff] p-4">
                        <p className="text-xs uppercase tracking-wide text-[#8c84a3]">
                          Created By
                        </p>
                        <p className="mt-1 font-medium text-[#1f1637]">
                          {course.createdBy?.name || "Unknown"}
                        </p>
                        <p className="text-sm text-[#6b6680]">
                          {course.createdBy?.email || "No email"}
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-2xl bg-[#faf8ff] p-3">
                          <p className="text-lg font-semibold text-[#1f1637]">
                            {course.sectionCount ?? 0}
                          </p>
                          <p className="text-xs text-[#7a7392]">Sections</p>
                        </div>
                        <div className="rounded-2xl bg-[#faf8ff] p-3">
                          <p className="text-lg font-semibold text-[#1f1637]">
                            {course.lessonCount ?? 0}
                          </p>
                          <p className="text-xs text-[#7a7392]">Lessons</p>
                        </div>
                        <div className="rounded-2xl bg-[#faf8ff] p-3">
                          <p className="text-lg font-semibold text-[#1f1637]">
                            {course.enrollmentCount ?? 0}
                          </p>
                          <p className="text-xs text-[#7a7392]">Students</p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2 pt-2">
                      <div className="grid grid-cols-2 gap-2">
                        <Link
                          to={`/courses/${course._id}`}
                          className="rounded-full border border-[#d9cff6] px-4 py-2.5 text-center text-sm font-semibold text-[#6d28d9] transition hover:bg-[#f7f3ff]"
                        >
                          Details
                        </Link>
                        <Link
                          to={`/courses/${course._id}/content`}
                          className="rounded-full border border-[#d9cff6] px-4 py-2.5 text-center text-sm font-semibold text-[#6d28d9] transition hover:bg-[#f7f3ff]"
                        >
                          Inspect
                        </Link>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setPendingAction({ type: "publish", course })
                        }
                        disabled={busyId === course._id}
                        className={`w-full rounded-full px-5 py-2.5 text-sm font-semibold transition disabled:opacity-60 ${
                          course.isPublished
                            ? "border border-[#f3d19e] bg-[#fffaf0] text-[#b54708] hover:bg-[#fef3c7]"
                            : "border border-[#cde8d7] bg-[#f4fcf6] text-[#18794e] hover:bg-[#e8fbef]"
                        }`}
                      >
                        {course.isPublished ? "Unpublish" : "Publish"}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setPendingAction({ type: "delete", course })
                        }
                        disabled={busyId === course._id}
                        className="w-full rounded-full border border-[#f2c5c5] px-5 py-2.5 text-sm font-semibold text-[#b42318] transition hover:bg-[#fff5f5] disabled:opacity-60"
                      >
                        {busyId === course._id ? "Archiving..." : "Archive Course"}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </section>
          )}
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingAction)}
        title={
          pendingAction?.type === "delete"
            ? "Archive this course?"
            : pendingAction?.course?.isPublished
            ? "Unpublish this course?"
            : "Publish this course?"
        }
        message={
          pendingAction?.type === "delete"
            ? `"${pendingAction.course.title}" will be archived and hidden from catalogs and active dashboards. Historical enrollments and issued certificates remain safely preserved.`
            : pendingAction?.course?.isPublished
            ? `"${pendingAction.course.title}" will be hidden from the public course catalog and blocked from new enrollments.`
            : `"${pendingAction?.course?.title}" will become visible to students for enrollment.`
        }
        confirmLabel={
          pendingAction?.type === "delete"
            ? "Archive Course"
            : pendingAction?.course?.isPublished
            ? "Unpublish"
            : "Publish"
        }
        variant={pendingAction?.type === "delete" ? "danger" : "primary"}
        busy={Boolean(busyId)}
        onCancel={() => setPendingAction(null)}
        onConfirm={executePendingAction}
      />
    </AdminLayout>
  );
};

export default AdminCourses;
