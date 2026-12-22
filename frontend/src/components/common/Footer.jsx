import { useContext } from "react";
import { Link } from "react-router-dom";
import { AuthContext } from "../../context/AuthContext";
import { APP_CONFIG } from "../../config/brand";

const Footer = () => {
  const currentYear = new Date().getFullYear();
  const { user } = useContext(AuthContext);

  const quickLinks =
    user?.role === "admin"
      ? [
          { to: "/admin/dashboard", label: "Admin Dashboard" },
          { to: "/admin/users", label: "Manage Users" },
          { to: "/admin/courses", label: "Manage Courses" },
          { to: "/announcements", label: "Announcements" },
        ]
      : user?.role === "teacher"
      ? [
          { to: "/teacher/dashboard", label: "Teacher Dashboard" },
          { to: "/teacher/courses", label: "My Courses" },
          { to: "/teacher/students", label: "Students" },
          { to: "/announcements", label: "Announcements" },
        ]
      : user?.role === "student"
      ? [
          { to: "/dashboard", label: "Dashboard" },
          { to: "/courses", label: "Browse Courses" },
          { to: "/my-courses", label: "My Learning" },
          { to: "/announcements", label: "Announcements" },
        ]
      : [
          { to: "/", label: "Home" },
          { to: "/catalog", label: "Explore Courses" },
          { to: "/login", label: "Sign In" },
          { to: "/register", label: "Get Started" },
        ];

  return (
    <footer className="mt-auto border-t border-[#e9e4f5] bg-white print:hidden">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-3">
          <div className="space-y-3">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <img
                src={APP_CONFIG.logoUrl}
                alt={`${APP_CONFIG.name} logo`}
                className="h-9 w-9 rounded-xl object-cover"
              />
              <div>
                <p className="text-base font-semibold text-[#1b1433]">
                  {APP_CONFIG.name}
                </p>
                <p className="text-xs text-[#6e6785]">{APP_CONFIG.tagline}</p>
              </div>
            </Link>
            <p className="max-w-sm text-sm leading-6 text-[#6e6785]">
              {APP_CONFIG.description}
            </p>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#1b1433]">
              Navigation
            </h4>
            <div className="mt-4 flex flex-col gap-2 text-sm text-[#6e6785]">
              {quickLinks.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className="hover:text-[#6d28d9]"
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#1b1433]">
              Verification & Access
            </h4>
            <div className="mt-4 flex flex-col gap-2 text-sm text-[#6e6785]">
              <Link to="/certificates/verify" className="hover:text-[#6d28d9]">
                Verify a Certificate
              </Link>
              <Link to="/catalog" className="hover:text-[#6d28d9]">
                Public Course Catalog
              </Link>
              {user && (
                <Link to="/profile" className="hover:text-[#6d28d9]">
                  Profile Settings
                </Link>
              )}
              <p className="text-xs text-[#6e6785]">
                Instructor accounts are enabled through admin approval.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-8 border-t border-[#f2eefb] pt-5 text-xs text-[#6e6785]">
          <p>
            &copy; {currentYear} {APP_CONFIG.name}. {APP_CONFIG.tagline}.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
