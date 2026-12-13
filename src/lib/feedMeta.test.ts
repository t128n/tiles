import { describe, expect, test } from "vitest"
import { formatStars, summarizeGithubErrors } from "./feedMeta"

describe("feed meta", () => {
  test("formats star counts for scanning", () => {
    expect(formatStars(0)).toBe("0")
    expect(formatStars(999)).toBe("999")
    expect(formatStars(1000)).toBe("1k")
    expect(formatStars(2700)).toBe("2.7k")
    expect(formatStars(42000)).toBe("42k")
  })

  test("summarises no GitHub errors as empty text", () => {
    expect(summarizeGithubErrors([])).toBe("")
  })

  test("merges the same failure across owners into one sentence naming them", () => {
    expect(
      summarizeGithubErrors([
        { owner: "alice", message: "Couldn’t reach GitHub." },
        { owner: "bob", message: "Couldn’t reach GitHub." },
        { owner: "carol", message: "Couldn’t reach GitHub." },
      ]),
    ).toBe("Couldn’t reach GitHub for alice, bob and carol.")
  })

  test("names a single failing owner and de-duplicates repeats", () => {
    expect(
      summarizeGithubErrors([
        { owner: "alice", message: "Couldn’t reach GitHub." },
        { owner: "alice", message: "Couldn’t reach GitHub." },
      ]),
    ).toBe("Couldn’t reach GitHub for alice.")
    expect(
      summarizeGithubErrors([
        { owner: "alice", message: "GitHub returned 403." },
        { owner: "bob", message: "GitHub returned 403." },
      ]),
    ).toBe("GitHub returned 403 for alice and bob.")
  })

  test("keeps a message that already names its owner unchanged", () => {
    expect(
      summarizeGithubErrors([
        { owner: "bob", message: "Unknown GitHub owner “bob”." },
      ]),
    ).toBe("Unknown GitHub owner “bob”.")
  })

  test("keeps distinct messages distinct", () => {
    expect(
      summarizeGithubErrors([
        { owner: "alice", message: "Couldn’t reach GitHub." },
        { owner: "bob", message: "Unknown GitHub owner “bob”." },
      ]),
    ).toBe("Couldn’t reach GitHub for alice. Unknown GitHub owner “bob”.")
  })
})
