import { beforeEach, describe, expect, test } from "vitest"
import {
  consumeUpdateRequest,
  didUpdateTake,
  markUpdateRequested,
} from "./update"
import { localVersion } from "./version"

beforeEach(() => {
  sessionStorage.clear()
})

describe("didUpdateTake", () => {
  test("is true only when the build changed", () => {
    expect(didUpdateTake("abc1234", "def5678")).toBe(true)
    expect(didUpdateTake("abc1234", "abc1234")).toBe(false)
  })
})

describe("update marker", () => {
  test("reports the same build once after a plain reload", () => {
    markUpdateRequested()
    expect(consumeUpdateRequest()).toEqual({
      previousBuildId: localVersion.buildId,
      updated: false,
    })
    expect(consumeUpdateRequest()).toBeNull()
  })

  test("reports a changed build as updated", () => {
    sessionStorage.setItem("tiles:update-from:v1", "an-older-build")
    expect(consumeUpdateRequest()).toEqual({
      previousBuildId: "an-older-build",
      updated: true,
    })
  })
})
