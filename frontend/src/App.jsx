import { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import ProtectedRoute from "./components/protected/ProtectedRoute";
import Footer from "./components/common/Footer";
import { LoadingSpinner } from "./components/ui/StateBlocks";

// Route-level code splitting for faster initial load
const LandingPage = lazy(() => import("./pages/public/LandingPage"));
const PublicCourseCatalog = lazy(() => import("./pages/public/PublicCourseCatalog"));
const PublicCourseDetail = lazy(() => import("./pages/public/PublicCourseDetail"));
const VerifyCertificate = lazy(() => import("./pages/public/VerifyCertificate"));

const Login = lazy(() => import("./pages/auth/Login"));
const Register = lazy(() => import("./pages/auth/Register"));
const ForgotPassword = lazy(() => import("./pages/auth/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/auth/ResetPassword"));

const StudentDashboard = lazy(() => import("./pages/dashboard/StudentDashboard"));
const TeacherDashboard = lazy(() => import("./pages/dashboard/TeacherDashboard"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));

const CourseList = lazy(() => import("./pages/student/CourseList"));
const MyCourses = lazy(() => import("./pages/student/MyCourses"));
const CourseDetail = lazy(() => import("./pages/student/CourseDetail"));
const Announcements = lazy(() => import("./pages/student/Announcements"));
const QuizPage = lazy(() => import("./pages/student/QuizPage"));
const Certificate = lazy(() => import("./pages/student/Certificate"));
const MyCertificates = lazy(() => import("./pages/student/MyCertificates"));
const CourseAssignments = lazy(() => import("./pages/course/CourseAssignments"));

const TeacherCourses = lazy(() => import("./pages/teacher/MyCourses"));
const CreateCourse = lazy(() => import("./pages/teacher/CreateCourse"));
const EditCourse = lazy(() => import("./pages/teacher/EditCourse"));
const Students = lazy(() => import("./pages/teacher/Students"));
const CreateQuiz = lazy(() => import("./pages/teacher/CreateQuiz"));
const CreateAnnouncement = lazy(() => import("./pages/teacher/CreateAnnouncement"));

const CourseContent = lazy(() => import("./pages/course/CourseContent"));
const AddSection = lazy(() => import("./pages/course/AddSection"));

const AdminUsers = lazy(() => import("./pages/admin/AdminUsers"));
const AdminCourses = lazy(() => import("./pages/admin/AdminCourses"));

const ProfileSettings = lazy(() => import("./pages/account/ProfileSettings"));
const NotFound = lazy(() => import("./pages/NotFound"));

const RouteFallback = () => (
  <div className="min-h-screen bg-[#f8f7fb]">
    <LoadingSpinner className="min-h-screen" />
  </div>
);

function App() {
  return (
    <BrowserRouter>
      <div className="flex min-h-screen flex-col">
        <div className="flex-1">
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              {/* ================= PUBLIC ROUTES ================= */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/catalog" element={<PublicCourseCatalog />} />
              <Route path="/catalog/:id" element={<PublicCourseDetail />} />
              <Route path="/certificates/verify" element={<VerifyCertificate />} />
              <Route
                path="/certificates/verify/:code"
                element={<VerifyCertificate />}
              />

              {/* ================= AUTH ROUTES ================= */}
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password/:token" element={<ResetPassword />} />

              <Route
                path="/profile"
                element={
                  <ProtectedRoute allowedRoles={["student", "teacher", "admin"]}>
                    <ProfileSettings />
                  </ProtectedRoute>
                }
              />

              {/* ================= PROTECTED STUDENT ROUTES ================= */}
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute allowedRoles={["student"]}>
                    <StudentDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/courses"
                element={
                  <ProtectedRoute allowedRoles={["student"]}>
                    <CourseList />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/my-courses"
                element={
                  <ProtectedRoute allowedRoles={["student"]}>
                    <MyCourses />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/courses/:courseId/quiz"
                element={
                  <ProtectedRoute allowedRoles={["student"]}>
                    <QuizPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/courses/:courseId/assignments"
                element={
                  <ProtectedRoute allowedRoles={["student", "teacher", "admin"]}>
                    <CourseAssignments />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/certificates"
                element={
                  <ProtectedRoute allowedRoles={["student"]}>
                    <MyCertificates />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/certificate/enrollment/:enrollmentId"
                element={
                  <ProtectedRoute allowedRoles={["student", "admin"]}>
                    <Certificate />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/certificate/:courseTitle"
                element={
                  <ProtectedRoute allowedRoles={["student"]}>
                    <Certificate />
                  </ProtectedRoute>
                }
              />

              {/* ================= PROTECTED TEACHER ROUTES ================= */}
              <Route
                path="/teacher/dashboard"
                element={
                  <ProtectedRoute allowedRoles={["teacher"]}>
                    <TeacherDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/teacher/courses"
                element={
                  <ProtectedRoute allowedRoles={["teacher"]}>
                    <TeacherCourses />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/teacher/courses/create"
                element={
                  <ProtectedRoute allowedRoles={["teacher"]}>
                    <CreateCourse />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/teacher/courses/:id/edit"
                element={
                  <ProtectedRoute allowedRoles={["teacher"]}>
                    <EditCourse />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/teacher/students"
                element={
                  <ProtectedRoute allowedRoles={["teacher"]}>
                    <Students />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/teacher/course/:courseId/quiz/create"
                element={
                  <ProtectedRoute allowedRoles={["teacher"]}>
                    <CreateQuiz />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/teacher/course/:courseId/assignments"
                element={
                  <ProtectedRoute allowedRoles={["teacher"]}>
                    <CourseAssignments />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/teacher/announcements/create"
                element={
                  <ProtectedRoute allowedRoles={["teacher", "admin"]}>
                    <CreateAnnouncement />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/courses/:courseId/add-section"
                element={
                  <ProtectedRoute allowedRoles={["teacher"]}>
                    <AddSection />
                  </ProtectedRoute>
                }
              />

              {/* ================= ADMIN ROUTES ================= */}
              <Route
                path="/admin/dashboard"
                element={
                  <ProtectedRoute allowedRoles={["admin"]}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/users"
                element={
                  <ProtectedRoute allowedRoles={["admin"]}>
                    <AdminUsers />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/courses"
                element={
                  <ProtectedRoute allowedRoles={["admin"]}>
                    <AdminCourses />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/course/:courseId/assignments"
                element={
                  <ProtectedRoute allowedRoles={["admin"]}>
                    <CourseAssignments />
                  </ProtectedRoute>
                }
              />

              {/* ================= SHARED ROUTES ================= */}
              <Route
                path="/announcements"
                element={
                  <ProtectedRoute allowedRoles={["student", "teacher", "admin"]}>
                    <Announcements />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/courses/:id"
                element={
                  <ProtectedRoute allowedRoles={["student", "teacher", "admin"]}>
                    <CourseDetail />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/courses/:courseId/content"
                element={
                  <ProtectedRoute allowedRoles={["student", "teacher", "admin"]}>
                    <CourseContent />
                  </ProtectedRoute>
                }
              />

              {/* 404 Route */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </div>

        <Footer />
      </div>
    </BrowserRouter>
  );
}

export default App;
