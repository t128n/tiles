import { describe, expect, test } from "vitest"
import { formatStars } from "./feedMeta"

describe("feed meta", () => {
  test("formats star counts for scanning", () => {
    expect(formatStars(0)).toBe("0")
    expect(formatStars(999)).toBe("999")
    expect(formatStars(1000)).toBe("1k")
    expect(formatStars(2700)).toBe("2.7k")
    expect(formatStars(42000)).toBe("42k")
  })
})
