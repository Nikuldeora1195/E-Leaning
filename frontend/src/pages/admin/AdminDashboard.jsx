import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import AdminLayout from "../../components/app/AdminLayout";
import { getAdminStats } from "../../api/adminApi";
import usePageTitle from "../../utils/usePageTitle";

const AdminDashboard = () => {
  usePageTitle("Admin Dashboard | LearnMax");

  const [stats, setStats] = useState({
    totalUsers: 0,
    totalStudents: 0,
    totalTeachers: 0,
    pendingTeacherRequests: 0,
    totalCourses: 0,
    publishedCourses: 0,
    draftCourses: 0,
    archivedCourses: 0,
    totalEnrollments: 0,
    completedEnrollments: 0,
    completionRate: 0,
    issuedCertificates: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadStats = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await getAdminStats();
      setStats(res.data);
    } catch (err) {
      const message =
        err.response?.data?.message || "Failed to load admin dashboard";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const overviewCards = [
    { label: "Total Users", value: stats.totalUsers, note: "All platform accounts" },
    { label: "Students", value: stats.totalStudents, note: "Registered learners" },
    { label: "Teachers", value: stats.totalTeachers, note: "Course creators" },
    {
      label: "Active Courses",
      value: stats.totalCourses,
      note: `${stats.publishedCourses} published • ${stats.draftCourses} drafts`,
    },
  ];

  const platformMetrics = [
    {
      label: "Active Enrollments",
      value: stats.totalEnrollments,
      detail: `${stats.completedEnrollments} completed across active courses`,
    },
    {
      label: "Completion Rate",
      value: `${stats.completionRate}%`,
      detail: "Calculated from real enrollment completion records",
    },
    {
      label: "Issued Certificates",
      value: stats.issuedCertificates,
      detail: "Verified certificates stored in the database",
    },
    {
      label: "Pending Teacher Requests",
      value: stats.pendingTeacherRequests,
      detail: "Accounts awaiting admin approval or rejection",
    },
  ];

  return (
    <AdminLayout title="">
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
                  Admin Dashboard
                </span>
                <h1 className="text-3xl font-semibold text-[#1f1637] sm:text-4xl">
                  Manage the platform from one place
                </h1>
                <p className="max-w-2xl text-base text-[#6b6680]">
                  Review accounts, teacher requests, course moderation, and live
                  learning metrics.
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <Link
                  to="/admin/users"
                  className="rounded-full border border-[#d9cff6] px-5 py-3 text-sm font-semibold text-[#6d28d9] transition hover:bg-[#f7f3ff]"
                >
                  Manage Users
                </Link>
                <Link
                  to="/admin/courses"
                  className="rounded-full bg-[#6d28d9] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#5b21b6]"
                >
                  Manage Courses
                </Link>
              </div>
            </div>
          </section>

          {error && (
            <div className="flex flex-col gap-3 rounded-2xl border border-[#f8caca] bg-[#fff5f5] px-4 py-3 text-sm text-[#b42318] sm:flex-row sm:items-center sm:justify-between">
              <span className="font-medium">{error}</span>
              <button
                type="button"
                onClick={loadStats}
                className="rounded-full border border-[#f2c5c5] bg-white px-4 py-1.5 text-xs font-semibold text-[#b42318] hover:bg-[#fff1f1]"
              >
                Retry
              </button>
            </div>
          )}

          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {overviewCards.map((card) => (
              <div
                key={card.label}
                className="rounded-3xl border border-[#ece8f7] bg-white p-6 shadow-sm"
              >
                <p className="text-sm font-medium text-[#7a7392]">{card.label}</p>
                <p className="mt-3 text-4xl font-semibold text-[#1f1637]">
                  {card.value}
                </p>
                <p className="mt-2 text-sm text-[#6b6680]">{card.note}</p>
              </div>
            ))}
          </section>

          <section className="grid gap-6 lg:grid-cols-[1.2fr_0.9fr]">
            <div className="rounded-[28px] border border-[#ece8f7] bg-white p-6 shadow-sm">
              <h2 className="text-2xl font-semibold text-[#1f1637]">
                Platform Snapshot
              </h2>
              <div className="mt-5 space-y-4">
                {platformMetrics.map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-[22px] bg-[#faf8ff] p-5"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <p className="font-semibold text-[#1f1637]">
                        {metric.label}
                      </p>
                      <span className="text-2xl font-semibold text-[#6d28d9]">
                        {metric.value}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-[#6b6680]">
                      {metric.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-6">
              <div className="rounded-[28px] border border-[#ece8f7] bg-white p-6 shadow-sm">
                <h2 className="text-2xl font-semibold text-[#1f1637]">
                  Quick Actions
                </h2>
                <div className="mt-5 space-y-3">
                  <Link
                    to="/admin/users"
                    className="block rounded-[22px] border border-[#ece8f7] px-5 py-4 transition hover:border-[#d3c4f8] hover:bg-[#fcfbff]"
                  >
                    <p className="font-semibold text-[#1f1637]">
                      Review Users & Requests
                    </p>
                    <p className="mt-1 text-sm text-[#6b6680]">
                      {stats.pendingTeacherRequests} pending teacher access{" "}
                      {stats.pendingTeacherRequests === 1 ? "request" : "requests"}.
                    </p>
                  </Link>
                  <Link
                    to="/admin/courses"
                    className="block rounded-[22px] border border-[#ece8f7] px-5 py-4 transition hover:border-[#d3c4f8] hover:bg-[#fcfbff]"
                  >
                    <p className="font-semibold text-[#1f1637]">
                      Moderate Courses
                    </p>
                    <p className="mt-1 text-sm text-[#6b6680]">
                      Inspect content, toggle publish status, or safely archive courses.
                    </p>
                  </Link>
                  <Link
                    to="/announcements"
                    className="block rounded-[22px] border border-[#ece8f7] px-5 py-4 transition hover:border-[#d3c4f8] hover:bg-[#fcfbff]"
                  >
                    <p className="font-semibold text-[#1f1637]">Announcements</p>
                    <p className="mt-1 text-sm text-[#6b6680]">
                      View platform updates or post a new announcement.
                    </p>
                  </Link>
                </div>
              </div>

              <div className="rounded-[28px] bg-[#faf8ff] p-6">
                <h2 className="text-xl font-semibold text-[#1f1637]">
                  Archive & Ratio Summary
                </h2>
                <div className="mt-4 space-y-3 text-sm text-[#6b6680]">
                  <div className="flex items-center justify-between">
                    <span>Archived Courses</span>
                    <span className="font-semibold text-[#1f1637]">
                      {stats.archivedCourses}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Students per Teacher</span>
                    <span className="font-semibold text-[#1f1637]">
                      {stats.totalTeachers > 0
                        ? (stats.totalStudents / stats.totalTeachers).toFixed(1)
                        : "0"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
    </AdminLayout>
  );
};

export default AdminDashboard;
