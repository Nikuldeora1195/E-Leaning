import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import StudentLayout from "../../components/app/StudentLayout";
import PageHeader from "../../components/ui/PageHeader";
import Badge from "../../components/ui/Badge";
import {
  EmptyState,
  ErrorBanner,
  LoadingSpinner,
} from "../../components/ui/StateBlocks";
import { AwardIcon } from "../../components/ui/Icons";
import { getMyCertificates } from "../../api/certificateApi";
import { getErrorMessage } from "../../api/axiosInstance";
import { APP_CONFIG } from "../../config/brand";
import usePageTitle from "../../utils/usePageTitle";

const MyCertificates = () => {
  usePageTitle(`My Certificates | ${APP_CONFIG.name}`);

  const [certificates, setCertificates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadCertificates = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await getMyCertificates();
      setCertificates(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load your certificates."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCertificates();
  }, [loadCertificates]);

  const handleCopy = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied`);
    } catch {
      toast.error(`Unable to copy ${label.toLowerCase()}`);
    }
  };

  return (
    <StudentLayout title="">
      <div className="space-y-6">
        <PageHeader
          eyebrow="Credentials"
          title="My Certificates"
          description="View, print, and share your server-verified course completion certificates."
          actions={
            <Link to="/certificates/verify" className="lmx-btn-secondary">
              Public Verification Tool
            </Link>
          }
        />

        <ErrorBanner message={error} onRetry={loadCertificates} />

        {loading ? (
          <LoadingSpinner />
        ) : certificates.length === 0 ? (
          <EmptyState
            title="No certificates earned yet"
            description="Complete all lessons in an enrolled course to generate a verifiable certificate."
            action={
              <Link to="/my-courses" className="lmx-btn-primary">
                Go to My Learning
              </Link>
            }
          />
        ) : (
          <section className="grid gap-5 md:grid-cols-2">
            {certificates.map((cert) => {
              const verifyUrl = `${window.location.origin}/certificates/verify/${cert.verificationCode}`;
              return (
                <article
                  key={cert._id}
                  className="lmx-card flex flex-col gap-4 p-6"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f3effe] text-[#6d28d9]">
                        <AwardIcon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="break-words text-lg font-semibold text-[#1b1433]">
                          {cert.course}
                        </h2>
                        <p className="text-xs text-[#6e6785]">
                          Instructor: {cert.instructor || "Instructor"}
                        </p>
                      </div>
                    </div>
                    <Badge tone="success">Verified</Badge>
                  </div>

                  <div className="grid gap-3 rounded-xl bg-[#faf8ff] p-4 text-xs sm:grid-cols-2">
                    <div>
                      <p className="uppercase tracking-wide text-[#8c84a3]">
                        Issued On
                      </p>
                      <p className="mt-1 font-medium text-[#1b1433]">
                        {new Date(cert.issuedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div>
                      <p className="uppercase tracking-wide text-[#8c84a3]">
                        Verification Code
                      </p>
                      <p className="mt-1 break-all font-mono font-semibold text-[#6d28d9]">
                        {cert.verificationCode}
                      </p>
                    </div>
                  </div>

                  <div className="mt-auto flex flex-wrap gap-2">
                    <Link
                      to={`/certificate/enrollment/${cert.enrollmentId}`}
                      className="lmx-btn-primary px-4 py-2 text-xs"
                    >
                      View / Print PDF
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleCopy(cert.verificationCode, "Code")}
                      className="lmx-btn-secondary px-4 py-2 text-xs"
                    >
                      Copy Code
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(verifyUrl, "Verification link")}
                      className="lmx-btn-secondary px-4 py-2 text-xs"
                    >
                      Share Link
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </div>
    </StudentLayout>
  );
};

export default MyCertificates;
