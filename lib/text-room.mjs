/** The most letters a text setting takes: room for a sentence, or twice what stands in it when it comes (lists are long). */
export const roomOf = (c) => Math.min(2400, Math.max(160, String(c?.default ?? '').length * 2));
