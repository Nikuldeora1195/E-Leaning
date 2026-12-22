import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import PublicNavbar from "../../components/common/PublicNavbar";
import CourseArtwork from "../../components/ui/CourseArtwork";
import Pagination from "../../components/ui/Pagination";
import {
  EmptyState,
  ErrorBanner,
  LoadingSpinner,
} from "../../components/ui/StateBlocks";
import { BookIcon, SearchIcon, StarIcon } from "../../components/ui/Icons";
import { getPublicCourses } from "../../api/publicApi";
import { getErrorMessage } from "../../api/axiosInstance";
import { APP_CONFIG } from "../../config/brand";
import { COURSE_CATEGORIES } from "../../config/categories";
import useDebouncedValue from "../../utils/useDebouncedValue";
import usePageTitle from "../../utils/usePageTitle";

const PublicCourseCatalog = () => {
  usePageTitle(`Explore Courses | ${APP_CONFIG.name}`);
  const requestSeqRef = useRef(0);

  const [courses, setCourses] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebouncedValue(search, 300);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, category, sort]);

  const loadCourses = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    try {
      setLoading(true);
      setError("");

      const params = {
        page,
        limit: APP_CONFIG.pagination.publicCourses,
        sort,
      };
      if (debouncedSearch.trim()) {
        params.search = debouncedSearch.trim();
      }
      if (category !== "all") {
        params.category = category;
      }

      const res = await getPublicCourses(params);
      if (seq !== requestSeqRef.current) return;

      setCourses(res.data?.data || []);
      setPagination(res.data?.pagination || null);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(getErrorMessage(err, "Failed to load course catalog."));
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [page, category, sort, debouncedSearch]);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  return (
    <div className="min-h-screen bg-[#f8f7fb]">
      <PublicNavbar />

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
        <section className="lmx-card p-6 sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-2">
              <span className="inline-flex rounded-full bg-[#f3effe] px-3 py-1 text-xs font-semibold text-[#5b21b6]">
                Public Catalog
              </span>
              <h1 className="text-3xl font-semibold text-[#1b1433] sm:text-4xl">
                Explore published courses
              </h1>
              <p className="max-w-2xl text-sm leading-6 text-[#6e6785] sm:text-base">
                Browse course overviews and curriculum outlines before creating
                an account to enroll.
              </p>
            </div>

            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap lg:flex-nowrap">
              <div className="relative flex-1 sm:w-64">
                <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6e6785]" />
                <input
                  type="text"
                  aria-label="Search published courses"
                  placeholder="Search courses..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="lmx-input pl-10"
                />
              </div>

              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                aria-label="Filter by category"
                className="lmx-input sm:w-52"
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
                className="lmx-input sm:w-40"
              >
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
                <option value="title_asc">Title A–Z</option>
                <option value="title_desc">Title Z–A</option>
              </select>
            </div>
          </div>
        </section>

        <ErrorBanner message={error} onRetry={loadCourses} />

        {loading ? (
          <LoadingSpinner />
        ) : courses.length === 0 ? (
          <EmptyState
            title="No courses matched your search"
            description="Try a different keyword or check back later for newly published courses."
            action={
              search || category !== "all" ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setCategory("all");
                  }}
                  className="lmx-btn-secondary"
                >
                  Clear Filters
                </button>
              ) : null
            }
          />
        ) : (
          <section className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {courses.map((course) => (
              <article
                key={course._id}
                className="lmx-card flex flex-col overflow-hidden transition hover:border-[#d5cce9] hover:shadow-md"
              >
                <Link to={`/catalog/${course._id}`}>
                  <CourseArtwork
                    title={course.title}
                    thumbnailUrl={course.thumbnailUrl}
                    category={course.category}
                    className="h-44"
                  />
                </Link>

                <div className="flex flex-1 flex-col p-6">
                  <Link
                    to={`/catalog/${course._id}`}
                    className="break-words text-lg font-semibold text-[#1b1433] transition hover:text-[#6d28d9]"
                  >
                    {course.title}
                  </Link>
                  <p className="mt-2 line-clamp-3 text-sm leading-6 text-[#6e6785]">
                    {course.description}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#6e6785]">
                    <span className="inline-flex items-center gap-1.5">
                      <BookIcon className="h-3.5 w-3.5 text-[#6d28d9]" />
                      {course.sectionCount}{" "}
                      {course.sectionCount === 1 ? "section" : "sections"} •{" "}
                      {course.lessonCount}{" "}
                      {course.lessonCount === 1 ? "lesson" : "lessons"}
                    </span>
                    {course.reviewCount > 0 && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#1b1433]">
                        <StarIcon className="h-3.5 w-3.5 text-[#d97706]" />
                        {course.averageRating} ({course.reviewCount})
                      </span>
                    )}
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-3 border-t border-[#f2eefb] pt-5">
                    <span className="truncate text-sm font-medium text-[#4a4263]">
                      {course.instructorName}
                    </span>
                    <Link
                      to={`/catalog/${course._id}`}
                      className="lmx-btn-secondary shrink-0 px-4 py-2 text-xs"
                    >
                      View Overview
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </section>
        )}

        <Pagination
          pagination={pagination}
          onPageChange={setPage}
          disabled={loading}
        />
      </main>
    </div>
  );
};

export default PublicCourseCatalog;
