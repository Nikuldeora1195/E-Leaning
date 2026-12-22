import { useContext } from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { AuthProvider } from "../context/AuthProvider";
import { AuthContext } from "../context/AuthContext";
import * as userApi from "../api/userApi";

vi.mock("../api/userApi", () => ({
  getMyProfile: vi.fn(),
}));

const makeJwt = (payload) => {
  const encode = (obj) => btoa(JSON.stringify(obj)).replace(/=/g, "");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.sig`;
};

const AuthProbe = () => {
  const { user, loading } = useContext(AuthContext);
  if (loading) return <div>Loading...</div>;
  return (
    <div>
      <span data-testid="role">{user?.role || "guest"}</span>
      <span data-testid="name">{user?.name || "none"}</span>
    </div>
  );
};

describe("AuthProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("clears expired tokens without calling profile API", async () => {
    localStorage.setItem(
      "token",
      makeJwt({ id: "u1", role: "student", exp: Math.floor(Date.now() / 1000) - 60 })
    );

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("role")).toHaveTextContent("guest");
    });
    expect(localStorage.getItem("token")).toBeNull();
    expect(userApi.getMyProfile).not.toHaveBeenCalled();
  });

  it("hydrates live role & profile from /users/me over stale JWT claims", async () => {
    localStorage.setItem(
      "token",
      makeJwt({
        id: "u2",
        name: "Old Name",
        role: "student",
        exp: Math.floor(Date.now() / 1000) + 3600,
      })
    );
    userApi.getMyProfile.mockResolvedValue({
      data: {
        _id: "u2",
        name: "Promoted Teacher",
        role: "teacher",
        teacherRequestStatus: "approved",
      },
    });

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("role")).toHaveTextContent("teacher");
    });
    expect(screen.getByTestId("name")).toHaveTextContent("Promoted Teacher");
  });
});
