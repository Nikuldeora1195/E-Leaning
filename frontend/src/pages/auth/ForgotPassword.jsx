import { useState } from "react";
import { Link } from "react-router-dom";
import { forgotPassword } from "../../api/authApi";
import { getErrorMessage } from "../../api/axiosInstance";
import { APP_CONFIG } from "../../config/brand";
import usePageTitle from "../../utils/usePageTitle";
import { ArrowLeftIcon, CheckCircleIcon } from "../../components/ui/Icons";

const ForgotPassword = () => {
  usePageTitle(`Forgot Password | ${APP_CONFIG.name}`);

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [submittedMessage, setSubmittedMessage] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await forgotPassword(email.trim());
      setSubmittedMessage(
        res.data?.message ||
          "If an active account exists for that email, we have sent password reset instructions."
      );
    } catch (err) {
      setError(getErrorMessage(err, "Unable to process request right now"));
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
                Reset your password
              </h1>
              <p className="text-xs text-[#6e6785]">
                Enter the email address associated with your account.
              </p>
            </div>
          </div>

          {submittedMessage ? (
            <div className="space-y-4">
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-[#bbf7d0] bg-[#f0fdf4] px-4 py-3 text-sm text-[#166534]"
              >
                <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{submittedMessage}</span>
              </div>
              <p className="text-xs leading-5 text-[#6e6785]">
                Reset links expire after 30 minutes and can only be used once.
                Check your spam folder if the email does not arrive shortly.
              </p>
              <Link to="/login" className="lmx-btn-secondary w-full py-2.5">
                Return to Sign In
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
                <label htmlFor="forgot-email" className="lmx-label">
                  Email address
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  className="lmx-input"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="lmx-btn-primary w-full py-3"
              >
                {loading ? "Sending instructions..." : "Send Reset Link"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default ForgotPassword;
