import { useContext, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AuthContext } from "../../context/AuthContext";
import { APP_CONFIG } from "../../config/brand";
import { CloseIcon, MenuIcon } from "../ui/Icons";

const getHomeRoute = (role) => {
  if (role === "admin") return "/admin/dashboard";
  if (role === "teacher") return "/teacher/dashboard";
  return "/dashboard";
};

const PublicNavbar = () => {
  const { user } = useContext(AuthContext);
  const location = useLocation();
  const [open, setOpen] = useState(false);

  const navItems = [
    { to: "/catalog", label: "Explore Courses" },
    { to: "/certificates/verify", label: "Verify Certificate" },
  ];

  const isActive = (path) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  return (
    <header className="sticky top-0 z-40 border-b border-[#e9e4f5] bg-white/95 backdrop-blur print:hidden">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="flex items-center gap-2.5"
          onClick={() => setOpen(false)}
        >
          <img
            src={APP_CONFIG.logoUrl}
            alt={`${APP_CONFIG.name} logo`}
            className="h-9 w-9 rounded-xl object-cover"
          />
          <span className="text-lg font-semibold text-[#1b1433]">
            {APP_CONFIG.name}
          </span>
        </Link>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-1 md:flex"
        >
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                isActive(item.to)
                  ? "bg-[#f3effe] text-[#6d28d9]"
                  : "text-[#4a4263] hover:bg-[#faf8ff] hover:text-[#1b1433]"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <Link
              to={getHomeRoute(user.role)}
              className="lmx-btn-primary py-2.5"
            >
              Go to Dashboard
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-full px-4 py-2 text-sm font-semibold text-[#4a4263] transition hover:text-[#6d28d9]"
              >
                Sign In
              </Link>
              <Link to="/register" className="lmx-btn-primary py-2.5">
                Get Started
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#e9e4f5] text-[#1b1433] md:hidden"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
        >
          {open ? (
            <CloseIcon className="h-5 w-5" />
          ) : (
            <MenuIcon className="h-5 w-5" />
          )}
        </button>
      </div>

      {open && (
        <div className="border-t border-[#e9e4f5] bg-white px-4 pb-5 pt-3 md:hidden">
          <div className="flex flex-col gap-1">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setOpen(false)}
                className={`rounded-xl px-4 py-2.5 text-sm font-medium ${
                  isActive(item.to)
                    ? "bg-[#f3effe] text-[#6d28d9]"
                    : "text-[#4a4263]"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>
          <div className="mt-4 flex flex-col gap-2 border-t border-[#f2eefb] pt-4">
            {user ? (
              <Link
                to={getHomeRoute(user.role)}
                onClick={() => setOpen(false)}
                className="lmx-btn-primary w-full"
              >
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setOpen(false)}
                  className="lmx-btn-secondary w-full"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  onClick={() => setOpen(false)}
                  className="lmx-btn-primary w-full"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

export default PublicNavbar;
