import { useContext, useState } from "react";
import { useNavigate, Link, Navigate } from "react-router-dom";
import { registerUser } from "../../api/authApi";
import { getErrorMessage } from "../../api/axiosInstance";
import { AuthContext } from "../../context/AuthContext";
import { APP_CONFIG } from "../../config/brand";
import usePageTitle from "../../utils/usePageTitle";
import { ArrowLeftIcon, CheckCircleIcon } from "../../components/ui/Icons";
import toast from "react-hot-toast";

const Register = () => {
  usePageTitle(`Create Account | ${APP_CONFIG.name}`);
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    teacherAccessRequested: false,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  if (user) {
    const dest =
      user.role === "admin"
        ? "/admin/dashboard"
        : user.role === "teacher"
        ? "/teacher/dashboard"
        : "/dashboard";
    return <Navigate to={dest} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (form.password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    setLoading(true);
    try {
      await registerUser({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        teacherAccessRequested: form.teacherAccessRequested,
      });
      toast.success("Account created. Please sign in to continue.");
      navigate("/login");
    } catch (err) {
      const message = getErrorMessage(
        err,
        "Unable to create account. Please try again."
      );
      setError(message);
      toast.error(message);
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

        <div className="lmx-card grid overflow-hidden lg:grid-cols-[0.98fr_1.02fr]">
          <section className="flex items-center justify-center p-6 sm:p-10">
            <div className="w-full max-w-sm">
              <div className="mb-7 space-y-2">
                <img
                  src={APP_CONFIG.logoUrl}
                  alt={`${APP_CONFIG.name} logo`}
                  className="h-11 w-11 rounded-2xl object-cover lg:hidden"
                />
                <h1 className="text-2xl font-semibold text-[#1b1433]">
                  Create your account
                </h1>
                <p className="text-sm text-[#6e6785]">
                  Start learning as a student or request instructor access for
                  admin review.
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
                  <label htmlFor="register-name" className="lmx-label">
                    Full name
                  </label>
                  <input
                    id="register-name"
                    type="text"
                    autoComplete="name"
                    className="lmx-input"
                    placeholder="Your full name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                  />
                </div>

                <div>
                  <label htmlFor="register-email" className="lmx-label">
                    Email address
                  </label>
                  <input
                    id="register-email"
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
                  <label htmlFor="register-password" className="lmx-label">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="register-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      className="lmx-input pr-16"
                      placeholder="Minimum 8 characters"
                      minLength={8}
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

                <label
                  htmlFor="register-teacher-request"
                  className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#e9e4f5] bg-[#faf8ff] p-4"
                >
                  <input
                    id="register-teacher-request"
                    type="checkbox"
                    checked={form.teacherAccessRequested}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        teacherAccessRequested: e.target.checked,
                      })
                    }
                    className="mt-1 h-4 w-4 rounded border-[#d5cce9] accent-[#6d28d9]"
                  />
                  <div>
                    <p className="text-sm font-medium text-[#1b1433]">
                      Request instructor access
                    </p>
                    <p className="mt-0.5 text-xs leading-5 text-[#6e6785]">
                      Your account starts as a student. An administrator can
                      approve instructor permissions from the admin panel.
                    </p>
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="lmx-btn-primary mt-2 w-full py-3"
                >
                  {loading ? "Creating account..." : "Create Account"}
                </button>
              </form>

              <p className="mt-6 text-center text-sm text-[#6e6785]">
                Already have an account?{" "}
                <Link
                  to="/login"
                  className="font-semibold text-[#6d28d9] hover:underline"
                >
                  Sign in
                </Link>
              </p>
            </div>
          </section>

          <section className="hidden flex-col justify-between border-l border-[#e9e4f5] bg-[#faf8ff] p-10 lg:flex">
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
                <h2 className="text-3xl font-semibold leading-tight text-[#1b1433]">
                  Start learning with a clear, modern workflow
                </h2>
                <p className="text-sm leading-6 text-[#6e6785]">
                  {APP_CONFIG.description}
                </p>
              </div>
            </div>

            <ul className="space-y-3 text-sm text-[#4a4263]">
              <li className="flex items-center gap-2.5">
                <CheckCircleIcon className="h-4 w-4 shrink-0 text-[#157a49]" />
                Free student accounts with full course progress tracking
              </li>
              <li className="flex items-center gap-2.5">
                <CheckCircleIcon className="h-4 w-4 shrink-0 text-[#157a49]" />
                Admin-verified instructor onboarding for course safety
              </li>
              <li className="flex items-center gap-2.5">
                <CheckCircleIcon className="h-4 w-4 shrink-0 text-[#157a49]" />
                Printable certificates with public verification codes
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};

export default Register;
