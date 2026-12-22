import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getAnnouncements } from "../../api/announcementApi";
import { getErrorMessage } from "../../api/axiosInstance";
import { AuthContext } from "../../context/AuthContext";
import usePageTitle from "../../utils/usePageTitle";
import useDebouncedValue from "../../utils/useDebouncedValue";
import AppLayout from "../../components/app/AppLayout";
import Pagination from "../../components/ui/Pagination";
import { EmptyState, ErrorBanner, LoadingSpinner } from "../../components/ui/StateBlocks";
import { APP_CONFIG } from "../../config/brand";

const Announcements = () => {
  usePageTitle(`Announcements | ${APP_CONFIG.name}`);
  const { user } = useContext(AuthContext);
  const requestSeqRef = useRef(0);

  const [announcements, setAnnouncements] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    recentCount: 0,
    latestAt: null,
  });
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebouncedValue(search, 300);
  const canPost = user?.role === "teacher" || user?.role === "admin";

  useEffect(() => {
    setPage(1);
  }, [filter, debouncedSearch]);

  const loadAnnouncements = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    try {
      setLoading(true);
      setError("");

      const params = {
        page,
        limit: APP_CONFIG.pagination.announcements,
      };
      if (filter !== "all") params.filter = filter;
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();

      const res = await getAnnouncements(params);
      if (seq !== requestSeqRef.current) return;

      setAnnouncements(res.data?.data || []);
      if (res.data?.summary) setSummary(res.data.summary);
      setPagination(res.data?.pagination || null);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(getErrorMessage(err, "Failed to load announcements."));
    } finally {
      if (seq === requestSeqRef.current) setLoading(false);
    }
  }, [page, filter, debouncedSearch]);

  useEffect(() => {
    loadAnnouncements();
  }, [loadAnnouncements]);

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  return (
    <AppLayout title="">
      <div className="space-y-8">
        <section className="rounded-[28px] border border-[#ece8f7] bg-white px-6 py-8 shadow-sm sm:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-3">
              <span className="inline-flex rounded-full bg-[#f4f0ff] px-4 py-1 text-sm font-medium text-[#6d28d9]">
                Announcements
              </span>
              <h1 className="text-3xl font-semibold text-[#1f1637] sm:text-4xl">
                Stay updated
              </h1>
              <p className="max-w-2xl text-base text-[#6b6680]">
                Read global updates and announcements for your courses.
              </p>
            </div>
            {canPost && (
              <Link
                to="/teacher/announcements/create"
                className="inline-flex justify-center rounded-full bg-[#6d28d9] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#5b21b6]"
              >
                Post Announcement
              </Link>
            )}
          </div>
        </section>

        <ErrorBanner message={error} onRetry={loadAnnouncements} />

        <section className="grid gap-4 md:grid-cols-3">
          <div className="rounded-3xl border border-[#ece8f7] bg-white p-6 shadow-sm">
            <p className="text-sm font-medium text-[#7a7392]">Total</p>
            <p className="mt-3 text-4xl font-semibold text-[#1f1637]">
              {summary.total}
            </p>
          </div>
          <div className="rounded-3xl border border-[#ece8f7] bg-white p-6 shadow-sm">
            <p className="text-sm font-medium text-[#7a7392]">This Week</p>
            <p className="mt-3 text-4xl font-semibold text-[#1f1637]">
              {summary.recentCount}
            </p>
          </div>
          <div className="rounded-3xl border border-[#ece8f7] bg-white p-6 shadow-sm">
            <p className="text-sm font-medium text-[#7a7392]">Latest</p>
            <p className="mt-3 text-lg font-semibold text-[#1f1637]">
              {summary.latestAt ? formatDate(summary.latestAt) : "N/A"}
            </p>
          </div>
        </section>

        <section className="flex flex-col gap-4 rounded-[28px] border border-[#ece8f7] bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-3">
            {[
              { key: "all", label: `All (${summary.total})` },
              { key: "recent", label: "Recent" },
              { key: "older", label: "Older" },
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
          </div>

          <input
            type="text"
            placeholder="Search announcements"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-2xl border border-[#ddd6f3] px-4 py-3 text-sm text-[#1f1637] outline-none transition focus:border-[#6d28d9] sm:w-64"
          />
        </section>

        {loading ? (
          <LoadingSpinner />
        ) : announcements.length === 0 ? (
          <EmptyState
            title="No announcements found"
            description="Try another filter or check again later."
          />
        ) : (
          <section className="space-y-5">
            {announcements.map((announcement) => (
              <article
                key={announcement._id}
                className="rounded-[28px] border border-[#ece8f7] bg-white p-6 shadow-sm"
              >
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  <div className="space-y-2">
                    <h2 className="text-xl font-semibold text-[#1f1637]">
                      {announcement.title}
                    </h2>
                    <p className="text-sm text-[#6b6680]">
                      Posted by {announcement.createdBy?.name || "Instructor"}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#f4f0ff] px-3 py-1 text-xs font-semibold text-[#6d28d9]">
                    {formatDate(announcement.createdAt)}
                  </span>
                </div>

                <p className="mt-4 whitespace-pre-line text-sm leading-7 text-[#5e5872]">
                  {announcement.message}
                </p>

                <div className="mt-4 inline-flex rounded-full bg-[#faf8ff] px-4 py-2 text-sm font-medium text-[#4f4864]">
                  {announcement.course
                    ? `Course: ${announcement.course.title}`
                    : "Global Announcement"}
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
      </div>
    </AppLayout>
  );
};

export default Announcements;
