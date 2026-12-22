import { useContext } from "react";
import { Link } from "react-router-dom";
import { AuthContext } from "../../context/AuthContext";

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
          { to: "/login", label: "Login" },
          { to: "/register", label: "Register" },
          { to: "/certificates/verify", label: "Verify Certificate" },
        ];

  return (
    <footer className="mt-auto border-t border-[#ece8f7] bg-white print:hidden">
      <div className="mx-auto max-w-7xl px-6 py-10">
        <div className="grid gap-8 md:grid-cols-3">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <img
                src="/learnmax.png"
                alt="LearnMax logo"
                className="h-10 w-10 rounded-2xl object-cover"
              />
              <div>
                <p className="text-lg font-semibold text-[#1f1637]">LearnMax</p>
                <p className="text-sm text-[#7a7392]">
                  E-learning platform by Nikul Kumar
                </p>
              </div>
            </div>
            <p className="max-w-sm text-sm leading-6 text-[#6b6680]">
              Learn, manage courses, and keep teaching and learning in one clean
              workspace.
            </p>
          </div>

          <div>
            <h4 className="text-sm font-semibold uppercase tracking-wide text-[#1f1637]">
              Quick Links
            </h4>
            <div className="mt-4 flex flex-col gap-2 text-sm text-[#6b6680]">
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
            <h4 className="text-sm font-semibold uppercase tracking-wide text-[#1f1637]">
              Verification & Support
            </h4>
            <div className="mt-4 flex flex-col gap-2 text-sm text-[#6b6680]">
              <Link to="/certificates/verify" className="hover:text-[#6d28d9]">
                Verify a Certificate
              </Link>
              {user && (
                <Link to="/profile" className="hover:text-[#6d28d9]">
                  Profile Settings
                </Link>
              )}
              <p>Teacher access is managed by admin approval.</p>
            </div>
          </div>
        </div>

        <div className="mt-8 border-t border-[#f2eefb] pt-5 text-sm text-[#7a7392]">
          <p>&copy; {currentYear} LearnMax. E-learning platform by Nikul Kumar.</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
