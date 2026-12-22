import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Pagination from "../components/ui/Pagination";
import CourseArtwork from "../components/ui/CourseArtwork";
import ConfirmModal from "../components/ui/ConfirmModal";
import {
  EmptyState,
  ErrorBanner,
  LoadingSpinner,
} from "../components/ui/StateBlocks";

describe("Core UI Components", () => {
  it("Pagination renders controls and handles page changes accurately", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();

    const { rerender } = render(
      <Pagination
        pagination={{
          page: 1,
          limit: 9,
          total: 9,
          totalPages: 1,
          hasPrevPage: false,
          hasNextPage: false,
        }}
        onPageChange={onPageChange}
      />
    );
    expect(screen.queryByRole("navigation", { name: "Pagination" })).toBeNull();

    rerender(
      <Pagination
        pagination={{
          page: 2,
          limit: 10,
          total: 25,
          totalPages: 3,
          hasPrevPage: true,
          hasNextPage: true,
        }}
        onPageChange={onPageChange}
      />
    );

    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Previous" }));
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(onPageChange).toHaveBeenNthCalledWith(1, 1);
    expect(onPageChange).toHaveBeenNthCalledWith(2, 3);
  });

  it("CourseArtwork falls back cleanly when thumbnail fails to load", () => {
    render(
      <CourseArtwork
        title="System Design"
        thumbnailUrl="https://broken.example.com/missing.png"
        category="development"
      />
    );

    const img = screen.getByAltText("System Design");
    fireEvent.error(img);
    expect(screen.queryByAltText("System Design")).toBeNull();
    expect(screen.getByText("SD")).toBeInTheDocument();
    expect(screen.getByText("Web & Software Development")).toBeInTheDocument();
  });

  it("ConfirmModal handles confirm, cancel, and Escape key", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <ConfirmModal
        open={true}
        title="Archive course?"
        message="Historical data stays preserved."
        confirmLabel="Archive"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Archive" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("StateBlocks render loading, retryable error, and empty states", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(
      <>
        <LoadingSpinner />
        <ErrorBanner message="Network error" onRetry={onRetry} />
        <EmptyState title="Nothing here" description="Try another filter." />
      </>
    );

    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Network error");
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Nothing here")).toBeInTheDocument();
  });
});
