import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PublicNavbar from "../../components/common/PublicNavbar";
import CourseArtwork from "../../components/ui/CourseArtwork";
import {
  ArrowRightIcon,
  AwardIcon,
  BookIcon,
  ChartBarIcon,
  ClipboardCheckIcon,
  GraduationCapIcon,
  ShieldCheckIcon,
  StarIcon,
  UsersIcon,
} from "../../components/ui/Icons";
import { getPublicCourses, getPublicStats } from "../../api/publicApi";
import { APP_CONFIG } from "../../config/brand";
import usePageTitle from "../../utils/usePageTitle";

const LandingPage = () => {
  usePageTitle(`${APP_CONFIG.name} — Modern Learning Management Platform`);

  const [featuredCourses, setFeaturedCourses] = useState([]);
  const [stats, setStats] = useState(null);
  const [loadingCourses, setLoadingCourses] = useState(true);

  useEffect(() => {
    let active = true;

    Promise.all([
      getPublicCourses({ page: 1, limit: 3, sort: "newest" }).catch(() => null),
      getPublicStats().catch(() => null),
    ]).then(([coursesRes, statsRes]) => {
      if (!active) return;
      setFeaturedCourses(coursesRes?.data?.data || []);
      if (statsRes?.data) {
        setStats(statsRes.data);
      }
      setLoadingCourses(false);
    });

    return () => {
      active = false;
    };
  }, []);

  const features = [
    {
      icon: <BookIcon className="h-5 w-5" />,
      title: "Structured Curriculum",
      description:
        "Organize learning into clear sections and ordered lessons with rich notes, images, and video playback.",
    },
    {
      icon: <ClipboardCheckIcon className="h-5 w-5" />,
      title: "Server-Scored Quizzes",
      description:
        "Protect answer keys on the backend, enforce passing thresholds, and track complete student attempt history.",
    },
    {
      icon: <ChartBarIcon className="h-5 w-5" />,
      title: "Automatic Progress Tracking",
      description:
        "Progress is calculated strictly from verified completed lessons so dashboards and reports stay accurate.",
    },
    {
      icon: <AwardIcon className="h-5 w-5" />,
      title: "Verifiable Certificates",
      description:
        "Issue unique certificate codes upon completion that anyone can verify publicly without signing in.",
    },
  ];

  const steps = [
    {
      step: "01",
      title: "Browse & Enroll",
      description:
        "Explore published courses, inspect the syllabus outline, and enroll with a free student account.",
    },
    {
      step: "02",
      title: "Learn & Assess",
      description:
        "Move through ordered lessons, mark your progress, and test your knowledge with course quizzes.",
    },
    {
      step: "03",
      title: "Earn & Verify",
      description:
        "Complete every lesson to unlock a printable PDF certificate with a unique public verification code.",
    },
  ];

  const liveStatItems = stats
    ? [
        stats.publishedCourses > 0 && {
          label: "Published Courses",
          value: stats.publishedCourses,
        },
        stats.activeInstructors > 0 && {
          label: "Active Instructors",
          value: stats.activeInstructors,
        },
        stats.certificatesIssued > 0 && {
          label: "Verified Certificates",
          value: stats.certificatesIssued,
        },
      ].filter(Boolean)
    : [];

  return (
    <div className="min-h-screen bg-[#f8f7fb]">
      <PublicNavbar />

      {/* Hero */}
      <section className="border-b border-[#e9e4f5] bg-white">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:px-8 lg:py-24">
          <div className="space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#e5ddf8] bg-[#f3effe] px-4 py-1.5 text-xs font-semibold text-[#5b21b6]">
              <GraduationCapIcon className="h-4 w-4" />
              Role-Based Learning Management System
            </span>

            <h1 className="text-4xl font-semibold leading-[1.12] tracking-tight text-[#1b1433] sm:text-5xl">
              Structured learning built for students, instructors, and admins
            </h1>

            <p className="max-w-xl text-base leading-7 text-[#6e6785] sm:text-lg">
              {APP_CONFIG.description}
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link to="/catalog" className="lmx-btn-primary px-6 py-3">
                Explore Courses
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
              <Link to="/register" className="lmx-btn-secondary px-6 py-3">
                Get Started
              </Link>
            </div>

            {liveStatItems.length > 0 && (
              <dl className="flex flex-wrap gap-8 border-t border-[#f0ecf8] pt-6">
                {liveStatItems.map((item) => (
                  <div key={item.label}>
                    <dt className="text-xs font-medium text-[#6e6785]">
                      {item.label}
                    </dt>
                    <dd className="mt-1 text-2xl font-semibold text-[#1b1433]">
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          {/* Crisp minimal workspace preview card */}
          <div className="lmx-card overflow-hidden p-0">
            <div className="flex items-center justify-between border-b border-[#f0ecf8] bg-[#faf8ff] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#d5cce9]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#d5cce9]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#d5cce9]" />
              </div>
              <span className="text-xs font-medium text-[#6e6785]">
                {APP_CONFIG.name} Workspace
              </span>
            </div>

            <div className="space-y-4 p-6">
              <div className="rounded-2xl border border-[#e9e4f5] bg-[#faf8ff] p-4">
                <div className="flex items-center justify-between text-xs font-medium text-[#6e6785]">
                  <span>Course Curriculum</span>
                  <span className="text-[#6d28d9]">Structured Modules</span>
                </div>
                <div className="mt-3 space-y-2.5">
                  {["Section 1: Fundamentals", "Section 2: Core Practice", "Final Assessment & Certificate"].map(
                    (row, idx) => (
                      <div
                        key={row}
                        className="flex items-center gap-3 rounded-xl bg-white px-3.5 py-2.5 text-sm font-medium text-[#1b1433]"
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#f3effe] text-xs font-semibold text-[#6d28d9]">
                          {idx + 1}
                        </span>
                        <span className="truncate">{row}</span>
                      </div>
                    )
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-[#e9e4f5] bg-white p-4">
                  <ShieldCheckIcon className="h-5 w-5 text-[#157a49]" />
                  <p className="mt-2 text-sm font-semibold text-[#1b1433]">
                    Verified Records
                  </p>
                  <p className="mt-1 text-xs text-[#6e6785]">
                    Public certificate code check
                  </p>
                </div>
                <div className="rounded-2xl border border-[#e9e4f5] bg-white p-4">
                  <UsersIcon className="h-5 w-5 text-[#6d28d9]" />
                  <p className="mt-2 text-sm font-semibold text-[#1b1433]">
                    3 Focused Roles
                  </p>
                  <p className="mt-1 text-xs text-[#6e6785]">
                    Student, Teacher & Admin
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Courses */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-[#6d28d9]">
              Course Catalog
            </p>
            <h2 className="mt-1 text-3xl font-semibold text-[#1b1433]">
              Featured courses
            </h2>
          </div>
          <Link
            to="/catalog"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6d28d9] hover:underline"
          >
            Browse all courses
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>

        {loadingCourses ? (
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="lmx-card h-80 animate-pulse bg-white"
              />
            ))}
          </div>
        ) : featuredCourses.length === 0 ? (
          <div className="lmx-card mt-8 px-6 py-14 text-center">
            <h3 className="text-lg font-semibold text-[#1b1433]">
              Courses are coming soon
            </h3>
            <p className="mt-2 text-sm text-[#6e6785]">
              Create an account to explore new courses as instructors publish
              them.
            </p>
            <Link to="/register" className="lmx-btn-primary mt-5">
              Create Free Account
            </Link>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {featuredCourses.map((course) => (
              <Link
                key={course._id}
                to={`/catalog/${course._id}`}
                className="lmx-card group flex flex-col overflow-hidden transition hover:border-[#d5cce9] hover:shadow-md"
              >
                <CourseArtwork
                  title={course.title}
                  thumbnailUrl={course.thumbnailUrl}
                  category={course.category}
                  className="h-36"
                />
                <div className="flex flex-1 flex-col p-6">
                  <h3 className="text-lg font-semibold text-[#1b1433] group-hover:text-[#6d28d9]">
                    {course.title}
                  </h3>
                  <p className="mt-2 line-clamp-2 text-sm text-[#6e6785]">
                    {course.description}
                  </p>

                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-[#f2eefb] pt-4 text-xs text-[#6e6785]">
                    <span className="truncate font-medium text-[#4a4263]">
                      {course.instructorName}
                    </span>
                    <div className="flex shrink-0 items-center gap-3">
                      <span>{course.lessonCount} lessons</span>
                      {course.reviewCount > 0 && (
                        <span className="inline-flex items-center gap-1 font-medium text-[#1b1433]">
                          <StarIcon className="h-3.5 w-3.5 text-[#d97706]" />
                          {course.averageRating}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Platform Features */}
      <section className="border-y border-[#e9e4f5] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-[#6d28d9]">Capabilities</p>
            <h2 className="mt-1 text-3xl font-semibold text-[#1b1433]">
              Everything needed for reliable online learning
            </h2>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((feature) => (
              <div
                key={feature.title}
                className="rounded-3xl border border-[#e9e4f5] bg-[#faf8ff] p-6"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#6d28d9] shadow-xs">
                  {feature.icon}
                </span>
                <h3 className="mt-4 text-base font-semibold text-[#1b1433]">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-[#6e6785]">
                  {feature.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold text-[#6d28d9]">How it works</p>
          <h2 className="mt-1 text-3xl font-semibold text-[#1b1433]">
            From enrollment to verified certificate in three steps
          </h2>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {steps.map((item) => (
            <div key={item.step} className="lmx-card p-6">
              <span className="font-mono text-sm font-semibold text-[#6d28d9]">
                {item.step}
              </span>
              <h3 className="mt-3 text-lg font-semibold text-[#1b1433]">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-6 text-[#6e6785]">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Role Benefits */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="lmx-card p-8">
            <span className="inline-flex rounded-full bg-[#f3effe] px-3 py-1 text-xs font-semibold text-[#5b21b6]">
              For Students
            </span>
            <h3 className="mt-4 text-2xl font-semibold text-[#1b1433]">
              A calm, distraction-free workspace
            </h3>
            <ul className="mt-5 space-y-3 text-sm text-[#4a4263]">
              <li>• Structured curriculum sidebar with lesson completion status</li>
              <li>• Previous and next lesson navigation with video and notes</li>
              <li>• Timed quiz attempts with full personal attempt history</li>
              <li>• Verifiable certificates and course reviews after completion</li>
            </ul>
            <Link to="/register" className="lmx-btn-primary mt-6">
              Start Learning
            </Link>
          </div>

          <div className="lmx-card p-8">
            <span className="inline-flex rounded-full bg-[#eaf9f0] px-3 py-1 text-xs font-semibold text-[#157a49]">
              For Instructors
            </span>
            <h3 className="mt-4 text-2xl font-semibold text-[#1b1433]">
              Build courses and track progress cleanly
            </h3>
            <ul className="mt-5 space-y-3 text-sm text-[#4a4263]">
              <li>• Create, reorder, publish, unpublish, and safely archive courses</li>
              <li>• Attach lesson images, videos, or YouTube embeds seamlessly</li>
              <li>• Build multi-question quizzes with custom passing scores</li>
              <li>• Monitor enrollments, completion analytics, and announcements</li>
            </ul>
            <Link to="/register" className="lmx-btn-secondary mt-6">
              Request Teacher Access
            </Link>
          </div>
        </div>
      </section>

      {/* Certificate Verification CTA */}
      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="lmx-card flex flex-col items-start justify-between gap-6 bg-[#faf8ff] p-8 md:flex-row md:items-center">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-[#6d28d9] shadow-xs">
              <ShieldCheckIcon className="h-6 w-6" />
            </span>
            <div>
              <h2 className="text-xl font-semibold text-[#1b1433]">
                Verify a {APP_CONFIG.name} certificate
              </h2>
              <p className="mt-1 text-sm text-[#6e6785]">
                Recruiters and institutions can confirm any issued certificate
                instantly using its unique verification code.
              </p>
            </div>
          </div>
          <Link to="/certificates/verify" className="lmx-btn-primary shrink-0">
            Verify Certificate
          </Link>
        </div>
      </section>
    </div>
  );
};

export default LandingPage;
