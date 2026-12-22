import { useCallback, useEffect, useState, useContext } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { AuthContext } from "../../context/AuthContext";
import StudentLayout from "../../components/app/StudentLayout";
import TeacherLayout from "../../components/app/TeacherLayout";
import AdminLayout from "../../components/app/AdminLayout";
import toast from "react-hot-toast";
import { getCourseById, getCourseStudents } from "../../api/courseApi";
import { enrollInCourse, getMyEnrollments } from "../../api/enrollmentApi";
import { getCourseReviews, saveCourseReview } from "../../api/reviewApi";
import { getErrorMessage } from "../../api/axiosInstance";
import { APP_CONFIG } from "../../config/brand";
import CourseReviewsSection from "./CourseReviewsSection";
import usePageTitle from "../../utils/usePageTitle";

const CourseDetail = () => {
  usePageTitle("Course Details | LearnMax");
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);

  const [course, setCourse] = useState(null);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [enrollment, setEnrollment] = useState(null);
  const [enrolling, setEnrolling] = useState(false);
  const [savingReview, setSavingReview] = useState(false);
  const [reviewsData, setReviewsData] = useState({
    reviews: [],
    totalReviews: 0,
    averageRating: 0,
    pagination: null,
  });
  const [reviewPage, setReviewPage] = useState(1);
  const [reviewSort, setReviewSort] = useState("newest");
  const [reviewForm, setReviewForm] = useState({
    rating: 5,
    comment: "",
  });

  const userId = user?.id || user?._id;
  const enrolled = Boolean(enrollment);
  const canReview = Boolean(enrollment?.isCompleted);
  const isOwnerTeacher =
    user?.role === "teacher" &&
    course?.createdBy?._id &&
    course.createdBy._id === userId;

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [courseRes, reviewsRes] = await Promise.all([
        getCourseById(id),
        getCourseReviews(id, {
          page: reviewPage,
          limit: APP_CONFIG.pagination.reviews,
          sort: reviewSort,
        }),
      ]);

      setCourse(courseRes.data);
      setReviewsData(reviewsRes.data);

      if (user?.role === "student") {
        const enrollRes = await getMyEnrollments();
        const currentEnrollment = (enrollRes.data || []).find(
          (item) => item.course && item.course._id === id
        );
        setEnrollment(currentEnrollment || null);

        const myReview = (reviewsRes.data?.reviews || []).find(
          (review) => review.student?._id === userId
        );

        if (myReview) {
          setReviewForm({
            rating: myReview.rating,
            comment: myReview.comment || "",
          });
        }
      }

      if (
        user?.role === "admin" ||
        (user?.role === "teacher" && courseRes.data?.createdBy?._id === userId)
      ) {
        const studentRes = await getCourseStudents(id).catch(() => ({
          data: [],
        }));
        setStudents(studentRes.data || []);
      }
    } catch (err) {
      setCourse(null);
      setError(
        getErrorMessage(err, "Course could not be loaded or is not available.")
      );
    } finally {
      setLoading(false);
    }
  }, [id, user?.role, userId, reviewPage, reviewSort]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleEnroll = async () => {
    setEnrolling(true);
    const toastId = toast.loading("Enrolling...");

    try {
      const res = await enrollInCourse(id);
      setEnrollment(res.data);
      toast.success("Enrolled successfully", { id: toastId });
    } catch (err) {
      toast.error(
        err.response?.data?.message || "Enrollment failed. Please try again.",
        { id: toastId }
      );
    } finally {
      setEnrolling(false);
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    setSavingReview(true);
    const toastId = toast.loading("Saving review...");

    try {
      await saveCourseReview(id, reviewForm);
      const refreshed = await getCourseReviews(id, {
        page: 1,
        limit: APP_CONFIG.pagination.reviews,
        sort: reviewSort,
      });
      setReviewPage(1);
      setReviewsData(refreshed.data);

      toast.success("Review saved successfully", { id: toastId });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save review", {
        id: toastId,
      });
    } finally {
      setSavingReview(false);
    }
  };

  const Layout =
    user?.role === "admin"
      ? AdminLayout
      : user?.role === "teacher"
      ? TeacherLayout
      : StudentLayout;

  return (
    <Layout title="">
      {loading && (
        <div className="flex h-64 items-center justify-center">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-[#e7e0fb] border-t-[#6d28d9]"></div>
        </div>
      )}

      {!loading && error && (
        <div className="mx-auto max-w-2xl rounded-[28px] border border-[#f5d0d0] bg-white p-10 text-center shadow-sm">
          <span className="inline-flex rounded-full bg-[#fff1f1] px-4 py-1 text-sm font-medium text-[#b42318]">
            Unavailable
          </span>
          <h1 className="mt-4 text-2xl font-semibold text-[#1f1637]">
            Course Not Found
          </h1>
          <p className="mt-2 text-sm text-[#6b6680]">{error}</p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              type="button"
              onClick={loadData}
              className="rounded-full border border-[#d9cff6] px-5 py-2.5 text-sm font-semibold text-[#6d28d9] hover:bg-[#f7f3ff]"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="rounded-full bg-[#6d28d9] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5b21b6]"
            >
              Go Back
            </button>
          </div>
        </div>
      )}

      {!loading && course && (
        <div className="max-w-5xl space-y-8">
          <section className="rounded-[28px] border border-[#ece8f7] bg-white px-6 py-8 shadow-sm sm:px-8">
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex rounded-full bg-[#f4f0ff] px-4 py-1 text-sm font-medium text-[#6d28d9]">
                    {course.categoryLabel || "Course Details"}
                  </span>
                  {(user?.role === "admin" || isOwnerTeacher) && (
                    <span
                      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                        course.isPublished
                          ? "bg-[#e8fbef] text-[#18794e]"
                          : "bg-[#fff4e8] text-[#b54708]"
                      }`}
                    >
                      {course.isPublished ? "Published" : "Draft"}
                    </span>
                  )}
                </div>
                <h1 className="text-3xl font-semibold text-[#1f1637]">
                  {course.title}
                </h1>
                <p className="text-base leading-7 text-[#6b6680]">
                  {course.description}
                </p>
                <div className="flex flex-wrap gap-3 text-sm text-[#7a7392]">
                  <span>
                    Instructor: {course.createdBy?.name || "Instructor"}
                    {course.createdBy?.email
                      ? ` (${course.createdBy.email})`
                      : ""}
                  </span>
                  <span>•</span>
                  <span>
                    {reviewsData.averageRating} / 5 rating from{" "}
                    {reviewsData.totalReviews} review
                    {reviewsData.totalReviews === 1 ? "" : "s"}
                  </span>
                </div>
              </div>

              {(user?.role === "admin" || isOwnerTeacher) && (
                <div className="flex flex-wrap gap-2">
                  <Link
                    to={`/courses/${course._id}/content`}
                    className="rounded-full bg-[#6d28d9] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5b21b6]"
                  >
                    {user?.role === "admin"
                      ? "Inspect Content"
                      : "Manage Content"}
                  </Link>
                    {isOwnerTeacher && (
                      <>
                        <Link
                          to={`/teacher/course/${course._id}/assignments`}
                          className="rounded-full border border-[#d9cff6] px-5 py-2.5 text-sm font-semibold text-[#6d28d9] hover:bg-[#f7f3ff]"
                        >
                          Assignments
                        </Link>
                        <Link
                          to={`/teacher/courses/${course._id}/edit`}
                          className="rounded-full border border-[#d9cff6] px-5 py-2.5 text-sm font-semibold text-[#6d28d9] hover:bg-[#f7f3ff]"
                        >
                          Edit Course
                        </Link>
                      </>
                    )}
                    {user?.role === "admin" && (
                      <Link
                        to={`/admin/course/${course._id}/assignments`}
                        className="rounded-full border border-[#d9cff6] px-5 py-2.5 text-sm font-semibold text-[#6d28d9] hover:bg-[#f7f3ff]"
                      >
                        Assignments
                      </Link>
                    )}
                </div>
              )}
            </div>
          </section>

          {user?.role === "student" && (
            <section className="rounded-[28px] border border-[#ece8f7] bg-white p-6 shadow-sm">
              <h2 className="text-2xl font-semibold text-[#1f1637]">
                Your Learning
              </h2>

              {!enrolled ? (
                <div className="mt-5 space-y-4">
                  <p className="text-sm text-[#6b6680]">
                    You are not enrolled in this course yet.
                  </p>
                  <button
                    type="button"
                    onClick={handleEnroll}
                    disabled={enrolling}
                    className={`rounded-full px-5 py-3 text-sm font-semibold text-white transition ${
                      enrolling
                        ? "cursor-not-allowed bg-[#b9b2cb]"
                        : "bg-[#6d28d9] hover:bg-[#5b21b6]"
                    }`}
                  >
                    {enrolling ? "Enrolling..." : "Enroll in Course"}
                  </button>
                </div>
              ) : (
                <div className="mt-5 space-y-4">
                  <div className="rounded-2xl border border-[#d8f0df] bg-[#f4fcf6] px-4 py-3 text-sm font-medium text-[#18794e]">
                    You are enrolled in this course ({enrollment.progress || 0}%
                    complete).
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => navigate(`/courses/${id}/content`)}
                      className="rounded-full bg-[#6d28d9] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#5b21b6]"
                    >
                      {enrollment.isCompleted
                        ? "Review Lessons"
                        : "Continue Learning"}
                    </button>
                    <Link
                      to={`/courses/${id}/assignments`}
                      className="rounded-full border border-[#d9cff6] px-5 py-3 text-sm font-semibold text-[#6d28d9] transition hover:bg-[#f7f3ff]"
                    >
                      Assignments
                    </Link>
                    {enrollment.isCompleted && (
                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/certificate/enrollment/${enrollment._id}`)
                        }
                        className="rounded-full border border-[#b7e0c3] bg-[#f4fcf6] px-5 py-3 text-sm font-semibold text-[#18794e] transition hover:bg-[#e8fbef]"
                      >
                        View Certificate
                      </button>
                    )}
                    {!canReview && (
                      <span className="inline-flex items-center rounded-full bg-[#faf8ff] px-4 py-3 text-sm text-[#6b6680]">
                        Finish all lessons to unlock reviews & certificate.
                      </span>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {(user?.role === "admin" || isOwnerTeacher) && (
            <section className="rounded-[28px] border border-[#ece8f7] bg-white p-6 shadow-sm">
              <h2 className="text-2xl font-semibold text-[#1f1637]">
                Enrolled Students ({students.length})
              </h2>

              {students.length === 0 ? (
                <p className="mt-4 text-sm text-[#6b6680]">
                  No students enrolled yet.
                </p>
              ) : (
                <div className="mt-5 space-y-3">
                  {students.map((item) => (
                    <div
                      key={item._id}
                      className="flex flex-col gap-2 rounded-2xl bg-[#faf8ff] p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="font-medium text-[#1f1637]">
                          {item.student?.name || "Student"}
                        </p>
                        <p className="mt-1 text-sm text-[#6b6680]">
                          {item.student?.email}
                        </p>
                      </div>
                      <span className="text-sm font-semibold text-[#6d28d9]">
                        {item.progress || 0}% complete
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          <CourseReviewsSection
            user={user}
            reviewsData={reviewsData}
            reviewForm={reviewForm}
            setReviewForm={setReviewForm}
            canReview={canReview}
            savingReview={savingReview}
            onSubmitReview={handleReviewSubmit}
            reviewSort={reviewSort}
            onSortChange={(nextSort) => {
              setReviewSort(nextSort);
              setReviewPage(1);
            }}
            onPageChange={setReviewPage}
          />
        </div>
      )}
    </Layout>
  );
};

export default CourseDetail;
