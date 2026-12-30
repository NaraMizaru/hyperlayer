import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addGoogleFont, buildGoogleFontsUrl } from "../src/fonts";

const SAMPLE_CSS = `
/* latin */
@font-face {
  font-family: 'Space Mono';
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: url(https://fonts.gstatic.com/s/spacemono/v13/400.woff2) format('woff2');
}
@font-face {
  font-family: 'Space Mono';
  font-style: normal;
  font-weight: 700;
  font-display: swap;
  src: url(https://fonts.gstatic.com/s/spacemono/v13/700.woff2) format('woff2');
}
`;

describe("fonts downloader", () => {
  test("buildGoogleFontsUrl encodes family and weights cleanly", () => {
    expect(buildGoogleFontsUrl("Space Mono", "400,700")).toBe(
      "https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&display=swap"
    );
    expect(buildGoogleFontsUrl("Anton", "")).toBe(
      "https://fonts.googleapis.com/css2?family=Anton&display=swap"
    );
  });

  test("addGoogleFont downloads .woff2 files locally and rewrites fonts.css URLs", async () => {
    const dir = mkdtempSync(join(tmpdir(), "hl-font-"));
    try {
      const fakeFetch: typeof fetch = async (input) => {
        const url = String(input);
        if (url.startsWith("https://fonts.googleapis.com/")) {
          return new Response(SAMPLE_CSS, { status: 200, headers: { "content-type": "text/css" } });
        }
        return new Response(new Uint8Array([1, 2, 3, 4]), {
          status: 200,
          headers: { "content-type": "font/woff2" },
        });
      };

      const res = await addGoogleFont({
        family: "Space Mono",
        weights: "400,700",
        projectDir: dir,
        fetchImpl: fakeFetch,
      });

      expect(res.files.length).toBe(2);
      expect(existsSync(res.files[0])).toBe(true);
      expect(existsSync(res.cssPath)).toBe(true);
      const css = readFileSync(res.cssPath, "utf8");
      expect(css).not.toContain("https://fonts.gstatic.com/");
      expect(css).toContain("./space-mono-400.woff2");
      expect(css).toContain("./space-mono-700.woff2");
      expect(res.linkTag).toBe('<link rel="stylesheet" href="./assets/fonts/fonts.css" />');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
