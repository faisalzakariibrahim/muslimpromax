import { describe, expect, it } from "vitest";
import { escapeHtml, greetingName, renderConfirmation } from "@/lib/email";

const base = {
  code: "AB12CD34",
  position: 1234,
  total: 5678,
  siteUrl: "https://muslimpromax.app",
  contactEmail: "hello@muslimpromax.app",
};

describe("greetingName", () => {
  it("uses the first word of the name", () => {
    expect(greetingName("Aisha Rahman")).toBe("Aisha");
  });
  it('falls back to "friend"', () => {
    expect(greetingName("")).toBe("friend");
    expect(greetingName("   ")).toBe("friend");
    expect(greetingName(null)).toBe("friend");
    expect(greetingName(undefined)).toBe("friend");
  });
  it("drops control and direction-override characters", () => {
    expect(greetingName("Ah\u202Emed\u0000")).toBe("Ahmed");
  });
});

describe("escapeHtml", () => {
  it("escapes every HTML-significant character", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });
});

describe("renderConfirmation", () => {
  it("greets by name, gives place, invite and status links in both versions", () => {
    const m = renderConfirmation({ ...base, firstName: "Yusuf" });
    expect(m.subject).toBe("You're #1,234 on the MuslimProMax waitlist");
    for (const body of [m.html, m.text]) {
      expect(body).toContain("As-salamu alaykum, Yusuf");
      expect(body).toContain("#1,234");
      expect(body).toContain("5,678");
      expect(body).toContain("https://muslimpromax.app/?ref=AB12CD34");
      expect(body).toContain("https://muslimpromax.app/w/AB12CD34");
      expect(body).toContain("every 3 friends");
      expect(body).toContain("hello@muslimpromax.app");
      expect(body).toMatch(/calls you to prayer by name/);
    }
  });

  it('says "friend" when there is no name', () => {
    const m = renderConfirmation({ ...base, firstName: null });
    expect(m.text).toContain("As-salamu alaykum, friend,");
    expect(m.html).toContain("As-salamu alaykum, friend,");
  });

  it("escapes a hostile first name in the HTML", () => {
    const m = renderConfirmation({ ...base, firstName: `<img src=x onerror="alert(1)">` });
    expect(m.html).not.toContain("<img src=x");
    expect(m.html).toContain("&lt;img");
    // The subject never carries the name, so it can't be used for header tricks.
    expect(m.subject).not.toMatch(/img/);
  });

  it("uses the dark palette with a text-colour fallback", () => {
    const { html } = renderConfirmation({ ...base, firstName: "A" });
    expect(html).toContain('bgcolor="#070B1C"');
    expect(html).toContain('text="#EDEFF7"');
    expect(html).toContain("#F4CD7E");
    expect(html).toContain("#3DDC97");
  });

  it("normalises the code and a trailing slash on the site URL", () => {
    const m = renderConfirmation({ ...base, code: "ab12cd34", siteUrl: "https://example.org/" });
    expect(m.text).toContain("https://example.org/?ref=AB12CD34");
    expect(m.text).toContain("https://example.org/w/AB12CD34");
    expect(m.text).toContain("waitlist at example.org.");
  });
});
