import { describe, expect, test } from "bun:test";
import { agentTakesProduct } from "./product-fit";

describe("agentTakesProduct", () => {
  test("empty or missing list takes every product", () => {
    expect(agentTakesProduct([], "a")).toBe(true);
    expect(agentTakesProduct(undefined, "a")).toBe(true);
  });
  test("a case with no product goes to anyone", () => {
    expect(agentTakesProduct(["a"], null)).toBe(true);
  });
  test("limited list only takes its products", () => {
    expect(agentTakesProduct(["a", "b"], "b")).toBe(true);
    expect(agentTakesProduct(["a", "b"], "c")).toBe(false);
  });
});
