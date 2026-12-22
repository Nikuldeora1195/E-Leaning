import { useState, useContext, useEffect } from "react";
import { useNavigate, Link, Navigate } from "react-router-dom";
import { AuthContext } from "../../context/AuthContext";
import { loginUser } from "../../api/authApi";
import { getErrorMessage } from "../../api/axiosInstance";
import { APP_CONFIG } from "../../config/brand";
import usePageTitle from "../../utils/usePageTitle";
import { ArrowLeftIcon, CheckCircleIcon } from "../../components/ui/Icons";
import toast from "react-hot-toast";

const getHomeRoute = (role) => {
  if (role === "admin") return "/admin/dashboard";
  if (role === "teacher") return "/teacher/dashboard";
  return "/dashboard";
};

const Login = () => {
  usePageTitle(`Sign In | ${APP_CONFIG.name}`);
  const navigate = useNavigate();
  const { user, login } = useContext(AuthContext);

  const [form, setForm] = useState({ email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    const authMessage = sessionStorage.getItem("authMessage");
    if (authMessage) {
      setError(authMessage);
      toast.error(authMessage);
      sessionStorage.removeItem("authMessage");
    }
  }, []);

  if (user) {
    return <Navigate to={getHomeRoute(user.role)} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    const toastId = toast.loading("Signing in...");

    try {
      const res = await loginUser({
        email: form.email.trim(),
        password: form.password,
      });
      const { token, user: loggedInUser } = res.data;

      login(loggedInUser, token);
      toast.success(`Welcome back, ${loggedInUser.name || "User"}!`, {
        id: toastId,
      });
      navigate(getHomeRoute(loggedInUser.role), { replace: true });
    } catch (err) {
      const message = getErrorMessage(err, "Invalid email or password");
      setError(message);
      toast.error(message, { id: toastId });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f7fb] px-4 py-8">
      <div className="mx-auto max-w-5xl">
        <Link
          to="/"
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-[#6e6785] hover:text-[#6d28d9]"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          Back to {APP_CONFIG.name}
        </Link>

        <div className="lmx-card grid overflow-hidden lg:grid-cols-[1.05fr_0.95fr]">
          <section className="hidden flex-col justify-between border-r border-[#e9e4f5] bg-[#faf8ff] p-10 lg:flex">
            <div>
              <Link to="/" className="inline-flex items-center gap-3">
                <img
                  src={APP_CONFIG.logoUrl}
                  alt={`${APP_CONFIG.name} logo`}
                  className="h-11 w-11 rounded-2xl object-cover"
                />
                <div>
                  <p className="text-lg font-semibold text-[#1b1433]">
                    {APP_CONFIG.name}
                  </p>
                  <p className="text-xs text-[#6e6785]">{APP_CONFIG.tagline}</p>
                </div>
              </Link>

              <div className="mt-14 space-y-4">
                <h1 className="text-3xl font-semibold leading-tight text-[#1b1433]">
                  Pick up right where you left off
                </h1>
                <p className="text-sm leading-6 text-[#6e6785]">
                  Sign in to access enrolled lessons, assessments, teaching
                  tools, or platform administration.
                </p>
              </div>
            </div>

            <ul className="space-y-3 text-sm text-[#4a4263]">
              <li className="flex items-center gap-2.5">
                <CheckCircleIcon className="h-4 w-4 shrink-0 text-[#6d28d9]" />
                Automatic lesson-based progress tracking
              </li>
              <li className="flex items-center gap-2.5">
                <CheckCircleIcon className="h-4 w-4 shrink-0 text-[#6d28d9]" />
                Role-based dashboards for students, teachers & admins
              </li>
              <li className="flex items-center gap-2.5">
                <CheckCircleIcon className="h-4 w-4 shrink-0 text-[#6d28d9]" />
                Server-verified certificates with public lookup codes
              </li>
            </ul>
          </section>

          <section className="flex items-center justify-center p-6 sm:p-10">
            <div className="w-full max-w-sm">
              <div className="mb-7 space-y-2">
                <img
                  src={APP_CONFIG.logoUrl}
                  alt={`${APP_CONFIG.name} logo`}
                  className="h-11 w-11 rounded-2xl object-cover lg:hidden"
                />
                <h2 className="text-2xl font-semibold text-[#1b1433]">
                  Sign in
                </h2>
                <p className="text-sm text-[#6e6785]">
                  Enter your registered email and password to continue.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-5 rounded-xl border border-[#f5c2c2] bg-[#fef2f2] px-4 py-3 text-sm text-[#b42318]"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="lmx-label">
                    Email address
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    className="lmx-input"
                    placeholder="you@example.com"
                    value={form.email}
                    onChange={(e) =>
                      setForm({ ...form, email: e.target.value })
                    }
                    required
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label htmlFor="login-password" className="lmx-label mb-0">
                      Password
                    </label>
                    <Link
                      to="/forgot-password"
                      className="text-xs font-semibold text-[#6d28d9] hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      className="lmx-input pr-16"
                      placeholder="Enter your password"
                      value={form.password}
                      onChange={(e) =>
                        setForm({ ...form, password: e.target.value })
                      }
                      required
                    />
                    <button
                      type="button"
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg px-2.5 py-1 text-xs font-semibold text-[#6d28d9] hover:bg-[#f3effe]"
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="lmx-btn-primary mt-2 w-full py-3"
                >
                  {loading ? "Signing in..." : "Sign In"}
                </button>
              </form>

              <div className="mt-6 space-y-2 text-center text-sm text-[#6e6785]">
                <p>
                  Don&apos;t have an account?{" "}
                  <Link
                    to="/register"
                    className="font-semibold text-[#6d28d9] hover:underline"
                  >
                    Create account
                  </Link>
                </p>
                <p>
                  <Link
                    to="/catalog"
                    className="text-xs font-medium text-[#6e6785] hover:text-[#6d28d9]"
                  >
                    Explore published courses first
                  </Link>
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default Login;
