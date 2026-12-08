import { Composition } from "remotion"
import { ActivityFeed } from "./ActivityFeed"

export const RemotionRoot = () => (
  <Composition
    id="ActivityFeed"
    component={ActivityFeed}
    durationInFrames={480}
    fps={30}
    width={1920}
    height={1080}
  />
)
