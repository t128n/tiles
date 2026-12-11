<script lang="ts">
  import { onMount } from "svelte"
  import { createFeedData } from "../feedData.svelte"
  import FeedGithubStream from "./FeedGithubStream.svelte"
  import FeedHnStream from "./FeedHnStream.svelte"

  const feed = createFeedData()

  onMount(() => {
    feed.startHn()
    feed.startGithub()
    return () => feed.stop()
  })
</script>

<FeedHnStream {feed} />
<FeedGithubStream {feed} />
