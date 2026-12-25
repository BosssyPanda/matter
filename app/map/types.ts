/** What the server hands to the map. Plain data only. */
export type MapPart = { slug: string; name: string; line: string; src: string; w: number; h: number; bg: string; ink: string; settings: string[] };
export type MapKind = { id: string; name: string; group: string; finish: string; question: string; parts: MapPart[] };
export type MapGroup = { id: string; name: string; line: string };
export type MapData = { groups: MapGroup[]; kinds: MapKind[] };
