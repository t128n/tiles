/** Formatting and outbound links for the full-width activity feed. */

export function formatStars(stars: number): string {
  if (stars >= 1000) {
    const value = stars / 1000
    const rounded = value >= 10 ? Math.round(value) : Number(value.toFixed(1))
    return `${rounded}k`
  }
  return String(stars)
}

/** Duck.ai accepts a prefilled prompt through the search URL and opens the chat. */
function duckChat(prompt: string): string {
  return `https://duckduckgo.com/?q=${encodeURIComponent(prompt)}&ia=chat`
}

/** The Hacker News prompt: the article and its discussion, weighed together. */
export function tldrHref(url: string, discussionUrl: string): string {
  return duckChat(
    `Summarize this and explain why it matters: ${url}. Also weigh the Hacker News discussion: ${discussionUrl}`,
  )
}

/** The GitHub prompt: what a repository or release is and how it differs. */
export function explainRepoHref(url: string): string {
  return duckChat(
    `Explain what ${url} is, what similar projects or alternatives exist, and what makes it different.`,
  )
}
