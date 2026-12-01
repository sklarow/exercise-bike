/** Build-time extraction of browser-chrome colors from the CSS token source. */

export interface PwaThemeColors {
  light: string;
  dark: string;
}

function blockFor(css: string, header: RegExp): string | undefined {
  const match = header.exec(css);
  if (!match) return undefined;
  const open = css.indexOf('{', match.index);
  if (open < 0) return undefined;

  let depth = 0;
  for (let index = open; index < css.length; index += 1) {
    if (css[index] === '{') depth += 1;
    else if (css[index] === '}') {
      depth -= 1;
      if (depth === 0) return css.slice(open + 1, index);
    }
  }
  return undefined;
}

function tokenValue(block: string | undefined, name: string): string | undefined {
  if (!block) return undefined;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return block.match(new RegExp(`${escaped}\\s*:\\s*([^;]+);`))?.[1].trim();
}

/**
 * Read the light and dark `--plane` values. Throws when either is missing so a
 * token rename fails the build instead of silently shipping wrong colors.
 */
export function readThemePlanes(css: string): PwaThemeColors {
  const light = tokenValue(blockFor(css, /^:root\s*\{/m), '--plane');
  const dark = tokenValue(
    blockFor(css, /^:root\[data-theme='dark'\]\s*\{/m),
    '--plane',
  );
  if (!light || !dark) {
    throw new Error(
      'styles/tokens.css must define --plane for both :root and :root[data-theme=\'dark\'].',
    );
  }
  return { light, dark };
}
