import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { getMyCourses, getTeacherStudents } from "../../api/courseApi";
import { getErrorMessage } from "../../api/axiosInstance";
import TeacherLayout from "../../components/app/TeacherLayout";
import Pagination from "../../components/ui/Pagination";
import { EmptyState, ErrorBanner, LoadingSpinner } from "../../components/ui/StateBlocks";
import { APP_CONFIG } from "../../config/brand";
import useDebouncedValue from "../../utils/useDebouncedValue";
import usePageTitle from "../../utils/usePageTitle";

const Students = () => {
  usePageTitle(`Students | ${APP_CONFIG.name}`);
  const requestSeqRef = useRef(0);

  const [courses, setCourses] = useState([]);
  const [students, setStudents] = useState([]);
  const [summary, setSummary] = useState({
    totalStudents: 0,
    completedStudents: 0,
    activeStudents: 0,
    averageProgress: 0,
  });
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedCourse, setSelectedCourse] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState("newest");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebouncedValue(searchQuery, 300);

  useEffect(() => {
    setPage(1);
  }, [selectedCourse, statusFilter, debouncedSearch, sort]);

  useEffect(() => {
    let active = true;
    getMyCourses()
      .then((res) => {
        if (active) setCourses(res.data || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Single unified backend request replaces the old N+1 sequential per-course loop.
  const loadStudents = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    try {
      setLoading(true);
      setError("");

      const params = {
        page,
        limit: APP_CONFIG.pagination.students,
        sort,
      };
      if (selectedCourse !== "all") params.courseId = selectedCourse;
      if (statusFilter !== "all") params.status = statusFilter;
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();

      const res = await getTeacherStudents(params);
      if (seq !== requestSeqRef.current) return;

      setStudents(res.data?.data || []);
      if (res.data?.summary) setSummary(res.data.summary);
      setPagination(res.data?.pagination || null);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      const message = getErrorMessage(err, "Failed to load student data");
      setError(message);
      toast.error(message);
    } finally {
      if (seq === requestSeqRef.current) setLoading(false);
    }
  }, [page, selectedCourse, statusFilter, debouncedSearch, sort]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  return (
    <TeacherLayout title="">
      <div className="space-y-8">
        <section className="rounded-[28px] border border-[#ece8f7] bg-white px-6 py-8 shadow-sm sm:px-8">
          <div className="space-y-3">
            <span className="inline-flex rounded-full bg-[#f4f0ff] px-4 py-1 text-sm font-medium text-[#6d28d9]">
              Students
            </span>
            <h1 className="text-3xl font-semibold text-[#1f1637] sm:text-4xl">
              View your enrolled students
            </h1>
            <p className="max-w-2xl text-base text-[#6b6680]">
              Track student progress across your courses and review learning
              activity.
            </p>
          </div>
        </section>

        <ErrorBanner message={error} onRetry={loadStudents} />

        <section className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
          {[
            ["Total Students", summary.totalStudents],
            ["Completed", summary.completedStudents],
            ["In Progress", summary.activeStudents],
            ["Avg Progress", `${summary.averageProgress}%`],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-[24px] border border-[#ece8f7] bg-white p-6 shadow-sm"
            >
              <p className="text-sm font-medium text-[#7a7392]">{label}</p>
              <p className="mt-3 text-4xl font-semibold text-[#1f1637]">
                {value}
              </p>
            </div>
          ))}
        </section>

        <section className="rounded-[28px] border border-[#ece8f7] bg-white p-6 shadow-sm">
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            <select
              value={selectedCourse}
              onChange={(e) => setSelectedCourse(e.target.value)}
              aria-label="Filter by course"
              className="rounded-2xl border border-[#ddd6f3] px-4 py-3 text-sm text-[#1f1637] outline-none transition focus:border-[#6d28d9]"
            >
              <option value="all">All Courses</option>
              {courses.map((course) => (
                <option key={course._id} value={course._id}>
                  {course.title}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="rounded-2xl border border-[#ddd6f3] px-4 py-3 text-sm text-[#1f1637] outline-none transition focus:border-[#6d28d9]"
            >
              <option value="all">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="in-progress">In Progress</option>
            </select>

            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              aria-label="Sort students"
              className="rounded-2xl border border-[#ddd6f3] px-4 py-3 text-sm text-[#1f1637] outline-none transition focus:border-[#6d28d9]"
            >
              <option value="newest">Most Recent</option>
              <option value="progress_desc">Highest Progress</option>
              <option value="progress_asc">Lowest Progress</option>
            </select>

            <input
              type="text"
              placeholder="Search students or courses"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-2xl border border-[#ddd6f3] px-4 py-3 text-sm text-[#1f1637] outline-none transition focus:border-[#6d28d9]"
            />
          </div>
        </section>

        {loading ? (
          <LoadingSpinner />
        ) : students.length === 0 ? (
          <EmptyState
            title="No students found"
            description="Try another course filter or search term."
          />
        ) : (
          <section className="overflow-hidden rounded-[28px] border border-[#ece8f7] bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px]">
                <thead className="border-b border-[#ece8f7] bg-[#faf8ff]">
                  <tr>
                    <th className="px-6 py-4 text-left text-sm font-semibold text-[#1f1637]">
                      Student
                    </th>
                    <th className="px-6 py-4 text-left text-sm font-semibold text-[#1f1637]">
                      Course
                    </th>
                    <th className="px-6 py-4 text-left text-sm font-semibold text-[#1f1637]">
                      Progress
                    </th>
                    <th className="px-6 py-4 text-left text-sm font-semibold text-[#1f1637]">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((student) => (
                    <tr key={student._id} className="border-b border-[#f2eefb]">
                      <td className="px-6 py-4">
                        <div>
                          <p className="font-medium text-[#1f1637]">
                            {student.name}
                          </p>
                          <p className="mt-1 text-sm text-[#6b6680]">
                            {student.email}
                          </p>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-[#4f4864]">
                        {student.courseName}
                      </td>
                      <td className="px-6 py-4">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-[#7a7392]">Progress</span>
                            <span className="font-medium text-[#1f1637]">
                              {student.progress}%
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#ece8f7]">
                            <div
                              className="h-2 rounded-full bg-[#6d28d9]"
                              style={{ width: `${student.progress}%` }}
                            ></div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                            student.isCompleted
                              ? "bg-[#e8fbef] text-[#18794e]"
                              : "bg-[#f4f0ff] text-[#6d28d9]"
                          }`}
                        >
                          {student.isCompleted ? "Completed" : "In Progress"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <Pagination
          pagination={pagination}
          onPageChange={setPage}
          disabled={loading}
        />
      </div>
    </TeacherLayout>
  );
};

export default Students;
