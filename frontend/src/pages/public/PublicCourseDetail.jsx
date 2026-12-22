import { useCallback, useContext, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import PublicNavbar from "../../components/common/PublicNavbar";
import CourseArtwork from "../../components/ui/CourseArtwork";
import { ErrorBanner, LoadingSpinner } from "../../components/ui/StateBlocks";
import {
  ArrowLeftIcon,
  AwardIcon,
  BookIcon,
  ClipboardCheckIcon,
  LockIcon,
  StarIcon,
} from "../../components/ui/Icons";
import { AuthContext } from "../../context/AuthContext";
import { getPublicCourseById } from "../../api/publicApi";
import { getErrorMessage } from "../../api/axiosInstance";
import { APP_CONFIG } from "../../config/brand";
import usePageTitle from "../../utils/usePageTitle";

const PublicCourseDetail = () => {
  const { id } = useParams();
  const { user } = useContext(AuthContext);

  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  usePageTitle(
    course?.title ? `${course.title} | ${APP_CONFIG.name}` : `Course | ${APP_CONFIG.name}`
  );

  const loadCourse = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await getPublicCourseById(id);
      setCourse(res.data);
    } catch (err) {
      setCourse(null);
      setError(getErrorMessage(err, "Course overview is not available."));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadCourse();
  }, [loadCourse]);

  return (
    <div className="min-h-screen bg-[#f8f7fb]">
      <PublicNavbar />

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
        <Link
          to="/catalog"
          className="inline-flex items-center gap-2 text-sm font-medium text-[#6e6785] hover:text-[#6d28d9]"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          Back to Catalog
        </Link>

        {loading && <LoadingSpinner />}

        {!loading && error && (
          <ErrorBanner message={error} onRetry={loadCourse} />
        )}

        {!loading && course && (
          <div className="grid gap-8 lg:grid-cols-[1.5fr_0.85fr]">
            <div className="space-y-8">
              <section className="lmx-card overflow-hidden">
                <CourseArtwork
                  title={course.title}
                  thumbnailUrl={course.thumbnailUrl}
                  category={course.category}
                  className="h-48"
                />
                <div className="space-y-4 p-6 sm:p-8">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#6e6785]">
                    <span className="rounded-full bg-[#f3effe] px-3 py-1 font-semibold text-[#5b21b6]">
                      {course.categoryLabel || "Published Course"}
                    </span>
                    <span>Instructor: {course.instructorName}</span>
                    {course.totalReviews > 0 && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#1b1433]">
                        <StarIcon className="h-3.5 w-3.5 text-[#d97706]" />
                        {course.averageRating} / 5 ({course.totalReviews})
                      </span>
                    )}
                  </div>

                  <h1 className="break-words text-3xl font-semibold text-[#1b1433]">
                    {course.title}
                  </h1>
                  <p className="whitespace-pre-line text-sm leading-7 text-[#4a4263] sm:text-base">
                    {course.description}
                  </p>
                </div>
              </section>

              {/* Curriculum Outline (Titles only — protected content never exposed) */}
              <section className="lmx-card p-6 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xl font-semibold text-[#1b1433]">
                    Curriculum Preview
                  </h2>
                  <span className="text-sm text-[#6e6785]">
                    {course.sectionCount} sections • {course.lessonCount} lessons
                  </span>
                </div>

                {course.curriculum.length === 0 ? (
                  <p className="mt-4 text-sm text-[#6e6785]">
                    Curriculum outline will appear here soon.
                  </p>
                ) : (
                  <div className="mt-5 space-y-4">
                    {course.curriculum.map((section, sectionIndex) => (
                      <div
                        key={section._id}
                        className="overflow-hidden rounded-2xl border border-[#e9e4f5]"
                      >
                        <div className="flex items-center justify-between bg-[#faf8ff] px-5 py-3.5">
                          <p className="min-w-0 truncate text-sm font-semibold text-[#1b1433]">
                            {sectionIndex + 1}. {section.title}
                          </p>
                          <span className="shrink-0 text-xs text-[#6e6785]">
                            {section.lessons.length}{" "}
                            {section.lessons.length === 1
                              ? "lesson"
                              : "lessons"}
                          </span>
                        </div>
                        {section.lessons.length > 0 && (
                          <ul className="divide-y divide-[#f2eefb] bg-white">
                            {section.lessons.map((lesson) => (
                              <li
                                key={lesson._id}
                                className="flex items-center justify-between gap-3 px-5 py-3 text-sm text-[#4a4263]"
                              >
                                <span className="min-w-0 truncate">
                                  {lesson.title}
                                </span>
                                <LockIcon className="h-4 w-4 shrink-0 text-[#9c94b4]" />
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {course.recentReviews.length > 0 && (
                <section className="lmx-card p-6 sm:p-8">
                  <h2 className="text-xl font-semibold text-[#1b1433]">
                    Student Reviews
                  </h2>
                  <div className="mt-5 space-y-4">
                    {course.recentReviews.map((review) => (
                      <div
                        key={review._id}
                        className="rounded-2xl border border-[#e9e4f5] bg-[#faf8ff] p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-[#1b1433]">
                            {review.studentName}
                          </p>
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b1433]">
                            <StarIcon className="h-3.5 w-3.5 text-[#d97706]" />
                            {review.rating} / 5
                          </span>
                        </div>
                        {review.comment && (
                          <p className="mt-2 text-sm text-[#4a4263]">
                            {review.comment}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* Enrollment CTA Sidebar */}
            <aside className="space-y-6">
              <div className="lmx-card sticky top-24 space-y-5 p-6">
                <h2 className="text-lg font-semibold text-[#1b1433]">
                  Start this course
                </h2>

                <div className="space-y-3 text-sm text-[#4a4263]">
                  <div className="flex items-center gap-3">
                    <BookIcon className="h-4 w-4 text-[#6d28d9]" />
                    <span>
                      {course.lessonCount} structured{" "}
                      {course.lessonCount === 1 ? "lesson" : "lessons"}
                    </span>
                  </div>
                  {course.hasQuiz && (
                    <div className="flex items-center gap-3">
                      <ClipboardCheckIcon className="h-4 w-4 text-[#6d28d9]" />
                      <span>Includes assessment quiz</span>
                    </div>
                  )}
                  <div className="flex items-center gap-3">
                    <AwardIcon className="h-4 w-4 text-[#6d28d9]" />
                    <span>Verifiable completion certificate</span>
                  </div>
                </div>

                <div className="space-y-2.5 pt-2">
                  {user ? (
                    <Link
                      to={`/courses/${course._id}`}
                      className="lmx-btn-primary w-full"
                    >
                      {user.role === "student"
                        ? "Open Course to Enroll"
                        : "Open Course Workspace"}
                    </Link>
                  ) : (
                    <>
                      <Link to="/login" className="lmx-btn-primary w-full">
                        Sign In to Enroll
                      </Link>
                      <Link to="/register" className="lmx-btn-secondary w-full">
                        Create Free Account
                      </Link>
                    </>
                  )}
                </div>

                <p className="text-xs text-[#6e6785]">
                  Lesson notes, video media, and quizzes are available after
                  enrolling with an active student account.
                </p>
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
};

export default PublicCourseDetail;
