import { isValidElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/fonts", () => ({ fontVariables: "" }));
vi.mock("@/app/globals.css", () => ({}));

const { HumanCheck } = await import("@/components/human-check");
const { default: EmbedLayout } = await import("@/app/embed/layout");

const contains = (node: ReactNode, type: unknown): boolean => {
  if (Array.isArray(node)) return node.some((n) => contains(n, type));
  if (!isValidElement(node)) return false;
  if (node.type === type) return true;
  return contains((node.props as { children?: ReactNode }).children, type);
};

describe("/embed/chat", () => {
  it("answers proof-of-work challenges like the main site", () => {
    expect(contains(EmbedLayout({ children: null }), HumanCheck)).toBe(true);
  });
});
