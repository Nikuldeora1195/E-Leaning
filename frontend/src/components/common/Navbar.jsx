import { Link, useLocation, useNavigate } from "react-router-dom";
import { useContext, useEffect, useMemo, useState } from "react";
import { AuthContext } from "../../context/AuthContext";
import { APP_CONFIG } from "../../config/brand";
import {
  AwardIcon,
  BookIcon,
  CloseIcon,
  CompassIcon,
  DashboardIcon,
  LogOutIcon,
  MegaphoneIcon,
  MenuIcon,
  UserIcon,
  UsersIcon,
} from "../ui/Icons";

const Navbar = () => {
  const { user, logout } = useContext(AuthContext);
  const location = useLocation();
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const links = useMemo(() => {
    if (user?.role === "admin") {
      return [
        { to: "/admin/dashboard", label: "Dashboard", icon: <DashboardIcon className="h-4 w-4" /> },
        { to: "/admin/users", label: "Users", icon: <UsersIcon className="h-4 w-4" /> },
        { to: "/admin/courses", label: "Courses", icon: <BookIcon className="h-4 w-4" /> },
        { to: "/announcements", label: "Announcements", icon: <MegaphoneIcon className="h-4 w-4" /> },
        { to: "/profile", label: "Profile", icon: <UserIcon className="h-4 w-4" /> },
      ];
    }

    if (user?.role === "teacher") {
      return [
        { to: "/teacher/dashboard", label: "Dashboard", icon: <DashboardIcon className="h-4 w-4" /> },
        { to: "/teacher/courses", label: "Courses", icon: <BookIcon className="h-4 w-4" /> },
        { to: "/teacher/students", label: "Students", icon: <UsersIcon className="h-4 w-4" /> },
        { to: "/teacher/announcements/create", label: "Announcements", icon: <MegaphoneIcon className="h-4 w-4" /> },
        { to: "/profile", label: "Profile", icon: <UserIcon className="h-4 w-4" /> },
      ];
    }

    return [
      { to: "/dashboard", label: "Dashboard", icon: <DashboardIcon className="h-4 w-4" /> },
      { to: "/courses", label: "Browse Courses", icon: <CompassIcon className="h-4 w-4" /> },
      { to: "/my-courses", label: "My Learning", icon: <BookIcon className="h-4 w-4" /> },
      { to: "/certificates", label: "Certificates", icon: <AwardIcon className="h-4 w-4" /> },
      { to: "/announcements", label: "Announcements", icon: <MegaphoneIcon className="h-4 w-4" /> },
      { to: "/profile", label: "Profile", icon: <UserIcon className="h-4 w-4" /> },
    ];
  }, [user?.role]);

  useEffect(() => {
    if (!isMobileMenuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleEsc = (e) => {
      if (e.key === "Escape") setIsMobileMenuOpen(false);
    };
    document.addEventListener("keydown", handleEsc);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleEsc);
    };
  }, [isMobileMenuOpen]);

  const handleLogout = () => {
    setIsMobileMenuOpen(false);
    logout();
    navigate("/login");
  };

  const isActive = (path) => location.pathname === path;
  const homeRoute =
    user?.role === "admin"
      ? "/admin/dashboard"
      : user?.role === "teacher"
      ? "/teacher/dashboard"
      : "/dashboard";

  const closeMenu = () => setIsMobileMenuOpen(false);

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col">
      <Link
        to={homeRoute}
        onClick={closeMenu}
        className="flex items-center gap-3 rounded-2xl border border-[#e9e4f5] bg-white p-4"
      >
        <img
          src={APP_CONFIG.logoUrl}
          alt={`${APP_CONFIG.name} logo`}
          className="h-10 w-10 rounded-xl object-cover"
        />
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-[#1b1433]">
            {APP_CONFIG.name}
          </p>
          <p className="truncate text-xs text-[#6e6785]">
            {user?.role === "admin"
              ? "Admin Workspace"
              : user?.role === "teacher"
              ? "Instructor Workspace"
              : "Student Workspace"}
          </p>
        </div>
      </Link>

      <nav aria-label="Sidebar" className="mt-6 flex-1 space-y-1.5">
        {links.map((link) => (
          <Link
            key={link.to}
            to={link.to}
            onClick={closeMenu}
            className={`flex items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-medium transition ${
              isActive(link.to)
                ? "bg-[#6d28d9] text-white"
                : "text-[#4a4263] hover:bg-[#f3effe] hover:text-[#1b1433]"
            }`}
          >
            {link.icon}
            <span className="truncate">{link.label}</span>
          </Link>
        ))}
      </nav>

      <div className="mt-6 rounded-2xl border border-[#e9e4f5] bg-white p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f3effe] text-sm font-semibold text-[#6d28d9]">
            {user?.name?.charAt(0).toUpperCase() || "U"}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#1b1433]">
              {user?.name || "User"}
            </p>
            <p className="truncate text-xs text-[#6e6785]">
              {user?.email || ""}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="mt-3.5 flex w-full items-center justify-center gap-2 rounded-xl border border-[#e9e4f5] px-4 py-2.5 text-sm font-medium text-[#b42318] transition hover:bg-[#fef2f2]"
        >
          <LogOutIcon className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <>
      <div className="fixed left-0 right-0 top-0 z-40 border-b border-[#e9e4f5] bg-white/95 backdrop-blur md:hidden print:hidden">
        <div className="flex h-16 items-center justify-between px-4">
          <Link to={homeRoute} className="flex items-center gap-2.5">
            <img
              src={APP_CONFIG.logoUrl}
              alt={`${APP_CONFIG.name} logo`}
              className="h-9 w-9 rounded-xl object-cover"
            />
            <span className="text-base font-semibold text-[#1b1433]">
              {APP_CONFIG.name}
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#e9e4f5] text-[#1b1433]"
            aria-label={isMobileMenuOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={isMobileMenuOpen}
          >
            {isMobileMenuOpen ? (
              <CloseIcon className="h-5 w-5" />
            ) : (
              <MenuIcon className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

      <aside className="hidden w-64 shrink-0 border-r border-[#e9e4f5] bg-[#fbfaff] p-5 md:block lg:w-72 print:hidden">
        <div className="sticky top-5 h-[calc(100vh-2.5rem)]">
          {renderSidebarContent()}
        </div>
      </aside>

      <div
        className={`fixed inset-0 z-50 md:hidden ${
          isMobileMenuOpen ? "pointer-events-auto" : "pointer-events-none"
        }`}
      >
        <button
          type="button"
          aria-label="Close navigation overlay"
          onClick={closeMenu}
          className={`absolute inset-0 bg-[#1b1433]/35 transition-opacity ${
            isMobileMenuOpen ? "opacity-100" : "opacity-0"
          }`}
        />

        <aside
          aria-label="Mobile sidebar"
          className={`relative z-10 h-full w-72 max-w-[85vw] bg-[#fbfaff] p-5 shadow-xl transition-transform ${
            isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          {renderSidebarContent()}
        </aside>
      </div>
    </>
  );
};

export default Navbar;
