import { describe, expect, it } from "vitest";
import { htmlToText, splitSpans, looksLikeHtml } from "../src/extract.js";
import { FIXTURES, fixture } from "./helpers.js";

describe("extract_text", () => {
  it("drops scripts and styles and decodes entities", () => {
    const html = "<html><head><style>.a{}</style><script>var x = 1;</script></head><body><p>Fish &amp; chips&#39; cost &ldquo;none&rdquo;.</p></body></html>";
    expect(htmlToText(html)).toBe("Fish & chips' cost \"none\".");
  });

  it("splits text into sentence spans", () => {
    expect(splitSpans("First sentence is here. Second one is here too.\nThird line stands alone.")).toEqual([
      "First sentence is here.",
      "Second one is here too.",
      "Third line stands alone.",
    ]);
  });

  it.each(FIXTURES)("extracts readable text from %s", (name) => {
    const html = fixture(name);
    expect(looksLikeHtml(html)).toBe(true);
    const text = htmlToText(html);
    expect(text.length).toBeGreaterThan(2000);
    expect(text.length).toBeLessThan(html.length / 2);
    expect(text).not.toMatch(/<script/i);
  });
});
