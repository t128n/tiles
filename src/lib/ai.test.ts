import { describe, expect, test } from "vitest"
import {
  AI_PROVIDERS,
  DEFAULT_AI_PROMPTS,
  PROMPT_VARIABLES_BY_STREAM,
  aiLinkTitle,
  aiProvider,
  buildAiLink,
  customDeepLinkError,
  githubVariables,
  hnVariables,
  releaseTag,
  validateAiPrompt,
  validCustomUrl,
} from "./ai"
import type { GithubItem } from "./github"

const story = {
  id: "1",
  title: 'Show HN: A "tiny" SQLite wrapper',
  url: "https://example.com/story",
  points: 120,
  comments: 44,
  createdAt: 0,
}

const release: GithubItem = {
  id: "release:acme/lib:v2.0.0",
  kind: "release",
  owner: "acme",
  repo: "lib",
  title: "Lib 2.0",
  url: "https://github.com/acme/lib/releases/tag/v2.0.0",
  createdAt: "2026-11-13T00:00:00Z",
  previousTag: "v1.9.0",
}

function promptOf(href: string): string {
  return new URL(href).searchParams.get("q") ?? ""
}

describe("AI deep links", () => {
  test("every preset points at an http(s) host", () => {
    for (const provider of AI_PROVIDERS) {
      if (!provider.url) continue
      expect(new URL(provider.url.replace("{{ prompt }}", "x")).protocol).toBe(
        "https:",
      )
    }
  })

  test("renders the Hacker News prompt into the Duck.ai link", async () => {
    const link = await buildAiLink({
      providerId: "duck",
      customUrl: "",
      template: DEFAULT_AI_PROMPTS.hn,
      variables: hnVariables(story),
    })
    expect(link.error).toBeNull()
    expect(link.href).toContain("https://duckduckgo.com/?q=")
    expect(link.href).toContain("&ia=chat")
    const prompt = promptOf(link.href)
    expect(prompt).toContain("Read \"Show HN: A 'tiny' SQLite wrapper\"")
    expect(prompt).toContain("(https://example.com/story)")
    expect(prompt).toContain("https://news.ycombinator.com/item?id=1")
    expect(prompt.split("\n")[0]).toBe(
      `Read "Show HN: A 'tiny' SQLite wrapper" (https://example.com/story) and its Hacker News thread https://news.ycombinator.com/item?id=1. Answer in exactly this template, no preamble, no headings before it:`,
    )
    expect(prompt).toContain("**Bottom line**")
    expect(prompt).toContain("**Skeptic**")
    expect(link.copyPrompt).toBe(false)
  })

  test("uses the chosen provider's deep link", async () => {
    const link = await buildAiLink({
      providerId: "chatgpt",
      customUrl: "",
      template: DEFAULT_AI_PROMPTS.repo,
      variables: githubVariables(release),
    })
    expect(link.href.startsWith("https://chatgpt.com/?q=")).toBe(true)
    expect(promptOf(link.href)).toContain("https://github.com/acme/lib")
  })

  test("renders the repo prompt's first line without glued words", async () => {
    const link = await buildAiLink({
      providerId: "duck",
      customUrl: "",
      template: DEFAULT_AI_PROMPTS.repo,
      variables: githubVariables({
        ...release,
        kind: "repository",
        url: "https://github.com/acme/lib",
      }),
    })
    expect(promptOf(link.href).split("\n")[0]).toBe(
      "Read https://github.com/acme/lib. Answer in exactly this template, no preamble, no headings before it:",
    )
  })

  test("pins the release prompt to the compare range", async () => {
    const link = await buildAiLink({
      providerId: "claude",
      customUrl: "",
      template: DEFAULT_AI_PROMPTS.release,
      variables: githubVariables(release),
    })
    const prompt = promptOf(link.href)
    // knap eats whitespace after {% if %}; the space must survive before "and".
    expect(prompt.split("\n")[0]).toBe(
      "Read https://github.com/acme/lib/releases/tag/v2.0.0 and the changes since v1.9.0: https://github.com/acme/lib/compare/v1.9.0...v2.0.0. Answer in exactly this template, no preamble, no headings before it:",
    )
    expect(prompt).not.toContain("v2.0.0and")
    expect(prompt).toContain("changes since v1.9.0")
    expect(prompt).toContain(
      "https://github.com/acme/lib/compare/v1.9.0...v2.0.0",
    )
    expect(prompt).toContain("**Since last version**")
    expect(prompt).toContain("**Action**")
  })

  test("drops the compare sentence when the previous tag is unknown", async () => {
    const link = await buildAiLink({
      providerId: "duck",
      customUrl: "",
      template: DEFAULT_AI_PROMPTS.release,
      variables: githubVariables({ ...release, previousTag: undefined }),
    })
    const prompt = promptOf(link.href)
    expect(prompt.split("\n")[0]).toBe(
      "Read https://github.com/acme/lib/releases/tag/v2.0.0 and the previous release of the same repository (releases page, compare view, changelog). Answer in exactly this template, no preamble, no headings before it:",
    )
    expect(prompt).not.toContain("v2.0.0and")
    expect(prompt).not.toContain("/compare/")
    expect(prompt).toContain("previous release of the same repository")
  })

  test("fills a custom deep link and requires the prompt token", async () => {
    const link = await buildAiLink({
      providerId: "custom",
      customUrl: "https://example.com/ask?text={{ prompt }}",
      template: DEFAULT_AI_PROMPTS.repo,
      variables: githubVariables({ ...release, kind: "repository" }),
    })
    expect(link.error).toBeNull()
    expect(link.href.startsWith("https://example.com/ask?text=")).toBe(true)
    const prompt = new URL(link.href).searchParams.get("text") ?? ""
    expect(prompt).toContain("**Bottom line**")

    const missing = await buildAiLink({
      providerId: "custom",
      customUrl: "https://example.com/ask",
      template: DEFAULT_AI_PROMPTS.repo,
      variables: githubVariables(release),
    })
    expect(missing.copyPrompt).toBe(true)
    expect(missing.href).toBe("https://example.com/ask")
    // Preserved: a non-empty link without the token still opens that URL in
    // copy mode (Settings shows its specific error for it separately).
    expect(missing.error).toBeNull()
    expect(aiLinkTitle(missing, aiProvider("custom"))).toBe(
      "TL;DR — copies the prompt and opens Custom",
    )
  })

  test("copies the prompt for providers without prefill", async () => {
    const link = await buildAiLink({
      providerId: "gemini",
      customUrl: "",
      template: DEFAULT_AI_PROMPTS.hn,
      variables: hnVariables(story),
    })
    expect(link.href).toBe("https://gemini.google.com/app")
    expect(link.copyPrompt).toBe(true)
    expect(link.prompt.length).toBeGreaterThan(100)
  })

  test("reports an empty or whitespace-only template instead of guessing (#43)", async () => {
    for (const template of ["", "   "]) {
      const link = await buildAiLink({
        providerId: "duck",
        customUrl: "",
        template,
        variables: hnVariables(story),
      })
      expect(link.error).toBe("The prompt template is empty.")
      expect(link.href).toBe("")
      expect(link.prompt).toBe("")
    }
  })

  test("reports a broken template instead of guessing", async () => {
    const link = await buildAiLink({
      providerId: "duck",
      customUrl: "",
      template: "{% if %}",
      variables: {},
    })
    expect(link.error).not.toBeNull()
    expect(link.href).toBe("")
  })

  test("validates a custom deep link", () => {
    expect(validCustomUrl("https://example.com/?q={{ prompt }}")).toBeNull()
    expect(validCustomUrl("")).toBe("Add a deep link for the custom provider.")
    expect(validCustomUrl(" \t\n")).toBe(
      "Add a deep link for the custom provider.",
    )
    expect(validCustomUrl("https://example.com/?q=hardcoded")).toBe(
      "The link must contain {{ prompt }}.",
    )
    expect(validCustomUrl("javascript:alert(1){{ prompt }}")).toBe(
      "The link must be an http or https URL.",
    )
  })

  test("shows the custom deep link error only when Custom is selected", () => {
    // The Settings derivation: empty/whitespace must error, not short-circuit.
    expect(customDeepLinkError("custom", "")).toBe(
      "Add a deep link for the custom provider.",
    )
    expect(customDeepLinkError("custom", "   ")).toBe(
      "Add a deep link for the custom provider.",
    )
    expect(customDeepLinkError("custom", "https://example.com/?q=hardcoded")).toBe(
      "The link must contain {{ prompt }}.",
    )
    expect(
      customDeepLinkError("custom", "https://example.com/?q={{ prompt }}"),
    ).toBeNull()
    expect(customDeepLinkError("duck", "")).toBeNull()
    expect(customDeepLinkError("duck", "not a url")).toBeNull()
  })

  test("reports an empty custom deep link instead of claiming Custom", async () => {
    for (const customUrl of ["", " \t"]) {
      const link = await buildAiLink({
        providerId: "custom",
        customUrl,
        template: DEFAULT_AI_PROMPTS.hn,
        variables: hnVariables(story),
      })
      expect(link.href).toBe("")
      expect(link.copyPrompt).toBe(true)
      expect(link.error).toBe("Add a deep link for the custom provider.")
      expect(link.prompt).toContain("**Bottom line**")
      const title = aiLinkTitle(link, aiProvider("custom"))
      expect(title).toBe("TL;DR — Add a deep link for the custom provider.")
      expect(title).not.toContain("opens Custom")
    }

    // Defense in depth: even an error-null result with no href and no
    // provider URL (AiLink substitutes the Duck.ai fallback) must name
    // the fallback, never Custom.
    expect(
      aiLinkTitle(
        { href: "", prompt: "x", copyPrompt: true, error: null },
        aiProvider("custom"),
      ),
    ).toBe("TL;DR — copies the prompt and opens Duck.ai")
  })

  test("accepts single-token links in the shapes providers use", () => {
    expect(validCustomUrl("http://example.com/?q={{ prompt }}")).toBeNull()
    expect(validCustomUrl("https://example.com/ask/{{ prompt }}")).toBeNull()
    expect(
      validCustomUrl(
        "https://ai.example.com:8443/search?text={{ prompt }}&lang=en",
      ),
    ).toBeNull()
    // A percent-encoded space in a query prefix is the valid spelling.
    expect(
      validCustomUrl("https://example.com/?q=hello%20world%20{{ prompt }}"),
    ).toBeNull()
  })

  test("rejects a custom deep link with the token more than once", () => {
    expect(
      validCustomUrl(
        "https://example.com/?q={{ prompt }}&again={{ prompt }}",
      ),
    ).toBe("The link must contain {{ prompt }} only once.")
  })

  test("rejects literal whitespace anywhere outside the token", () => {
    // Asserting the whitespace message (not the http(s) one) pins the
    // explicit guard running before `new URL`, whose leniency differs per
    // engine (Chrome accepts a space in the host; Node/Bun throw).
    const whitespace = "The link must not contain whitespace."
    expect(validCustomUrl("https://exa mple.com/?q={{ prompt }}")).toBe(
      whitespace,
    )
    expect(validCustomUrl("https://exa\tmple.com/?q={{ prompt }}")).toBe(
      whitespace,
    )
    expect(validCustomUrl("https://exa\u00a0mple.com/?q={{ prompt }}")).toBe(
      whitespace,
    )
    expect(validCustomUrl("https://exa\u3000mple.com/?q={{ prompt }}")).toBe(
      whitespace,
    )
    // Literal space in the query is rejected too: the substituted prompt is
    // percent-encoded, so a query prefix must spell its spaces as %20.
    expect(
      validCustomUrl("https://example.com/?q=hello world {{ prompt }}"),
    ).toBe(whitespace)
  })

  test("substitutes every token in a stored double-token link", async () => {
    // The validator rejects this link; buildAiLink still fully substitutes
    // a link saved before that tightening so no literal token leaks.
    const link = await buildAiLink({
      providerId: "custom",
      customUrl: "https://example.com/?q={{ prompt }}&again={{ prompt }}",
      template: DEFAULT_AI_PROMPTS.repo,
      variables: githubVariables({ ...release, kind: "repository" }),
    })
    expect(link.error).toBeNull()
    expect(link.href).not.toContain("{{ prompt }}")
    const again = new URL(link.href).searchParams.get("again") ?? ""
    expect(again).toContain("**Bottom line**")
  })

  test("errors instead of opening a space-bearing host from a stored link", async () => {
    const link = await buildAiLink({
      providerId: "custom",
      customUrl: "https://exa mple.com/?q={{ prompt }}",
      template: DEFAULT_AI_PROMPTS.hn,
      variables: hnVariables(story),
    })
    expect(link.error).toBe("The deep link is not an http(s) URL.")
    expect(link.href).not.toContain("%20mple")
    expect(link.copyPrompt).toBe(true)
  })

  test("reads the release tag and compares only for releases", () => {
    expect(releaseTag("https://github.com/acme/lib/releases/tag/v2.0.0")).toBe(
      "v2.0.0",
    )
    expect(releaseTag("https://github.com/acme/lib")).toBe("")

    const repo = githubVariables({ ...release, kind: "repository" })
    expect(repo.tag).toBe("")
    expect(repo.compare).toBe("")
    expect(repo.kind).toBe("repo")
  })
})

