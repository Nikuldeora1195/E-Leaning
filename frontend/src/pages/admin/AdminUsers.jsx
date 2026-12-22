import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import AdminLayout from "../../components/app/AdminLayout";
import ConfirmModal from "../../components/ui/ConfirmModal";
import { AuthContext } from "../../context/AuthContext";
import {
  getAdminUsers,
  reviewTeacherRequest,
  toggleAdminUserStatus,
  updateAdminUserRole,
} from "../../api/adminApi";
import usePageTitle from "../../utils/usePageTitle";

const AdminUsers = () => {
  usePageTitle("Manage Users | LearnMax");
  const { user: currentUser } = useContext(AuthContext);

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [busyUserId, setBusyUserId] = useState("");
  const [pendingAction, setPendingAction] = useState(null);

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await getAdminUsers();
      setUsers(res.data || []);
    } catch (err) {
      const message = err.response?.data?.message || "Failed to load users";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const query = search.toLowerCase();
    return users.filter((user) => {
      const matchesFilter =
        filter === "all" ||
        user.role === filter ||
        (filter === "teacher-requests" &&
          user.teacherRequestStatus === "requested");
      const matchesSearch =
        user.name?.toLowerCase().includes(query) ||
        user.email?.toLowerCase().includes(query);

      return matchesFilter && matchesSearch;
    });
  }, [users, filter, search]);

  const stats = {
    total: users.length,
    students: users.filter((user) => user.role === "student").length,
    teachers: users.filter((user) => user.role === "teacher").length,
    admins: users.filter((user) => user.role === "admin").length,
    active: users.filter((user) => user.isActive).length,
    pendingTeacherRequests: users.filter(
      (user) => user.teacherRequestStatus === "requested"
    ).length,
  };

  const filters = [
    { key: "all", label: `All (${stats.total})` },
    { key: "student", label: `Students (${stats.students})` },
    { key: "teacher", label: `Teachers (${stats.teachers})` },
    { key: "admin", label: `Admins (${stats.admins})` },
    {
      key: "teacher-requests",
      label: `Teacher Requests (${stats.pendingTeacherRequests})`,
    },
  ];

  const syncUpdatedUser = (updatedUser) => {
    if (!updatedUser?._id) return;
    setUsers((prev) =>
      prev.map((user) =>
        user._id === updatedUser._id ? { ...user, ...updatedUser } : user
      )
    );
  };

  const executePendingAction = async () => {
    if (!pendingAction) return;
    const { type, user, role, action } = pendingAction;
    setBusyUserId(user._id);

    const loadingLabel =
      type === "role"
        ? "Updating role..."
        : type === "status"
        ? "Updating status..."
        : action === "approve"
        ? "Approving request..."
        : "Rejecting request...";

    const toastId = toast.loading(loadingLabel);

    try {
      if (type === "role") {
        const res = await updateAdminUserRole(user._id, role);
        syncUpdatedUser(res.data.user);
        toast.success("User role updated", { id: toastId });
      } else if (type === "status") {
        const res = await toggleAdminUserStatus(user._id);
        syncUpdatedUser(res.data.user);
        toast.success(
          res.data.user.isActive ? "Account enabled" : "Account disabled",
          { id: toastId }
        );
      } else if (type === "teacher-request") {
        const res = await reviewTeacherRequest(user._id, action);
        syncUpdatedUser(res.data.user);
        toast.success(
          action === "approve"
            ? "Teacher access approved"
            : "Teacher request rejected",
          { id: toastId }
        );
      }
      setPendingAction(null);
    } catch (err) {
      toast.error(
        err.response?.data?.message || "Failed to update user account",
        { id: toastId }
      );
    } finally {
      setBusyUserId("");
    }
  };

  const confirmConfig = useMemo(() => {
    if (!pendingAction) return null;
    const { type, user, role, action } = pendingAction;

    if (type === "role") {
      return {
        title: "Change user role?",
        message: `Change ${user.name}'s role from "${user.role}" to "${role}"? This takes effect immediately on their next request.`,
        confirmLabel: "Update Role",
        variant: role === "admin" ? "danger" : "primary",
      };
    }

    if (type === "status") {
      return {
        title: user.isActive ? "Disable account?" : "Enable account?",
        message: user.isActive
          ? `${user.name} (${user.email}) will immediately lose access to login and all protected APIs.`
          : `${user.name} (${user.email}) will regain access to LearnMax.`,
        confirmLabel: user.isActive ? "Disable Account" : "Enable Account",
        variant: user.isActive ? "danger" : "primary",
      };
    }

    return {
      title:
        action === "approve"
          ? "Approve teacher access?"
          : "Reject teacher request?",
      message:
        action === "approve"
          ? `Promote ${user.name} (${user.email}) to Teacher so they can create and manage courses.`
          : `Reject ${user.name}'s request for teacher access. They will remain a Student.`,
      confirmLabel: action === "approve" ? "Approve" : "Reject",
      variant: action === "approve" ? "primary" : "danger",
    };
  }, [pendingAction]);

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
                Admin Users
              </span>
              <h1 className="text-3xl font-semibold text-[#1f1637] sm:text-4xl">
                Manage accounts and roles
              </h1>
              <p className="max-w-2xl text-base text-[#6b6680]">
                Review users, approve teacher requests, update roles, and enable
                or disable accounts.
              </p>
            </div>
          </section>

          {error && (
            <div className="flex flex-col gap-3 rounded-2xl border border-[#f8caca] bg-[#fff5f5] px-4 py-3 text-sm text-[#b42318] sm:flex-row sm:items-center sm:justify-between">
              <span className="font-medium">{error}</span>
              <button
                type="button"
                onClick={loadUsers}
                className="rounded-full border border-[#f2c5c5] bg-white px-4 py-1.5 text-xs font-semibold text-[#b42318] hover:bg-[#fff1f1]"
              >
                Retry
              </button>
            </div>
          )}

          <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
            <div className="rounded-3xl border border-[#ece8f7] bg-white p-5 shadow-sm">
              <p className="text-sm font-medium text-[#7a7392]">Total</p>
              <p className="mt-2 text-3xl font-semibold text-[#1f1637]">
                {stats.total}
              </p>
            </div>
            <div className="rounded-3xl border border-[#ece8f7] bg-white p-5 shadow-sm">
              <p className="text-sm font-medium text-[#7a7392]">Students</p>
              <p className="mt-2 text-3xl font-semibold text-[#1f1637]">
                {stats.students}
              </p>
            </div>
            <div className="rounded-3xl border border-[#ece8f7] bg-white p-5 shadow-sm">
              <p className="text-sm font-medium text-[#7a7392]">Teachers</p>
              <p className="mt-2 text-3xl font-semibold text-[#1f1637]">
                {stats.teachers}
              </p>
            </div>
            <div className="rounded-3xl border border-[#ece8f7] bg-white p-5 shadow-sm">
              <p className="text-sm font-medium text-[#7a7392]">Admins</p>
              <p className="mt-2 text-3xl font-semibold text-[#1f1637]">
                {stats.admins}
              </p>
            </div>
            <div className="rounded-3xl border border-[#ece8f7] bg-white p-5 shadow-sm">
              <p className="text-sm font-medium text-[#7a7392]">Active</p>
              <p className="mt-2 text-3xl font-semibold text-[#1f1637]">
                {stats.active}
              </p>
            </div>
            <div className="rounded-3xl border border-[#ece8f7] bg-white p-5 shadow-sm">
              <p className="text-sm font-medium text-[#7a7392]">Requests</p>
              <p className="mt-2 text-3xl font-semibold text-[#1f1637]">
                {stats.pendingTeacherRequests}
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
                placeholder="Search by name or email"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-2xl border border-[#ddd6f3] px-4 py-3 text-sm text-[#1f1637] outline-none transition focus:border-[#6d28d9] md:w-72"
              />
            </div>
          </section>

          <section className="overflow-hidden rounded-[28px] border border-[#ece8f7] bg-white shadow-sm">
            {filteredUsers.length === 0 ? (
              <div className="px-6 py-16 text-center">
                <h2 className="text-2xl font-semibold text-[#1f1637]">
                  No users found
                </h2>
                <p className="mt-2 text-sm text-[#6b6680]">
                  Try another filter or search term.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px]">
                  <thead className="border-b border-[#ece8f7] bg-[#faf8ff]">
                    <tr>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-[#1f1637]">
                        User
                      </th>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-[#1f1637]">
                        Role
                      </th>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-[#1f1637]">
                        Status
                      </th>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-[#1f1637]">
                        Joined
                      </th>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-[#1f1637]">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((user) => {
                      const isSelf =
                        user._id === (currentUser?.id || currentUser?._id);
                      const isBusy = busyUserId === user._id;

                      return (
                        <tr key={user._id} className="border-b border-[#f2eefb]">
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#f4f0ff] text-sm font-semibold text-[#6d28d9]">
                                {user.name?.charAt(0).toUpperCase() || "U"}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <p className="font-medium text-[#1f1637]">
                                    {user.name || "Unknown"}
                                  </p>
                                  {isSelf && (
                                    <span className="rounded-full bg-[#f4f0ff] px-2.5 py-0.5 text-xs font-semibold text-[#6d28d9]">
                                      You
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1 text-sm text-[#6b6680]">
                                  {user.email}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <select
                              value={user.role}
                              disabled={isBusy || isSelf}
                              onChange={(e) => {
                                const nextRole = e.target.value;
                                if (nextRole === user.role) return;
                                setPendingAction({
                                  type: "role",
                                  user,
                                  role: nextRole,
                                });
                              }}
                              className="rounded-2xl border border-[#ddd6f3] px-4 py-2.5 text-sm text-[#1f1637] outline-none transition focus:border-[#6d28d9] disabled:opacity-60"
                            >
                              <option value="student">Student</option>
                              <option value="teacher">Teacher</option>
                              <option value="admin">Admin</option>
                            </select>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex flex-wrap gap-2">
                              <span
                                className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                                  user.isActive
                                    ? "bg-[#e8fbef] text-[#18794e]"
                                    : "bg-[#fff1f1] text-[#b42318]"
                                }`}
                              >
                                {user.isActive ? "Active" : "Disabled"}
                              </span>
                              {user.teacherRequestStatus === "requested" && (
                                <span className="inline-flex rounded-full bg-[#fff4e8] px-3 py-1 text-xs font-semibold text-[#b54708]">
                                  Pending Teacher Request
                                </span>
                              )}
                              {user.teacherRequestStatus === "rejected" && (
                                <span className="inline-flex rounded-full bg-[#f4f3f7] px-3 py-1 text-xs font-semibold text-[#6b6680]">
                                  Request Rejected
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4 text-sm text-[#6b6680]">
                            {new Date(user.createdAt).toLocaleDateString()}
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex flex-wrap gap-2">
                              {user.teacherRequestStatus === "requested" && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingAction({
                                        type: "teacher-request",
                                        user,
                                        action: "approve",
                                      })
                                    }
                                    disabled={isBusy}
                                    className="rounded-full border border-[#cde8d7] px-4 py-2 text-sm font-semibold text-[#18794e] transition hover:bg-[#f4fcf6] disabled:opacity-60"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingAction({
                                        type: "teacher-request",
                                        user,
                                        action: "reject",
                                      })
                                    }
                                    disabled={isBusy}
                                    className="rounded-full border border-[#f5d0d0] px-4 py-2 text-sm font-semibold text-[#b42318] transition hover:bg-[#fff5f5] disabled:opacity-60"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingAction({ type: "status", user })
                                }
                                disabled={isBusy || isSelf}
                                className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                                  user.isActive
                                    ? "border border-[#f2c5c5] text-[#b42318] hover:bg-[#fff5f5]"
                                    : "border border-[#cde8d7] text-[#18794e] hover:bg-[#f4fcf6]"
                                } disabled:cursor-not-allowed disabled:opacity-50`}
                              >
                                {user.isActive ? "Disable" : "Enable"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmConfig)}
        title={confirmConfig?.title}
        message={confirmConfig?.message}
        confirmLabel={confirmConfig?.confirmLabel}
        variant={confirmConfig?.variant}
        busy={Boolean(busyUserId)}
        onCancel={() => setPendingAction(null)}
        onConfirm={executePendingAction}
      />
    </AdminLayout>
  );
};

export default AdminUsers;
