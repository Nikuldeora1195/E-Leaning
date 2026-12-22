import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import PublicNavbar from "../../components/common/PublicNavbar";
import { verifyCertificateByCode } from "../../api/certificateApi";
import { APP_CONFIG } from "../../config/brand";
import usePageTitle from "../../utils/usePageTitle";

const VerifyCertificate = () => {
  usePageTitle(`Verify Certificate | ${APP_CONFIG.name}`);
  const { code: routeCode } = useParams();
  const navigate = useNavigate();

  const [inputCode, setInputCode] = useState(routeCode || "");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(Boolean(routeCode));

  const runVerification = useCallback(async (targetCode) => {
    const cleaned = (targetCode || "").trim().toUpperCase();
    if (!cleaned) return;

    try {
      setLoading(true);
      setError("");
      setResult(null);
      const res = await verifyCertificateByCode(cleaned);
      setResult(res.data);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "No matching certificate was found for that verification code."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (routeCode) {
      setInputCode(routeCode.toUpperCase());
      runVerification(routeCode);
    } else {
      setLoading(false);
    }
  }, [routeCode, runVerification]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleaned = inputCode.trim().toUpperCase();
    if (!cleaned) return;
    navigate(`/certificates/verify/${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="min-h-screen bg-[#f8f7fb]">
      <PublicNavbar />
      <div className="px-4 py-12">
      <div className="mx-auto max-w-2xl space-y-6">
        <section className="rounded-[28px] border border-[#ece8f7] bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f4f0ff]">
            <img
              src="/learnmax.png"
              alt="LearnMax logo"
              className="h-10 w-10 rounded-xl object-cover"
            />
          </div>
          <span className="mt-4 inline-flex rounded-full bg-[#f4f0ff] px-4 py-1 text-sm font-medium text-[#6d28d9]">
            Public Verification
          </span>
          <h1 className="mt-4 text-3xl font-semibold text-[#1f1637]">
            Verify a LearnMax Certificate
          </h1>
          <p className="mt-2 text-sm text-[#6b6680]">
            Enter the verification code shown on a certificate to confirm its
            authenticity.
          </p>

          <form
            onSubmit={handleSubmit}
            className="mt-6 flex flex-col gap-3 sm:flex-row"
          >
            <input
              type="text"
              value={inputCode}
              onChange={(e) => setInputCode(e.target.value)}
              placeholder="LMX-XXXX-XXXX"
              className="flex-1 rounded-2xl border border-[#ddd6f3] px-4 py-3 font-mono text-sm uppercase text-[#1f1637] outline-none transition focus:border-[#6d28d9]"
              required
            />
            <button
              type="submit"
              disabled={loading || !inputCode.trim()}
              className="rounded-full bg-[#6d28d9] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#5b21b6] disabled:opacity-60"
            >
              {loading ? "Checking..." : "Verify"}
            </button>
          </form>
        </section>

        {loading && (
          <div className="flex h-32 items-center justify-center rounded-[28px] border border-[#ece8f7] bg-white shadow-sm">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#e7e0fb] border-t-[#6d28d9]"></div>
          </div>
        )}

        {!loading && error && (
          <section className="rounded-[28px] border border-[#f5d0d0] bg-[#fff5f5] p-6 text-center shadow-sm">
            <p className="text-base font-semibold text-[#b42318]">
              Certificate Not Verified
            </p>
            <p className="mt-2 text-sm text-[#b42318]">{error}</p>
          </section>
        )}

        {!loading && result?.valid && (
          <section className="rounded-[28px] border border-[#cde8d7] bg-white p-8 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex rounded-full bg-[#e8fbef] px-4 py-1 text-sm font-semibold text-[#18794e]">
                Authentic Certificate
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#f4f0ff] px-3 py-1 font-mono text-xs font-semibold text-[#6d28d9]">
                  {result.verificationCode}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        `${window.location.origin}/certificates/verify/${result.verificationCode}`
                      );
                      toast.success("Verification link copied");
                    } catch {
                      toast.error("Unable to copy link");
                    }
                  }}
                  className="rounded-full border border-[#d9cff6] px-3 py-1 text-xs font-semibold text-[#6d28d9] transition hover:bg-[#f7f3ff]"
                >
                  Copy Link
                </button>
              </div>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl bg-[#faf8ff] p-4">
                <p className="text-xs uppercase tracking-wide text-[#8c84a3]">
                  Student
                </p>
                <p className="mt-1 font-semibold text-[#1f1637]">
                  {result.studentName}
                </p>
              </div>
              <div className="rounded-2xl bg-[#faf8ff] p-4">
                <p className="text-xs uppercase tracking-wide text-[#8c84a3]">
                  Course
                </p>
                <p className="mt-1 font-semibold text-[#1f1637]">
                  {result.courseTitle}
                </p>
              </div>
              <div className="rounded-2xl bg-[#faf8ff] p-4">
                <p className="text-xs uppercase tracking-wide text-[#8c84a3]">
                  Instructor
                </p>
                <p className="mt-1 font-medium text-[#1f1637]">
                  {result.instructorName}
                </p>
              </div>
              <div className="rounded-2xl bg-[#faf8ff] p-4">
                <p className="text-xs uppercase tracking-wide text-[#8c84a3]">
                  Issued On
                </p>
                <p className="mt-1 font-medium text-[#1f1637]">
                  {new Date(result.issuedAt).toLocaleDateString()}
                </p>
              </div>
            </div>

            {result.courseStatus !== "active" && (
              <p className="mt-5 rounded-2xl bg-[#faf8ff] px-4 py-3 text-xs text-[#6b6680]">
                Note: This certificate remains permanently valid even though the
                course is currently {result.courseStatus}.
              </p>
            )}
          </section>
        )}

        <div className="text-center">
          <Link
            to="/"
            className="text-sm font-semibold text-[#6d28d9] hover:underline"
          >
            Back to {APP_CONFIG.name}
          </Link>
        </div>
      </div>
      </div>
    </div>
  );
};

export default VerifyCertificate;
