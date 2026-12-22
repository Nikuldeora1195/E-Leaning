import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import usePageTitle from "../../utils/usePageTitle";
import { getMyEnrollments } from "../../api/enrollmentApi";
import { generateCertificate } from "../../api/certificateApi";

const Certificate = () => {
  usePageTitle("Course Certificate | LearnMax");

  const { courseTitle } = useParams();
  const decodedTitle = decodeURIComponent(courseTitle || "");

  const [loading, setLoading] = useState(true);
  const [certificate, setCertificate] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const verify = async () => {
      try {
        setLoading(true);
        setError("");
        setCertificate(null);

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
              "Unable to verify certificate eligibility right now."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    verify();

    return () => {
      active = false;
    };
  }, [decodedTitle]);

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
              to="/my-courses"
              className="rounded-full bg-[#6d28d9] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#5b21b6]"
            >
              Back to My Learning
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f8f7fb] px-4 py-10">
      <div className="w-full max-w-4xl rounded-[32px] border border-[#ddd6f3] bg-white p-8 shadow-sm sm:p-12">
        <div className="rounded-[28px] border-2 border-[#6d28d9] px-6 py-10 text-center">
          <span className="inline-flex rounded-full bg-[#f4f0ff] px-4 py-1 text-sm font-medium text-[#6d28d9]">
            Verified Completion Record
          </span>

          <h1 className="mt-6 text-4xl font-semibold text-[#1f1637]">
            LearnMax Certificate
          </h1>

          <p className="mt-8 text-lg text-[#6b6680]">This certifies that</p>

          <h2 className="mt-4 text-3xl font-semibold text-[#1f1637]">
            {certificate.student}
          </h2>

          <p className="mt-8 text-lg text-[#6b6680]">
            has successfully completed the course
          </p>

          <h3 className="mt-4 text-2xl font-semibold text-[#6d28d9]">
            {certificate.course}
          </h3>

          <div className="mt-12 grid gap-6 text-sm text-[#6b6680] sm:grid-cols-2">
            <div className="rounded-2xl bg-[#faf8ff] p-4 text-left">
              <p className="text-xs uppercase tracking-wide text-[#8c84a3]">
                Issued By
              </p>
              <p className="mt-2 font-medium text-[#1f1637]">LearnMax</p>
            </div>
            <div className="rounded-2xl bg-[#faf8ff] p-4 text-left">
              <p className="text-xs uppercase tracking-wide text-[#8c84a3]">
                Date Completed
              </p>
              <p className="mt-2 font-medium text-[#1f1637]">
                {certificate.completedAt
                  ? new Date(certificate.completedAt).toLocaleDateString()
                  : new Date(certificate.issuedAt).toLocaleDateString()}
              </p>
            </div>
          </div>

          <p className="mt-6 text-xs text-[#7a7392]">
            Completion verified against enrollment {certificate.enrollmentId}. Full
            signed certificate export will be added in the next phase.
          </p>

          <button
            onClick={() => window.print()}
            className="mt-8 rounded-full bg-[#6d28d9] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#5b21b6]"
          >
            Print or Save as PDF
          </button>
        </div>
      </div>
    </div>
  );
};

export default Certificate;
