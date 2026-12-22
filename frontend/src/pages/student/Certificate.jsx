import { useContext, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { AuthContext } from "../../context/AuthContext";
import { APP_CONFIG } from "../../config/brand";
import usePageTitle from "../../utils/usePageTitle";
import { getMyEnrollments } from "../../api/enrollmentApi";
import {
  generateCertificate,
  getCertificateByEnrollment,
} from "../../api/certificateApi";

const Certificate = () => {
  usePageTitle("Course Certificate | LearnMax");

  const { user } = useContext(AuthContext);
  const { enrollmentId, courseTitle } = useParams();
  const decodedTitle = courseTitle ? decodeURIComponent(courseTitle) : "";

  const [loading, setLoading] = useState(true);
  const [certificate, setCertificate] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const loadCertificate = async () => {
      try {
        setLoading(true);
        setError("");
        setCertificate(null);

        if (enrollmentId) {
          if (user?.role === "admin") {
            const res = await getCertificateByEnrollment(enrollmentId);
            if (active) setCertificate(res.data.certificate);
          } else {
            const res = await generateCertificate(enrollmentId);
            if (active) setCertificate(res.data.certificate);
          }
          return;
        }

        // Legacy route fallback: resolve strictly via verified completed enrollment
        const enrollmentsRes = await getMyEnrollments();
        const completedEnrollment = (enrollmentsRes.data || []).find(
          (item) =>
            item.course &&
            item.isCompleted &&
            item.course.title === decodedTitle
        );

        if (!completedEnrollment) {
          if (active) {
            setError(
              "No verified completed enrollment was found for this course. Complete all lessons first to earn a certificate."
            );
          }
          return;
        }

        const certRes = await generateCertificate(completedEnrollment._id);
        if (active && certRes.data?.certificate?.verified) {
          setCertificate(certRes.data.certificate);
        } else if (active) {
          setError("Certificate could not be verified by the server.");
        }
      } catch (err) {
        if (active) {
          setError(
            err.response?.data?.message ||
              "Unable to load certificate right now."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadCertificate();

    return () => {
      active = false;
    };
  }, [enrollmentId, decodedTitle, user?.role]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8f7fb] px-4">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-[#e7e0fb] border-t-[#6d28d9]"></div>
      </div>
    );
  }

  if (error || !certificate) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8f7fb] px-4 py-10">
        <div className="w-full max-w-xl rounded-[32px] border border-[#f5d0d0] bg-white p-10 text-center shadow-sm">
          <span className="inline-flex rounded-full bg-[#fff1f1] px-4 py-1 text-sm font-medium text-[#b42318]">
            Certificate Unavailable
          </span>
          <h1 className="mt-6 text-3xl font-semibold text-[#1f1637]">
            Unverified Certificate
          </h1>
          <p className="mt-3 text-sm leading-7 text-[#6b6680]">
            {error ||
              "This certificate could not be verified against a completed course enrollment."}
          </p>
          <div className="mt-8 flex justify-center gap-3">
            <Link
              to={user?.role === "admin" ? "/admin/dashboard" : "/my-courses"}
              className="rounded-full bg-[#6d28d9] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#5b21b6]"
            >
              {user?.role === "admin"
                ? "Back to Admin Dashboard"
                : "Back to My Learning"}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const verifyUrl = `${window.location.origin}/certificates/verify/${certificate.verificationCode}`;

  const handleCopy = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied`);
    } catch {
      toast.error(`Unable to copy ${label.toLowerCase()}`);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f8f7fb] px-4 py-10 print:min-h-0 print:bg-white print:p-0">
      <div className="w-full max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex flex-wrap gap-2">
            <Link
              to={user?.role === "admin" ? "/admin/dashboard" : "/my-courses"}
              className="rounded-full border border-[#d9cff6] bg-white px-5 py-2.5 text-sm font-semibold text-[#6d28d9] transition hover:bg-[#f7f3ff]"
            >
              Back
            </Link>
            {user?.role === "student" && (
              <Link
                to="/certificates"
                className="rounded-full border border-[#d9cff6] bg-white px-5 py-2.5 text-sm font-semibold text-[#6d28d9] transition hover:bg-[#f7f3ff]"
              >
                All Certificates
              </Link>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleCopy(certificate.verificationCode, "Code")}
              className="rounded-full border border-[#d9cff6] bg-white px-4 py-2.5 text-sm font-semibold text-[#6d28d9] transition hover:bg-[#f7f3ff]"
            >
              Copy Code
            </button>
            <button
              type="button"
              onClick={() => handleCopy(verifyUrl, "Verification link")}
              className="rounded-full border border-[#d9cff6] bg-white px-4 py-2.5 text-sm font-semibold text-[#6d28d9] transition hover:bg-[#f7f3ff]"
            >
              Share Link
            </button>
            <Link
              to={`/certificates/verify/${certificate.verificationCode}`}
              className="rounded-full border border-[#d9cff6] bg-white px-4 py-2.5 text-sm font-semibold text-[#6d28d9] transition hover:bg-[#f7f3ff]"
            >
              Verify Page
            </Link>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-full bg-[#6d28d9] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#5b21b6]"
            >
              Download PDF / Print
            </button>
          </div>
        </div>

        <div className="rounded-[32px] border border-[#ddd6f3] bg-white p-6 shadow-sm sm:p-12 print:rounded-none print:border-0 print:p-6 print:shadow-none">
          <div className="relative overflow-hidden rounded-[28px] border-2 border-[#6d28d9] px-5 py-10 text-center sm:px-10">
            <div className="flex items-center justify-center gap-3">
              <img
                src={APP_CONFIG.logoUrl}
                alt={`${APP_CONFIG.name} logo`}
                className="h-11 w-11 rounded-2xl object-cover"
              />
              <span className="text-xl font-semibold text-[#1f1637]">
                {APP_CONFIG.name}
              </span>
            </div>

            <span className="mt-6 inline-flex rounded-full bg-[#f4f0ff] px-4 py-1 text-sm font-medium text-[#6d28d9]">
              Verified Certificate of Completion
            </span>

            <p className="mt-8 text-base text-[#6b6680]">This certifies that</p>

            <h1 className="mt-3 text-3xl font-semibold text-[#1f1637] sm:text-4xl">
              {certificate.student}
            </h1>

            <p className="mt-6 text-base text-[#6b6680]">
              has successfully completed the course
            </p>

            <h2 className="mt-3 text-2xl font-semibold text-[#6d28d9] sm:text-3xl">
              {certificate.course}
            </h2>

            <div className="mt-10 grid gap-4 text-sm text-[#6b6680] sm:grid-cols-3">
              <div className="rounded-2xl bg-[#faf8ff] p-4 text-left">
                <p className="text-xs uppercase tracking-wide text-[#8c84a3]">
                  Instructor
                </p>
                <p className="mt-2 font-medium text-[#1f1637]">
                  {certificate.instructor || "Instructor"}
                </p>
              </div>
              <div className="rounded-2xl bg-[#faf8ff] p-4 text-left">
                <p className="text-xs uppercase tracking-wide text-[#8c84a3]">
                  Completed On
                </p>
                <p className="mt-2 font-medium text-[#1f1637]">
                  {new Date(certificate.completedAt).toLocaleDateString()}
                </p>
              </div>
              <div className="rounded-2xl bg-[#faf8ff] p-4 text-left">
                <p className="text-xs uppercase tracking-wide text-[#8c84a3]">
                  Issued On
                </p>
                <p className="mt-2 font-medium text-[#1f1637]">
                  {new Date(certificate.issuedAt).toLocaleDateString()}
                </p>
              </div>
            </div>

            <div className="mt-8 rounded-2xl border border-[#ece8f7] bg-[#fcfbff] px-5 py-4 text-left sm:flex sm:items-center sm:justify-between">
              <div>
                <p className="text-xs uppercase tracking-wide text-[#8c84a3]">
                  Verification Code
                </p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#1f1637]">
                  {certificate.verificationCode}
                </p>
              </div>
              <p className="mt-2 break-all text-xs text-[#7a7392] sm:mt-0 sm:max-w-xs sm:text-right">
                Verify at: {verifyUrl}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Certificate;
