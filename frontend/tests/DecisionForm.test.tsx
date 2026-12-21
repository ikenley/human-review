import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import DecisionForm from "../src/review/DecisionForm";
import type { Review } from "../src/types";
import { pendingReview } from "./helpers";

const LINES = ["Line one", "Line two", "Line three", "Line four"];

const linesReview = (ui_schema?: Review["ui_schema"]) =>
  pendingReview({
    response_schema: {
      type: "object",
      properties: {
        lines: {
          type: "array",
          title: "Lines",
          minItems: 4,
          maxItems: 4,
          items: { type: "string", minLength: 1 },
          default: LINES,
        },
      },
      required: ["lines"],
    },
    ui_schema,
  });

const NO_TOOLBAR = {
  lines: {
    "ui:options": { addable: false, orderable: false, removable: false },
  },
};

/** The MUI Grid item wrapping the array item's input. */
const gridItemOf = (input: HTMLElement) =>
  input.closest<HTMLElement>(".MuiGrid-root:not(.MuiGrid-container)");

const renderForm = (review: Review) => {
  const onConfirm = vi.fn(async () => {});
  render(<DecisionForm review={review} onConfirm={onConfirm} />);
  return onConfirm;
};

describe("array items", () => {
  test("span the full row when there is no toolbar (e.g. on a phone)", () => {
    renderForm(linesReview(NO_TOOLBAR));

    const item = gridItemOf(screen.getByDisplayValue("Line one"));
    expect(item).toHaveClass("MuiGrid-grid-xs-12");
    expect(item).not.toHaveClass("MuiGrid-grid-xs-8");
  });

  test("keep room for the toolbar when it is shown", () => {
    renderForm(linesReview());

    const item = gridItemOf(screen.getByDisplayValue("Line one"));
    expect(item).toHaveClass("MuiGrid-grid-xs-8");
  });

  test("still honor a size set by the review's ui_schema", () => {
    renderForm(
      linesReview({
        lines: {
          ...NO_TOOLBAR.lines,
          // Item templates get the uiSchema of the array's `items`
          items: {
            "ui:options": {
              mui: { rjsfSlotProps: { arrayItemGridItem: { size: 6 } } },
            },
          },
        },
      }),
    );

    const item = gridItemOf(screen.getByDisplayValue("Line one"));
    expect(item).toHaveClass("MuiGrid-grid-xs-6");
  });

  test("submit their (edited) values unchanged", async () => {
    const user = userEvent.setup();
    const onConfirm = renderForm(linesReview(NO_TOOLBAR));

    const second = screen.getByDisplayValue("Line two");
    await user.clear(second);
    await user.type(second, "Edited");
    await user.click(screen.getByRole("button", { name: "Approve" }));

    expect(onConfirm).toHaveBeenCalledWith({
      api_version: "1",
      decision: "APPROVE",
      response: { lines: ["Line one", "Edited", "Line three", "Line four"] },
    });
  });
});
