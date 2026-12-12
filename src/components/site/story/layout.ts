/**
 * Where the lineup's bags stand, shared by the 3D scene (which draws them) and the page (which
 * puts each bag's name, price and button under it), so they always line up.
 *
 * Positions are in pixels from the middle of the screen, x right and y up.
 */
export interface LineupLayout {
  /** Bag height on screen. */
  size: number;
  /** Width of one column: a bag's name and price never run wider than this. */
  colW: number;
  slots: { x: number; y: number }[];
}

/** Each bag's name and price sit this far below the bag (the page's label block). */
const LABEL = 70;
const GAP = 18;

export function lineupLayout(
  width: number,
  height: number,
  n: number,
  phone: boolean,
): LineupLayout {
  // Phones: rows of two, or of three once there are more than four coffees (so the rows fit).
  const cols = phone ? Math.min(n > 4 ? 3 : 2, n) : Math.max(1, n);
  const rows = Math.max(1, Math.ceil(n / cols));
  const content = Math.min(width - (phone ? 32 : 96), 1180);
  const colW = content / Math.max(1, cols);
  // The heading and roast filters take the top of the screen; the bags use the band below.
  const head = phone ? 200 : 80 + Math.min(72, height * 0.075, width * 0.05) + 84;
  // (On phones: room for the home bar, no more.)
  const foot = phone ? 44 : 40;
  const band = Math.max(0, height - head - foot);
  // A bag with its label is 1.1 bag heights plus the label: every row must fit in the band.
  const fit = (band - rows * (LABEL + GAP)) / (rows * 1.1);
  const wide = phone ? colW * 1.05 : colW * 1.25;
  const size = Math.max(24, Math.min(fit, wide, height * (phone ? 0.22 : 0.4)));
  const rowH = size * 1.1 + LABEL + GAP;
  // Centre the rows in the band. A bag's centre is 0.55 bag heights below its row's top.
  const blockTop = head + (band - rows * rowH) / 2;
  const slots = Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, n - row * cols);
    const col = i % cols;
    // A short last row sits in the middle.
    const x = colW * (col - (inRow - 1) / 2);
    const centreFromTop = blockTop + row * rowH + size * 0.55;
    return { x, y: height / 2 - centreFromTop };
  });
  return { size, colW, slots };
}
