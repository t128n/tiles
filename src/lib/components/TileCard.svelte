<script lang="ts">
  import {
    EllipsisIcon,
    GripVerticalIcon,
    LinkIcon,
    MoveRightIcon,
    PencilIcon,
    Trash2Icon,
  } from "@lucide/svelte"
  import { Button } from "@ui-sdk/svelte/button"
  import {
    Menu,
    MenuContent,
    MenuItem,
    MenuSeparator,
    MenuSub,
    MenuSubContent,
    MenuSubTrigger,
    MenuTrigger,
  } from "@ui-sdk/svelte/menu"
  import { getAppActions, getBoardStore, getSettingsStore } from "../context"
  import { SortableHandle, SortableItem } from "../sortable-parts"
  import { tileAccessibleLabel } from "../tileLabel"
  import FolderPopover from "./FolderPopover.svelte"
  import SiteIcon from "./SiteIcon.svelte"

  interface Props {
    tileId: string
    groupId: string
  }

  let { tileId, groupId }: Props = $props()

  const store = getBoardStore()
  const settings = getSettingsStore()
  const actions = getAppActions()

  const group = $derived(
    store.board.groups.find((entry) => entry.id === groupId),
  )
  const tile = $derived(group?.tiles.find((entry) => entry.id === tileId))
  const tileLabel = $derived(
    tile && group
      ? tileAccessibleLabel(tile, group.title, group.tiles)
      : (tile?.title ?? ""),
  )
  const targetGroups = $derived(
    store.board.groups.filter((entry) => entry.id !== groupId),
  )

  function editTile() {
    if (!tile) return
    actions.openTile({
      kind: tile.kind,
      groupId,
      tileId: tile.id,
    })
  }

  function addLinkToFolder() {
    actions.openTile({
      kind: "link",
      groupId,
      folderId: tileId,
    })
  }

  function deleteTile() {
    if (!tile) return
    const isFolder = tile.kind === "folder"
    const count = isFolder ? tile.links.length : 0
    const title = tile.title
    actions.confirm({
      title: `Delete “${title}”?`,
      description: isFolder
        ? `This deletes the folder and its ${count} ${count === 1 ? "link" : "links"}.`
        : "This removes the link from your start page.",
      confirmLabel: `Delete ${title}`,
      agentConfirm: isFolder
        ? `Deletes the folder "${title}" and its ${count} ${count === 1 ? "link" : "links"}`
        : `Deletes the link "${title}"`,
      onConfirm: () => store.removeTile(groupId, tileId),
    })
  }
</script>

{#if tile}
  <SortableItem value={tile.id} label={tileLabel} class="cell">
    {#if tile.kind === "link"}
      <Button class="cell-link">
        {#snippet render({ props })}
          <a
            {...props}
            href={tile.url}
            target={settings.value.openLinksInNewTab ? "_blank" : undefined}
            rel={settings.value.openLinksInNewTab ? "noreferrer" : undefined}
          >
            <span class="cell-pic">
              <SiteIcon url={tile.url} title={tile.title} size={72} />
            </span>
            <span class="cell-name">
              <span class="visually-hidden">Open</span>{" "}{tile.title}
            </span>
          </a>
        {/snippet}
      </Button>
    {:else}
      <FolderPopover folderId={tile.id} {groupId} />
    {/if}

    <div class="cell-tools hover-tools">
      <Menu>
        <MenuTrigger
          class="cell-menu"
          aria-label={`Actions for ${tileLabel}`}
        >
          <EllipsisIcon aria-hidden="true" />
        </MenuTrigger>
        <MenuContent class="menu">
          <MenuItem onSelect={editTile}>
            <PencilIcon aria-hidden="true" />
            Edit {tile.kind}…
          </MenuItem>
          {#if tile.kind === "folder"}
            <MenuItem onSelect={addLinkToFolder}>
              <LinkIcon aria-hidden="true" />
              Add link…
            </MenuItem>
          {/if}
          {#if targetGroups.length > 0}
            <MenuSub>
              <MenuSubTrigger>
                <MoveRightIcon aria-hidden="true" />
                Move to group
              </MenuSubTrigger>
              <MenuSubContent class="menu">
                {#each targetGroups as target (target.id)}
                  <MenuItem
                    onSelect={() => store.moveTile(groupId, tileId, target.id)}
                  >
                    Move to {target.title}
                  </MenuItem>
                {/each}
              </MenuSubContent>
            </MenuSub>
          {/if}
          <MenuSeparator />
          <MenuItem onSelect={deleteTile}>
            <Trash2Icon aria-hidden="true" />
            Delete {tile.kind}…
          </MenuItem>
        </MenuContent>
      </Menu>

      <SortableHandle
        value={tile.id}
        label={`Reorder ${tileLabel}`}
        class="grip cell-grip"
      >
        <GripVerticalIcon aria-hidden="true" />
      </SortableHandle>
    </div>
  </SortableItem>
{/if}

<style>
  /* One board cell: a 72 px picture, the title under it, and quiet chrome. */
  :global(.cell) {
    position: relative;
    display: grid;
    align-content: start;
    min-width: 0;
  }

  /*
    Shared with the folder trigger in FolderPopover.svelte, which renders the
    same picture-and-name cell as a popover trigger; keep these global.
  */
  .cell-tools {
    position: absolute;
    top: 2px;
    right: 2px;
    z-index: 2;
    display: flex;
    align-items: center;
    gap: 2px;
  }

  :global(.cell-tools .cell-grip) {
    background: transparent;
    opacity: 1;
  }

  :global(.cell-tools .cell-grip:hover) {
    background: transparent;
    color: var(--text);
  }

  :global(.cell-menu) {
    display: inline-grid;
    place-items: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-s);
    background: transparent;
    color: var(--muted);
    cursor: pointer;
  }

  :global(.cell-menu:hover),
  :global(.cell-menu[data-open]) {
    color: var(--text);
  }

  :global(.cell-menu:focus-visible) {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  :global(.cell-menu svg) {
    width: 14px;
    height: 14px;
  }

</style>