describe("AI prompt validation (#44)", () => {
  test("accepts the default prompts and each stream's own variables", () => {
    expect(validateAiPrompt("hn", DEFAULT_AI_PROMPTS.hn)).toBeNull()
    expect(validateAiPrompt("repo", DEFAULT_AI_PROMPTS.repo)).toBeNull()
    expect(validateAiPrompt("release", DEFAULT_AI_PROMPTS.release)).toBeNull()

    expect(
      validateAiPrompt(
        "hn",
        "{{ title }} {{ url }} {{ discussion }} {{ host }} {{ points }} {{ comments }} {{ kind }}",
      ),
    ).toBeNull()
    expect(
      validateAiPrompt(
        "repo",
        "{{ title }} {{ url }} {{ owner }}/{{ repo }} {{ kind }}",
      ),
    ).toBeNull()
    expect(
      validateAiPrompt(
        "release",
        "{{ title }} {{ url }} {{ owner }}/{{ repo }} {{ tag }} {{ previous }} {{ compare }} {{ kind }}",
      ),
    ).toBeNull()
  })

  test("names an unclosed tag and its position", () => {
    expect(validateAiPrompt("hn", "{{ title")).toBe(
      "Missing closing }} (line 1, column 9).",
    )
    expect(validateAiPrompt("release", "{% if compare %}x")).not.toBeNull()
  })

  test("names an unknown variable in every stream", () => {
    for (const stream of ["hn", "repo", "release"] as const) {
      expect(validateAiPrompt(stream, "{{ nosuchvar }}")).toContain(
        'Unknown variable "nosuchvar"',
      )
      expect(validateAiPrompt(stream, "{{ title }} {{ nosuchvar }} end")).toContain(
        'Unknown variable "nosuchvar"',
      )
    }
  })

  test("rejects variables from another stream", () => {
    expect(validateAiPrompt("hn", "{{ tag }}")).toContain(
      'Unknown variable "tag"',
    )
    expect(validateAiPrompt("hn", "{{ owner }}")).toContain(
      'Unknown variable "owner"',
    )
    expect(validateAiPrompt("repo", "{{ tag }}")).toContain(
      'Unknown variable "tag"',
    )
    expect(validateAiPrompt("repo", "{{ points }}")).toContain(
      'Unknown variable "points"',
    )
    expect(validateAiPrompt("release", "{{ discussion }}")).toContain(
      'Unknown variable "discussion"',
    )
  })

  test("accepts valid if blocks and names unknown variables inside them", () => {
    expect(
      validateAiPrompt(
        "release",
        "{% if compare %}since {{ previous }}: {{ compare }}{% else %}first{% endif %}",
      ),
    ).toBeNull()
    expect(
      validateAiPrompt(
        "hn",
        "{% if points %}{{ points }} points{% endif %}",
      ),
    ).toBeNull()
    expect(
      validateAiPrompt("hn", "{% if nosuchvar %}x{% endif %}"),
    ).toContain('Unknown variable "nosuchvar"')
  })

  test("names unknown filters and honours set-defined variables", () => {
    expect(validateAiPrompt("hn", "{{ title | nosuchfilter }}")).toContain(
      'Unknown filter "nosuchfilter"',
    )
    expect(
      validateAiPrompt("hn", "{% set heading = title %}{{ heading }}"),
    ).toBeNull()
    expect(
      validateAiPrompt("hn", "{% set heading = nosuchvar %}{{ heading }}"),
    ).toContain('Unknown variable "nosuchvar"')
  })

  test("keeps the per-stream lists in step with the variable builders", () => {
    expect([...PROMPT_VARIABLES_BY_STREAM.hn].sort()).toEqual(
      Object.keys(hnVariables(story)).sort(),
    )
    expect([...PROMPT_VARIABLES_BY_STREAM.release].sort()).toEqual(
      Object.keys(githubVariables(release)).sort(),
    )
    expect(PROMPT_VARIABLES_BY_STREAM.repo).toEqual(
      PROMPT_VARIABLES_BY_STREAM.release.filter(
        (name) => !["tag", "previous", "compare"].includes(name),
      ),
    )
  })

  test("does not treat an empty template as a syntax error", () => {
    // Emptiness is storage behaviour (#43); buildAiLink reports the empty
    // render downstream, so validation has nothing to name here.
    expect(validateAiPrompt("hn", "")).toBeNull()
    expect(validateAiPrompt("repo", "   ")).toBeNull()
  })

  test("buildAiLink names an unknown variable instead of sending a holed prompt", async () => {
    const link = await buildAiLink({
      providerId: "duck",
      customUrl: "",
      template: "{{ title }} {{ nosuchvar }} end",
      variables: hnVariables(story),
    })
    expect(link.error).toContain('Unknown variable "nosuchvar"')
    expect(link.prompt).toBe("")
    expect(link.href).toBe("")
  })

  test("buildAiLink names a cross-stream variable for the TL;DR title", async () => {
    const link = await buildAiLink({
      providerId: "duck",
      customUrl: "",
      template: "Read {{ title }} ({{ tag }})",
      variables: hnVariables(story),
    })
    expect(link.error).toContain('Unknown variable "tag"')
    expect(link.prompt).toBe("")

    const repoLink = await buildAiLink({
      providerId: "gemini",
      customUrl: "",
      template: "Read {{ url }} {{ tag }}",
      variables: githubVariables({ ...release, kind: "repository" }),
    })
    expect(repoLink.error).toContain('Unknown variable "tag"')
    expect(repoLink.href).toBe("https://gemini.google.com/app")
    expect(repoLink.copyPrompt).toBe(true)
  })

  test("buildAiLink still renders a valid guarded release template", async () => {
    const link = await buildAiLink({
      providerId: "duck",
      customUrl: "",
      template:
        "{% if compare %}since {{ previous }}: {{ compare }}{% else %}first release{% endif %}",
      variables: githubVariables(release),
    })
    expect(link.error).toBeNull()
    expect(promptOf(link.href)).toContain("since v1.9.0")
  })
})
