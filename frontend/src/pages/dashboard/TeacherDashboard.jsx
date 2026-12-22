import { useCallback, useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AuthContext } from "../../context/AuthContext";
import usePageTitle from "../../utils/usePageTitle";
import { getMyCourses, getTeacherAnalytics } from "../../api/courseApi";
import { getErrorMessage } from "../../api/axiosInstance";
import TeacherLayout from "../../components/app/TeacherLayout";
import PageHeader from "../../components/ui/PageHeader";
import StatCard from "../../components/ui/StatCard";
import Badge from "../../components/ui/Badge";
import {
  EmptyState,
  ErrorBanner,
  LoadingSpinner,
} from "../../components/ui/StateBlocks";
import {
  BookIcon,
  ChartBarIcon,
  CheckCircleIcon,
  MegaphoneIcon,
  PlusIcon,
  StarIcon,
  UsersIcon,
} from "../../components/ui/Icons";
import { APP_CONFIG } from "../../config/brand";

const TeacherDashboard = () => {
  usePageTitle(`Instructor Dashboard | ${APP_CONFIG.name}`);

  const { user } = useContext(AuthContext);
  const [stats, setStats] = useState({
    totalCourses: 0,
    publishedCourses: 0,
    draftCourses: 0,
    totalStudents: 0,
    completedEnrollments: 0,
    averageProgress: 0,
    averageRating: 0,
  });
  const [recentCourses, setRecentCourses] = useState([]);
  const [topCourses, setTopCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboardData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [analyticsRes, coursesRes] = await Promise.all([
        getTeacherAnalytics(),
        getMyCourses(),
      ]);

      setStats(analyticsRes.data);
      setTopCourses(analyticsRes.data.topCourses || []);
      setRecentCourses((coursesRes.data || []).slice(0, 4));
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load instructor dashboard."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  return (
    <TeacherLayout title="">
      <div className="space-y-6">
        <PageHeader
          badge="Instructor Workspace"
          title={`Welcome back, ${user?.name || "Instructor"}`}
          subtitle="Monitor course performance, manage lessons and quizzes, and keep learners updated."
          actions={
            <>
              <Link
                to="/teacher/announcements/create"
                className="lmx-btn-secondary"
              >
                <MegaphoneIcon className="h-4 w-4" />
                Post Update
              </Link>
              <Link to="/teacher/courses/create" className="lmx-btn-primary">
                <PlusIcon className="h-4 w-4" />
                Create Course
              </Link>
            </>
          }
        />

        <ErrorBanner message={error} onRetry={loadDashboardData} />

        {loading ? (
          <LoadingSpinner />
        ) : (
          <>
            <section className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              <StatCard
                label="Total Courses"
                value={stats.totalCourses}
                note={`${stats.publishedCourses} published • ${stats.draftCourses} drafts`}
                icon={<BookIcon className="h-4 w-4" />}
              />
              <StatCard
                label="Enrollments"
                value={stats.totalStudents}
                note={`${stats.averageProgress}% average progress`}
                icon={<UsersIcon className="h-4 w-4" />}
              />
              <StatCard
                label="Completions"
                value={stats.completedEnrollments}
                note="Students finished"
                icon={<CheckCircleIcon className="h-4 w-4" />}
              />
              <StatCard
                label="Avg Rating"
                value={stats.averageRating > 0 ? `${stats.averageRating} / 5` : "—"}
                note="From verified completions"
                icon={<StarIcon className="h-4 w-4" />}
              />
            </section>

            <section className="grid gap-6 lg:grid-cols-[1.3fr_0.9fr]">
              <div className="space-y-6">
                <div className="lmx-card p-6">
                  <div className="mb-5 flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-semibold text-[#1b1433]">
                        Recent Courses
                      </h2>
                      <p className="mt-0.5 text-sm text-[#6e6785]">
                        Quick access to your latest courses.
                      </p>
                    </div>
                    <Link
                      to="/teacher/courses"
                      className="text-sm font-semibold text-[#6d28d9] hover:underline"
                    >
                      Manage all
                    </Link>
                  </div>

                  {recentCourses.length === 0 ? (
                    <EmptyState
                      title="No courses yet"
                      description="Create your first course to start adding sections, lessons, and quizzes."
                      action={
                        <Link
                          to="/teacher/courses/create"
                          className="lmx-btn-primary"
                        >
                          Create Course
                        </Link>
                      }
                    />
                  ) : (
                    <div className="space-y-3">
                      {recentCourses.map((course) => (
                        <div
                          key={course._id}
                          className="flex flex-col gap-3 rounded-2xl border border-[#e9e4f5] bg-[#faf8ff] p-4 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="truncate text-base font-semibold text-[#1b1433]">
                                {course.title}
                              </h3>
                              <Badge
                                tone={course.isPublished ? "success" : "primary"}
                              >
                                {course.isPublished ? "Published" : "Draft"}
                              </Badge>
                            </div>
                            <p className="mt-1 line-clamp-1 text-xs text-[#6e6785]">
                              {course.description}
                            </p>
                          </div>

                          <div className="flex shrink-0 flex-wrap gap-2">
                            <Link
                              to={`/courses/${course._id}/content`}
                              className="lmx-btn-secondary px-3.5 py-2 text-xs"
                            >
                              Content
                            </Link>
                            <Link
                              to={`/teacher/courses/${course._id}/edit`}
                              className="lmx-btn-secondary px-3.5 py-2 text-xs"
                            >
                              Edit
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lmx-card p-6">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <h2 className="text-xl font-semibold text-[#1b1433]">
                      Top Course Performance
                    </h2>
                    <ChartBarIcon className="h-5 w-5 text-[#6d28d9]" />
                  </div>

                  {topCourses.length === 0 ? (
                    <p className="text-sm text-[#6e6785]">
                      Analytics will appear once students enroll in your
                      courses.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[480px] text-left text-sm">
                        <thead className="border-b border-[#e9e4f5] text-xs font-semibold uppercase tracking-wide text-[#6e6785]">
                          <tr>
                            <th className="py-3 pr-4">Course</th>
                            <th className="py-3 pr-4">Enrollments</th>
                            <th className="py-3 pr-4">Avg Progress</th>
                            <th className="py-3">Rating</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#f2eefb]">
                          {topCourses.map((course) => (
                            <tr key={course._id}>
                              <td className="py-3 pr-4 font-medium text-[#1b1433]">
                                <Link
                                  to={`/courses/${course._id}`}
                                  className="hover:text-[#6d28d9]"
                                >
                                  {course.title}
                                </Link>
                              </td>
                              <td className="py-3 pr-4 text-[#4a4263]">
                                {course.enrollments}
                              </td>
                              <td className="py-3 pr-4 text-[#4a4263]">
                                {course.averageProgress}%
                              </td>
                              <td className="py-3 text-[#4a4263]">
                                {course.averageRating > 0
                                  ? `${course.averageRating} / 5`
                                  : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              <div className="lmx-card p-6">
                <h2 className="text-xl font-semibold text-[#1b1433]">
                  Quick Actions
                </h2>
                <div className="mt-4 space-y-3">
                  {[
                    {
                      title: "Create Course",
                      desc: "Start a new course draft and structure modules.",
                      to: "/teacher/courses/create",
                    },
                    {
                      title: "Manage Courses",
                      desc: "Edit details, reorder lessons, publish or archive.",
                      to: "/teacher/courses",
                    },
                    {
                      title: "View Students",
                      desc: "Search and track learner progress across courses.",
                      to: "/teacher/students",
                    },
                    {
                      title: "Post Announcement",
                      desc: "Share updates with enrolled students or everyone.",
                      to: "/teacher/announcements/create",
                    },
                  ].map((action) => (
                    <Link
                      key={action.to}
                      to={action.to}
                      className="block rounded-2xl border border-[#e9e4f5] px-4 py-3.5 transition hover:border-[#d5cce9] hover:bg-[#faf8ff]"
                    >
                      <p className="text-sm font-semibold text-[#1b1433]">
                        {action.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[#6e6785]">
                        {action.desc}
                      </p>
                    </Link>
                  ))}
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </TeacherLayout>
  );
};

export default TeacherDashboard;
