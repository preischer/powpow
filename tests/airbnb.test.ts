import { describe, expect, it } from "vitest";
import { airbnbSearchUrl, isAirbnbUrl } from "@/lib/airbnb";
import { assertPublicUrl, bedsFromSummary, parsePreview } from "@/lib/linkPreview";
import { getResort } from "@/lib/resorts";

describe("Airbnb", () => {
  it("builds a prefilled search near where people stay", () => {
    expect(airbnbSearchUrl(getResort("mt-bachelor")!, { checkin: "2027-02-26", checkout: "2027-03-03", adults: 4 })).toBe(
      "https://www.airbnb.com/s/Bend--Oregon/homes?checkin=2027-02-26&checkout=2027-03-03&adults=4",
    );
    expect(airbnbSearchUrl(getResort("breckenridge")!, { adults: 2 })).toBe("https://www.airbnb.com/s/Breckenridge--Colorado--USA/homes?adults=2");
    expect(isAirbnbUrl("https://www.airbnb.com/rooms/53180103")).toBe(true);
    expect(isAirbnbUrl("https://www.vrbo.com/123")).toBe(false);
  });

  it("reads an Airbnb listing's preview tags", () => {
    // Shape of a real listing page's <head> (Dec 2026)
    const html = `<head><title>Perfect Location! - Condominiums for Rent in Breckenridge</title>
      <meta property="og:title" content="Condo in Breckenridge · ★4.75 · 2 bedrooms · 3 beds · 2 baths"/>
      <meta property="og:description" content="Perfect Location! Spacious condo, pool and hot tub"/>
      <meta property="og:image" content="https://a0.muscache.com/im/pictures/x.jpeg?im_w=720&amp;width=720"/></head>`;
    const p = parsePreview(html, "https://www.airbnb.com/rooms/53180103");
    expect(p.title).toBe("Perfect Location! Spacious condo, pool and hot tub");
    expect(p.summary).toBe("Condo in Breckenridge · ★4.75 · 2 bedrooms · 3 beds · 2 baths");
    expect(p.imageUrl).toBe("https://a0.muscache.com/im/pictures/x.jpeg?im_w=720&width=720");
    expect(bedsFromSummary(p.summary)).toBe("2 bedrooms · 3 beds · 2 baths");
  });

  it("uses og:title for other sites", () => {
    const p = parsePreview(`<meta content="Lodge" property="og:title"><meta property="og:image" content="/a.jpg">`, "https://example.com/x");
    expect(p).toEqual({ title: "Lodge", summary: null, imageUrl: "https://example.com/a.jpg" });
  });

  it("refuses private and non-http targets", async () => {
    await expect(assertPublicUrl("http://127.0.0.1/")).rejects.toThrow();
    await expect(assertPublicUrl("http://169.254.169.254/latest/meta-data")).rejects.toThrow();
    await expect(assertPublicUrl("http://[::1]/")).rejects.toThrow();
    await expect(assertPublicUrl("file:///etc/passwd")).rejects.toThrow();
    await expect(assertPublicUrl("https://example.com:8443/")).rejects.toThrow();
  });
});
