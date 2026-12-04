/** The ghost a city link asks for (`?ghost=<id>`), if that ghost is loaded. The guard prints such links. */
export function linkedGhostId(search: string, ghostIds: readonly string[]): string | null {
  const id = new URLSearchParams(search).get("ghost");
  return id !== null && ghostIds.includes(id) ? id : null;
}
