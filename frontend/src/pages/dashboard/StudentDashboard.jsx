import { useCallback, useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AuthContext } from "../../context/AuthContext";
import usePageTitle from "../../utils/usePageTitle";
import StudentLayout from "../../components/app/StudentLayout";
import PageHeader from "../../components/ui/PageHeader";
import StatCard from "../../components/ui/StatCard";
import Badge from "../../components/ui/Badge";
import {
  EmptyState,
  ErrorBanner,
  LoadingSpinner,
} from "../../components/ui/StateBlocks";
import {
  ArrowRightIcon,
  AwardIcon,
  BookIcon,
  CheckCircleIcon,
  CompassIcon,
  MegaphoneIcon,
} from "../../components/ui/Icons";
import { getMyEnrollments } from "../../api/enrollmentApi";
import { getMyCertificates } from "../../api/certificateApi";
import { getAnnouncements } from "../../api/announcementApi";
import { getErrorMessage } from "../../api/axiosInstance";
import { APP_CONFIG } from "../../config/brand";

const StudentDashboard = () => {
  usePageTitle(`Student Dashboard | ${APP_CONFIG.name}`);
  const { user } = useContext(AuthContext);

  const [enrollments, setEnrollments] = useState([]);
  const [certificates, setCertificates] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [enrollRes, certRes, annRes] = await Promise.all([
        getMyEnrollments(),
        getMyCertificates().catch(() => ({ data: [] })),
        getAnnouncements({ page: 1, limit: 3 }).catch(() => ({
          data: { data: [] },
        })),
      ]);

      setEnrollments((enrollRes.data || []).filter((item) => item.course));
      setCertificates(certRes.data || []);
      setAnnouncements(
        Array.isArray(annRes.data) ? annRes.data.slice(0, 3) : annRes.data?.data || []
      );
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load your dashboard."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const enrolledCount = enrollments.length;
  const completedCount = enrollments.filter((item) => item.isCompleted).length;
  const inProgressCount = enrolledCount - completedCount;
  const avgProgress =
    enrolledCount > 0
      ? Math.round(
          enrollments.reduce((sum, item) => sum + (item.progress || 0), 0) /
            enrolledCount
        )
      : 0;

  const recentCourses = enrollments.slice(0, 3);

  return (
    <StudentLayout title="">
      <div className="space-y-6">
        <PageHeader
          badge="Student Dashboard"
          title={`Welcome back, ${user?.name || "Student"}`}
          subtitle="Track active courses, review recent announcements, and access earned certificates."
          actions={
            <>
              <Link to="/courses" className="lmx-btn-secondary">
                <CompassIcon className="h-4 w-4" />
                Browse Courses
              </Link>
              <Link to="/my-courses" className="lmx-btn-primary">
                My Learning
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
            </>
          }
        />

        <ErrorBanner message={error} onRetry={loadDashboard} />

        {loading ? (
          <LoadingSpinner />
        ) : (
          <>
            <section className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Enrolled Courses"
                value={enrolledCount}
                note={`${avgProgress}% average progress`}
                icon={<BookIcon className="h-4 w-4" />}
              />
              <StatCard
                label="In Progress"
                value={inProgressCount}
                note="Active learning paths"
                icon={<CompassIcon className="h-4 w-4" />}
              />
              <StatCard
                label="Completed"
                value={completedCount}
                note="Finished courses"
                icon={<CheckCircleIcon className="h-4 w-4" />}
              />
              <StatCard
                label="Certificates"
                value={certificates.length}
                note="Verified records"
                icon={<AwardIcon className="h-4 w-4" />}
              />
            </section>

            <section className="grid min-w-0 gap-6 lg:grid-cols-[1.45fr_0.9fr]">
              {/* Continue Learning */}
              <div className="lmx-card min-w-0 p-6">
                <div className="mb-5 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-semibold text-[#1b1433]">
                      Continue Learning
                    </h2>
                    <p className="mt-0.5 text-sm text-[#6e6785]">
                      Jump back into your latest enrolled courses.
                    </p>
                  </div>
                  <Link
                    to="/my-courses"
                    className="text-sm font-semibold text-[#6d28d9] hover:underline"
                  >
                    View all
                  </Link>
                </div>

                {recentCourses.length === 0 ? (
                  <EmptyState
                    title="No enrolled courses yet"
                    description="Browse the catalog to start your first course."
                    action={
                      <Link to="/courses" className="lmx-btn-primary">
                        Browse Courses
                      </Link>
                    }
                  />
                ) : (
                  <div className="space-y-4">
                    {recentCourses.map((enrollment) => (
                      <Link
                        key={enrollment._id}
                        to={`/courses/${enrollment.course._id}/content`}
                        className="block rounded-2xl border border-[#e9e4f5] bg-[#faf8ff] p-5 transition hover:border-[#d5cce9] hover:bg-white"
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <h3 className="break-words text-base font-semibold text-[#1b1433]">
                              {enrollment.course.title}
                            </h3>
                            <p className="mt-1 line-clamp-2 text-sm text-[#6e6785]">
                              {enrollment.course.description}
                            </p>
                          </div>
                          <Badge
                            tone={enrollment.isCompleted ? "success" : "primary"}
                            className="shrink-0"
                          >
                            {enrollment.isCompleted ? "Completed" : "In Progress"}
                          </Badge>
                        </div>

                        <div className="mt-4 space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-[#6e6785]">Progress</span>
                            <span className="font-semibold text-[#1b1433]">
                              {enrollment.progress || 0}%
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#e9e4f5]">
                            <div
                              className="h-2 rounded-full bg-[#6d28d9] transition-all"
                              style={{ width: `${enrollment.progress || 0}%` }}
                            />
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Right Column: Certificates & Announcements */}
              <div className="min-w-0 space-y-6">
                <div className="lmx-card min-w-0 p-6">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <h2 className="text-lg font-semibold text-[#1b1433]">
                      Earned Certificates
                    </h2>
                    <Link
                      to="/certificates"
                      className="text-xs font-semibold text-[#6d28d9] hover:underline"
                    >
                      View all
                    </Link>
                  </div>

                  {certificates.length === 0 ? (
                    <p className="text-sm text-[#6e6785]">
                      Complete every lesson in a course to earn your first
                      verified certificate.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {certificates.slice(0, 3).map((cert) => (
                        <Link
                          key={cert._id}
                          to={`/certificate/enrollment/${cert.enrollmentId}`}
                          className="block rounded-2xl border border-[#e9e4f5] bg-[#faf8ff] p-4 transition hover:border-[#d5cce9] hover:bg-white"
                        >
                          <p className="truncate text-sm font-semibold text-[#1b1433]">
                            {cert.course}
                          </p>
                          <p className="mt-1 font-mono text-xs text-[#6d28d9]">
                            {cert.verificationCode}
                          </p>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lmx-card p-6">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <h2 className="text-lg font-semibold text-[#1b1433]">
                      Recent Announcements
                    </h2>
                    <Link
                      to="/announcements"
                      className="text-xs font-semibold text-[#6d28d9] hover:underline"
                    >
                      All
                    </Link>
                  </div>

                  {announcements.length === 0 ? (
                    <div className="flex items-center gap-2 text-sm text-[#6e6785]">
                      <MegaphoneIcon className="h-4 w-4 shrink-0" />
                      <span>No announcements yet.</span>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {announcements.map((item) => (
                        <div
                          key={item._id}
                          className="rounded-2xl border border-[#e9e4f5] bg-[#faf8ff] p-4"
                        >
                          <p className="truncate text-sm font-semibold text-[#1b1433]">
                            {item.title}
                          </p>
                          <p className="mt-1 line-clamp-2 text-xs text-[#6e6785]">
                            {item.message}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </StudentLayout>
  );
};

export default StudentDashboard;
