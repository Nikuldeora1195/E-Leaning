import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ProtectedRoute from "../components/protected/ProtectedRoute";
import { AuthContext } from "../context/AuthContext";

const renderWithAuth = ({ user, loading = false, allowedRoles = ["admin"] }) =>
  render(
    <AuthContext.Provider value={{ user, loading }}>
      <MemoryRouter initialEntries={["/protected"]}>
        <Routes>
          <Route
            path="/protected"
            element={
              <ProtectedRoute allowedRoles={allowedRoles}>
                <div>Protected Content</div>
              </ProtectedRoute>
            }
          />
          <Route path="/login" element={<div>Login Page</div>} />
          <Route path="/dashboard" element={<div>Student Home</div>} />
          <Route path="/teacher/dashboard" element={<div>Teacher Home</div>} />
          <Route path="/admin/dashboard" element={<div>Admin Home</div>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );

describe("ProtectedRoute", () => {
  it("redirects unauthenticated visitors to /login", () => {
    renderWithAuth({ user: null });
    expect(screen.getByText("Login Page")).toBeInTheDocument();
  });

  it("redirects mismatched roles to their role-appropriate dashboard", () => {
    renderWithAuth({ user: { role: "admin" }, allowedRoles: ["student"] });
    expect(screen.getByText("Admin Home")).toBeInTheDocument();

    renderWithAuth({ user: { role: "teacher" }, allowedRoles: ["admin"] });
    expect(screen.getByText("Teacher Home")).toBeInTheDocument();

    renderWithAuth({ user: { role: "student" }, allowedRoles: ["teacher"] });
    expect(screen.getByText("Student Home")).toBeInTheDocument();
  });

  it("renders protected content when role is authorized", () => {
    renderWithAuth({ user: { role: "admin" }, allowedRoles: ["admin"] });
    expect(screen.getByText("Protected Content")).toBeInTheDocument();
  });
});
