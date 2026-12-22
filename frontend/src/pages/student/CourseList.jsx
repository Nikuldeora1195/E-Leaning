import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  getPublishedCourses,
  enrollCourse,
  getMyEnrollments,
} from "../../api/courseApi";
import { getErrorMessage } from "../../api/axiosInstance";
import StudentLayout from "../../components/app/StudentLayout";
import CourseArtwork from "../../components/ui/CourseArtwork";
import Pagination from "../../components/ui/Pagination";
import { EmptyState, ErrorBanner, LoadingSpinner } from "../../components/ui/StateBlocks";
import { APP_CONFIG } from "../../config/brand";
import { COURSE_CATEGORIES } from "../../config/categories";
import useDebouncedValue from "../../utils/useDebouncedValue";
import usePageTitle from "../../utils/usePageTitle";

const CourseList = () => {
  usePageTitle(`Browse Courses | ${APP_CONFIG.name}`);
  const navigate = useNavigate();
  const requestSeqRef = useRef(0);

  const [courses, setCourses] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [enrolledIds, setEnrolledIds] = useState(new Set());
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [enrollingId, setEnrollingId] = useState(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebouncedValue(search, 300);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, category, sort]);

  useEffect(() => {
    let active = true;
    getMyEnrollments()
      .then((res) => {
        if (!active) return;
        setEnrolledIds(
          new Set(
            (res.data || [])
              .filter((item) => item.course?._id)
              .map((item) => item.course._id)
          )
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const loadCourses = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    try {
      setLoading(true);
      setError("");

      const params = {
        page,
        limit: APP_CONFIG.pagination.courses,
        sort,
      };
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (category !== "all") params.category = category;

      const coursesRes = await getPublishedCourses(params);
      if (seq !== requestSeqRef.current) return;

      setCourses(coursesRes.data?.data || []);
      setPagination(coursesRes.data?.pagination || null);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(getErrorMessage(err, "Failed to load courses"));
    } finally {
      if (seq === requestSeqRef.current) setLoading(false);
    }
  }, [page, debouncedSearch, category, sort]);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  const handleEnroll = async (id) => {
    setEnrollingId(id);

    try {
      await enrollCourse(id);
      setEnrolledIds((prev) => new Set([...prev, id]));
      toast.success("Enrolled successfully");
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Enrollment failed. Please try again.")
      );
    } finally {
      setEnrollingId(null);
    }
  };

  return (
    <StudentLayout title="">
      <div className="space-y-8">
        <section className="rounded-[28px] border border-[#ece8f7] bg-white px-6 py-8 shadow-sm sm:px-8">
          <div className="space-y-3">
            <span className="inline-flex rounded-full bg-[#f4f0ff] px-4 py-1 text-sm font-medium text-[#6d28d9]">
              Browse Courses
            </span>
            <h1 className="text-3xl font-semibold text-[#1f1637] sm:text-4xl">
              Explore your next course
            </h1>
            <p className="max-w-2xl text-base text-[#6b6680]">
              Discover published courses, inspect details and reviews, and
              enroll when you are ready to start learning.
            </p>
          </div>
        </section>

        <section className="rounded-[28px] border border-[#ece8f7] bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-2xl font-semibold text-[#1f1637]">
                Available Courses
              </h2>
              <p className="mt-1 text-sm text-[#6b6680]">
                {pagination?.total ?? courses.length}{" "}
                {(pagination?.total ?? courses.length) === 1
                  ? "course"
                  : "courses"}{" "}
                found
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                aria-label="Filter by category"
                className="rounded-2xl border border-[#ddd6f3] px-4 py-3 text-sm text-[#1f1637] outline-none transition focus:border-[#6d28d9]"
              >
                <option value="all">All Categories</option>
                {COURSE_CATEGORIES.map((item) => (
                  <option key={item.slug} value={item.slug}>
                    {item.label}
                  </option>
                ))}
              </select>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                aria-label="Sort courses"
                className="rounded-2xl border border-[#ddd6f3] px-4 py-3 text-sm text-[#1f1637] outline-none transition focus:border-[#6d28d9]"
              >
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
                <option value="title_asc">Title A–Z</option>
                <option value="title_desc">Title Z–A</option>
              </select>
              <input
                type="text"
                placeholder="Search courses"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-2xl border border-[#ddd6f3] px-4 py-3 text-sm text-[#1f1637] outline-none transition focus:border-[#6d28d9] sm:w-64"
              />
            </div>
          </div>
        </section>

        <ErrorBanner message={error} onRetry={loadCourses} />

        {loading ? (
          <LoadingSpinner />
        ) : courses.length === 0 ? (
          <EmptyState
            title="No courses found"
            description="Try searching with a different keyword."
          />
        ) : (
          <section className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {courses.map((course) => {
              const isEnrolled = enrolledIds.has(course._id);

              return (
                <article
                  key={course._id}
                  className="flex flex-col overflow-hidden rounded-[28px] border border-[#ece8f7] bg-white shadow-sm transition hover:border-[#d3c4f8] hover:shadow-md"
                >
                  <Link to={`/courses/${course._id}`}>
                    <CourseArtwork
                      title={course.title}
                      thumbnailUrl={course.thumbnailUrl}
                      category={course.category}
                      className="h-40"
                    />
                  </Link>
                  <div className="border-b border-[#f1edfb] bg-[#faf8ff] p-6">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#6d28d9]">
                        Published Course
                      </span>
                      {isEnrolled && (
                        <span className="inline-flex rounded-full bg-[#e8fbef] px-3 py-1 text-xs font-semibold text-[#18794e]">
                          Enrolled
                        </span>
                      )}
                    </div>
                    <Link
                      to={`/courses/${course._id}`}
                      className="mt-4 block text-xl font-semibold text-[#1f1637] hover:text-[#6d28d9]"
                    >
                      {course.title}
                    </Link>
                    <p className="mt-3 line-clamp-3 text-sm leading-6 text-[#6b6680]">
                      {course.description}
                    </p>
                  </div>

                  <div className="mt-auto space-y-4 p-6">
                    <div className="rounded-2xl bg-[#faf8ff] p-4">
                      <p className="text-xs uppercase tracking-wide text-[#8c84a3]">
                        Instructor
                      </p>
                      <p className="mt-1 font-medium text-[#1f1637]">
                        {course.createdBy?.name || "Instructor"}
                      </p>
                    </div>

                    <div className="space-y-2">
                      {isEnrolled ? (
                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/courses/${course._id}/content`)
                          }
                          className="w-full rounded-full bg-[#6d28d9] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#5b21b6]"
                        >
                          Continue Learning
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleEnroll(course._id)}
                          disabled={enrollingId === course._id}
                          className={`w-full rounded-full px-5 py-3 text-sm font-semibold text-white transition ${
                            enrollingId === course._id
                              ? "cursor-not-allowed bg-[#b9b2cb]"
                              : "bg-[#6d28d9] hover:bg-[#5b21b6]"
                          }`}
                        >
                          {enrollingId === course._id
                            ? "Enrolling..."
                            : "Enroll Now"}
                        </button>
                      )}
                      <Link
                        to={`/courses/${course._id}`}
                        className="block w-full rounded-full border border-[#d9cff6] px-5 py-2.5 text-center text-sm font-semibold text-[#6d28d9] transition hover:bg-[#f7f3ff]"
                      >
                        View Details & Reviews
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}

        <Pagination
          pagination={pagination}
          onPageChange={setPage}
          disabled={loading}
        />
      </div>
    </StudentLayout>
  );
};

export default CourseList;
