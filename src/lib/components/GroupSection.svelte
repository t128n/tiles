<script lang="ts">
  import {
    ArrowDownIcon,
    ArrowUpIcon,
    EllipsisIcon,
    FolderPlusIcon,
    GripVerticalIcon,
    LinkIcon,
    PencilIcon,
    PlusIcon,
    Trash2Icon,
  } from "@lucide/svelte"
  import { Button } from "@ui-sdk/svelte/button"
  import {
    Menu,
    MenuContent,
    MenuItem,
    MenuSeparator,
    MenuTrigger,
  } from "@ui-sdk/svelte/menu"
  import { getAppActions, getBoardStore } from "../context"
  import { SortableHandle, SortableItem, SortableRoot } from "../sortable-parts"
  import TileCard from "./TileCard.svelte"

  interface Props {
    groupId: string
  }

  let { groupId }: Props = $props()

  const store = getBoardStore()
  const actions = getAppActions()

  const group = $derived(
    store.board.groups.find((entry) => entry.id === groupId),
  )
  const groupIndex = $derived(
    store.board.groups.findIndex((entry) => entry.id === groupId),
  )
  const isFirstGroup = $derived(groupIndex <= 0)
  const isLastGroup = $derived(
    groupIndex === -1 || groupIndex >= store.board.groups.length - 1,
  )
  const allIds = $derived(group?.tiles.map((tile) => tile.id) ?? [])

  function labelFor(id: string): string {
    return group?.tiles.find((tile) => tile.id === id)?.title ?? "tile"
  }

  function deleteGroup() {
    if (!group) return
    const count = group.tiles.length
    const title = group.title
    actions.confirm({
      title: `Delete “${title}”?`,
      description:
        count === 0
          ? "This removes the empty group."
          : `This deletes the group and its ${count} ${count === 1 ? "tile" : "tiles"}.`,
      confirmLabel: `Delete ${title}`,
      agentConfirm: `Deletes the group "${title}" and its ${count} ${count === 1 ? "tile" : "tiles"}`,
      onConfirm: () => store.removeGroup(groupId),
    })
  }
</script>

{#if group}
  <SortableItem
    value={group.id}
    label={group.title}
    id={`group-${group.id}`}
    class="grp"
  >
    <div class="grp-head">
      <h2 class="grp-title">{group.title}</h2>

      <div class="grp-tools">
        <SortableHandle
          value={group.id}
          label={`Reorder group ${group.title}`}
          class="grip grp-grip"
        >
          <GripVerticalIcon aria-hidden="true" />
        </SortableHandle>

        <Menu>
          <MenuTrigger
            class="grp-menu"
            aria-label={`Actions for ${group.title}`}
          >
            <EllipsisIcon aria-hidden="true" />
          </MenuTrigger>
          <MenuContent class="menu">
            <MenuItem
              onSelect={() => actions.openTile({ kind: "link", groupId })}
            >
              <LinkIcon aria-hidden="true" />
              Add link
            </MenuItem>
            <MenuItem
              onSelect={() => actions.openTile({ kind: "folder", groupId })}
            >
              <FolderPlusIcon aria-hidden="true" />
              Add folder
            </MenuItem>
            <MenuSeparator />
            <MenuItem
              disabled={isFirstGroup}
              onSelect={() => store.moveGroup(groupId, "up")}
            >
              <ArrowUpIcon aria-hidden="true" />
              Move up
            </MenuItem>
            <MenuItem
              disabled={isLastGroup}
              onSelect={() => store.moveGroup(groupId, "down")}
            >
              <ArrowDownIcon aria-hidden="true" />
              Move down
            </MenuItem>
            <MenuSeparator />
            <MenuItem onSelect={() => actions.openGroup({ groupId })}>
              <PencilIcon aria-hidden="true" />
              Rename group
            </MenuItem>
            <MenuItem onSelect={deleteGroup}>
              <Trash2Icon aria-hidden="true" />
              Delete group…
            </MenuItem>
          </MenuContent>
        </Menu>
      </div>
    </div>

    <SortableRoot
      value={allIds}
      onValueChange={(ids) => store.reorderTiles(groupId, ids)}
      orientation="grid"
      label={labelFor}
      class="cell-grid"
      aria-label={`Tiles in ${group.title}`}
    >
      {#snippet children(state: { order: string[] })}
        {#each state.order as id (id)}
          <TileCard tileId={id} {groupId} />
        {/each}
        <div class="add-cell" role="listitem">
          <Button
            class="add-link"
            aria-label={`Add link to ${group.title}`}
            title={`Add link to ${group.title}`}
            onclick={() => actions.openTile({ kind: "link", groupId })}
          >
            <PlusIcon aria-hidden="true" />
          </Button>
        </div>
      {/snippet}
    </SortableRoot>

  </SortableItem>
{/if}

<style>
  /* The group cell: an uppercase label row and its grid of tiles. */
  :global(.grp) {
    display: flex;
    flex-direction: column;
    gap: 11px;
    min-width: 0;
  }

  .grp-head {
    position: relative;
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 14px;
  }

  .grp-title {
    min-width: 0;
    margin: 0;
    overflow: hidden;
    color: var(--muted);
    font-size: 11px;
    font-weight: 400;
    line-height: 14px;
    letter-spacing: 0.05em;
    text-overflow: ellipsis;
    text-transform: uppercase;
    white-space: nowrap;
  }

  /* Quiet chrome: the handle and the menu only exist on hover and on focus. */
  .grp-tools {
    display: flex;
    align-items: center;
    gap: 2px;
    margin-left: auto;
    opacity: 0;
    transition: opacity 120ms ease;
  }

  :global(.grp:hover) .grp-tools,
  :global(.grp:focus-within) .grp-tools {
    opacity: 1;
  }

  /* Keep the trigger visible while its menu is open, even though focus leaves. */
  :global(.grp-tools:has(.grp-menu[data-open])) {
    opacity: 1;
  }

  :global(.grp-tools .grp-grip) {
    background: transparent;
    opacity: 1;
  }

  :global(.grp-tools .grp-grip:hover) {
    background: transparent;
    color: var(--text);
  }

  :global(.grp-menu) {
    display: inline-grid;
    place-items: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--muted);
    cursor: pointer;
  }

  :global(.grp-menu:hover),
  :global(.grp-menu[data-open]) {
    color: var(--text);
  }

  :global(.grp-menu:focus-visible) {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  :global(.grp-menu svg) {
    width: 14px;
    height: 14px;
  }

  :global(.cell-grid) {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
    gap: 18px 12px;
    align-items: start;
  }

  /* The add cell is a dashed square with a single orange plus. */
  .add-cell {
    display: grid;
    justify-items: start;
  }

  :global(.add-link) {
    display: grid;
    place-items: center;
    width: 72px;
    height: 72px;
    padding: 0;
    border: 1px dashed var(--border);
    border-radius: 6px;
    background: transparent;
    color: #ff6600;
    cursor: pointer;
    transition: border-color 120ms ease;
  }

  :global(.add-link:hover),
  :global(.add-link:focus-visible) {
    border-color: var(--muted);
  }

  :global(.add-link:focus-visible) {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  :global(.add-link svg) {
    width: 20px;
    height: 20px;
  }

  /* Touch has no hover, so the quiet chrome stays visible there. */
  @media (hover: none) {
    .grp-tools {
      opacity: 1;
    }
  }
</style>
