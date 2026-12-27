/** Lines that were removed or added, with a few unchanged ones around them. */
export function diffLines(before: string, after: string, around = 2) {
  const a = before.trimEnd().split('\n');
  const b = after.trimEnd().split('\n');
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let same = 0;
  while (same < a.length - start && same < b.length - start && a.at(-1 - same) === b.at(-1 - same)) same++;

  const left = a.slice(start, a.length - same);
  const right = b.slice(start, b.length - same);
  const lines = a.slice(0, start).map((line) => `  ${line}`);

  if (left.length * right.length > 4_000_000) {
    // too long to compare line by line
    lines.push(...left.map((line) => `- ${line}`), ...right.map((line) => `+ ${line}`));
  } else {
    // how many lines the rest of both texts have in common
    const common = Array.from({ length: left.length + 1 }, () => new Uint32Array(right.length + 1));
    for (let i = left.length - 1; i >= 0; i--)
      for (let j = right.length - 1; j >= 0; j--)
        common[i][j] = left[i] === right[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
    let i = 0;
    let j = 0;
    while (i < left.length || j < right.length) {
      if (i < left.length && j < right.length && left[i] === right[j]) {
        lines.push(`  ${left[i++]}`);
        j++;
      } else if (i < left.length && (j === right.length || common[i + 1][j] >= common[i][j + 1])) {
        lines.push(`- ${left[i++]}`);
      } else {
        lines.push(`+ ${right[j++]}`);
      }
    }
  }
  lines.push(...a.slice(a.length - same).map((line) => `  ${line}`));

  if (lines.every((line) => line.startsWith('  '))) return '';

  const near = (index: number) =>
    lines.slice(Math.max(index - around, 0), index + around + 1).some((line) => !line.startsWith('  '));
  const shown = lines.map((line, index) => (near(index) ? line : null));
  return shown.flatMap((line, index) => line ?? (shown[index - 1] === null ? [] : '  …')).join('\n');
}
