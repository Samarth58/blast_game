import { describe, it, expect } from 'vitest';

describe('Zero PixiJS / DOM Boundary in Deterministic Core', () => {
  // Use Vite's native import.meta.glob with raw string imports (zero node dependencies)
  const coreFiles = import.meta.glob<string>('../../src/core/**/*.ts', {
    query: '?raw',
    import: 'default',
    eager: true,
  });

  const configFiles = import.meta.glob<string>('../../src/config/**/*.ts', {
    query: '?raw',
    import: 'default',
    eager: true,
  });

  const checkBannedContent = (files: Record<string, string>): string[] => {
    const violations: string[] = [];

    for (const [filePath, content] of Object.entries(files)) {
      if (/from\s+['"]pixi\.js['"]/i.test(content) || /import\s+['"]pixi\.js['"]/i.test(content)) {
        violations.push(`${filePath}: Contains banned PixiJS import!`);
      }

      if (
        /\bwindow\./i.test(content) ||
        /\bdocument\./i.test(content) ||
        /\bHTMLCanvasElement\b/.test(content)
      ) {
        violations.push(`${filePath}: Contains banned DOM global references!`);
      }
    }

    return violations;
  };

  it('enforces that src/core has ZERO PixiJS imports and zero DOM globals', () => {
    expect(Object.keys(coreFiles).length).toBeGreaterThan(0);
    const violations = checkBannedContent(coreFiles);
    expect(violations).toEqual([]);
  });

  it('enforces that src/config has ZERO PixiJS imports and zero DOM globals', () => {
    expect(Object.keys(configFiles).length).toBeGreaterThan(0);
    const violations = checkBannedContent(configFiles);
    expect(violations).toEqual([]);
  });
});
