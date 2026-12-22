import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import CourseAssignments from "../pages/course/CourseAssignments";
import QuizPage from "../pages/student/QuizPage";
import * as assignmentApi from "../api/assignmentApi";
import * as courseApi from "../api/courseApi";

vi.mock("react-hot-toast", () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
    loading: vi.fn(() => "toast-id"),
  },
}));

vi.mock("../components/common/Navbar", () => ({
  default: () => <nav data-testid="mock-navbar" />,
}));

vi.mock("../api/assignmentApi", () => ({
  getCourseAssignments: vi.fn(),
  submitAssignment: vi.fn(),
  createAssignment: vi.fn(),
  updateAssignment: vi.fn(),
  togglePublishAssignment: vi.fn(),
  archiveAssignment: vi.fn(),
  getAssignmentSubmissions: vi.fn(),
  gradeSubmission: vi.fn(),
  downloadAssignmentAttachment: vi.fn(),
  downloadSubmissionAttachment: vi.fn(),
}));

vi.mock("../api/courseApi", () => ({
  getQuizByCourse: vi.fn(),
  getMyQuizAttempts: vi.fn(),
  submitQuiz: vi.fn(),
}));

describe("Critical Learning Workflows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("CourseAssignments validates empty student submissions and shows graded feedback", async () => {
    const user = userEvent.setup();
    const futureDue = new Date(Date.now() + 86400000 * 3).toISOString();

    assignmentApi.getCourseAssignments.mockResolvedValue({
      data: {
        course: { _id: "c1", title: "Demo Course" },
        assignments: [
          {
            _id: "a1",
            title: "API Spec",
            instructions: "Submit REST notes.",
            dueDate: futureDue,
            maxMarks: 50,
            allowResubmission: true,
            isPublished: true,
            isPastDue: false,
            hasAttachment: false,
            mySubmission: null,
          },
          {
            _id: "a2",
            title: "Graded Task",
            instructions: "Completed task.",
            dueDate: futureDue,
            maxMarks: 100,
            allowResubmission: true,
            isPublished: true,
            isPastDue: false,
            hasAttachment: false,
            mySubmission: {
              _id: "s2",
              status: "graded",
              marksAwarded: 88,
              feedback: "Clear analysis.",
              submittedAt: new Date().toISOString(),
              textResponse: "My solution.",
              hasAttachment: false,
            },
          },
        ],
      },
    });
    assignmentApi.submitAssignment.mockResolvedValue({ data: {} });

    render(
      <AuthContext.Provider value={{ user: { id: "s1", role: "student", name: "Alex" } }}>
        <MemoryRouter initialEntries={["/courses/c1/assignments"]}>
          <Routes>
            <Route
              path="/courses/:courseId/assignments"
              element={<CourseAssignments />}
            />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    await waitFor(() => {
      expect(screen.getByText("API Spec")).toBeInTheDocument();
    });

    // Graded task shows marks & feedback
    expect(screen.getByText(/Awarded Marks: 88 \/ 100/)).toBeInTheDocument();
    expect(screen.getByText(/Clear analysis\./)).toBeInTheDocument();

    // Empty submission should NOT call API
    await user.click(screen.getByRole("button", { name: "Submit Assignment" }));
    expect(assignmentApi.submitAssignment).not.toHaveBeenCalled();

    // Typing a response and submitting triggers API
    await user.type(
      screen.getByPlaceholderText(/Write your solution summary/i),
      "OpenAPI 3.1 draft complete."
    );
    await user.click(screen.getByRole("button", { name: "Submit Assignment" }));

    await waitFor(() => {
      expect(assignmentApi.submitAssignment).toHaveBeenCalledTimes(1);
    });
  });

  it("QuizPage allows selecting options and submitting answers", async () => {
    const user = userEvent.setup();
    courseApi.getQuizByCourse.mockResolvedValue({
      data: {
        _id: "q1",
        title: "JS Basics Quiz",
        passingScore: 60,
        questions: [
          {
            question: "Which keyword defines a constant?",
            options: ["var", "const"],
          },
        ],
      },
    });
    courseApi.getMyQuizAttempts.mockResolvedValue({ data: [] });
    courseApi.submitQuiz.mockResolvedValue({
      data: {
        score: 1,
        total: 1,
        percentage: 100,
        passed: true,
        passingScore: 60,
      },
    });

    render(
      <MemoryRouter initialEntries={["/courses/c1/quiz"]}>
        <Routes>
          <Route path="/courses/:courseId/quiz" element={<QuizPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("JS Basics Quiz")).toBeInTheDocument();
    });

    await user.click(screen.getByText("const"));
    await user.click(screen.getByRole("button", { name: /Submit Quiz/i }));

    await waitFor(() => {
      expect(courseApi.submitQuiz).toHaveBeenCalledWith({
        quizId: "q1",
        answers: [1],
      });
    });
  });
});
