import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { resetPassword } from "../../api/authApi";
import { getErrorMessage } from "../../api/axiosInstance";
import { APP_CONFIG } from "../../config/brand";
import usePageTitle from "../../utils/usePageTitle";
import { ArrowLeftIcon, CheckCircleIcon } from "../../components/ui/Icons";

const ResetPassword = () => {
  usePageTitle(`Choose New Password | ${APP_CONFIG.name}`);
  const { token } = useParams();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!token || token.length < 32) {
      setError("Reset link is invalid or incomplete.");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      await resetPassword({ token, password });
      setSuccess(true);
    } catch (err) {
      setError(
        getErrorMessage(err, "Reset link is invalid or has expired.")
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f7fb] px-4 py-10">
      <div className="mx-auto max-w-md">
        <Link
          to="/login"
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-[#6e6785] hover:text-[#6d28d9]"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          Back to sign in
        </Link>

        <div className="lmx-card p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <img
              src={APP_CONFIG.logoUrl}
              alt={`${APP_CONFIG.name} logo`}
              className="h-10 w-10 rounded-xl object-cover"
            />
            <div>
              <h1 className="text-xl font-semibold text-[#1b1433]">
                Choose a new password
              </h1>
              <p className="text-xs text-[#6e6785]">
                Minimum 8 characters. Active sessions will be signed out.
              </p>
            </div>
          </div>

          {success ? (
            <div className="space-y-4">
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-[#bbf7d0] bg-[#f0fdf4] px-4 py-3 text-sm text-[#166534]"
              >
                <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Your password has been updated. Please sign in with your new
                  password.
                </span>
              </div>
              <Link to="/login" className="lmx-btn-primary w-full py-2.5">
                Go to Sign In
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#f5c2c2] bg-[#fef2f2] px-4 py-3 text-sm text-[#b42318]"
                >
                  {error}
                </div>
              )}

              <div>
                <label htmlFor="reset-password" className="lmx-label">
                  New password
                </label>
                <div className="relative">
                  <input
                    id="reset-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    className="lmx-input pr-16"
                    placeholder="At least 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={8}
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

              <div>
                <label htmlFor="reset-password-confirm" className="lmx-label">
                  Confirm new password
                </label>
                <input
                  id="reset-password-confirm"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  className="lmx-input"
                  placeholder="Repeat your new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  minLength={8}
                  required
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="lmx-btn-primary w-full py-3"
              >
                {loading ? "Updating password..." : "Update Password"}
              </button>

              <p className="text-center text-xs text-[#6e6785]">
                Need a new link?{" "}
                <Link
                  to="/forgot-password"
                  className="font-semibold text-[#6d28d9] hover:underline"
                >
                  Request another reset email
                </Link>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default ResetPassword;
