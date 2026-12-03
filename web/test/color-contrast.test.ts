import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { contrastRatio, relativeLuminance } from "../src/lib/color-contrast";
import { scenePalette } from "../src/lib/palette";

const cssPath = path.join(process.cwd(), "src", "app", "globals.css");

type CssRule = { selectors: string[]; declarations: string };

async function stylesheet() {
  return readFile(cssPath, "utf8");
}

async function rootTokens() {
  const css = await stylesheet();
  const root = /^\s*:root\s*\{([\s\S]*?)^\}/m.exec(css)?.[1];
  assert.ok(root, "globals.css must contain a :root token block");

  return Object.fromEntries(
    [...root.matchAll(/--([\w-]+):\s*(#[\da-f]{6});/gi)].map((match) => [match[1], match[2]]),
  ) as Record<string, string>;
}

function rules(css: string): CssRule[] {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
    selectors: match[1].split(",").map((selector) => selector.trim()),
    declarations: match[2],
  }));
}

function tokenUsedByRule(
  parsedRules: CssRule[],
  selector: string,
  property: "color" | "background",
): string {
  const declarationPattern = new RegExp(`${property}\\s*:\\s*([^;]+);`);
  const rule = parsedRules.find(
    (candidate) => candidate.selectors.includes(selector) && declarationPattern.test(candidate.declarations),
  );
  assert.ok(rule, `Missing ${property} declaration for ${selector}`);
  const value = declarationPattern.exec(rule.declarations)?.[1];
  assert.ok(value, `Missing ${property} value for ${selector}`);
  const token = /var\(--([\w-]+)\)/.exec(value)?.[1];
  assert.ok(token, `${selector} ${property} must use a named token, received ${value}`);
  return token;
}

test("relative luminance and contrast ratio follow WCAG examples", () => {
  assert.equal(relativeLuminance("#000000"), 0);
  assert.equal(relativeLuminance("#ffffff"), 1);
  assert.equal(contrastRatio("#000000", "#ffffff"), 21);
});

test("Halloween scene palette keeps the city at dusk and separates city materials", () => {
  const cityArea = [
    scenePalette.skyTop,
    scenePalette.skyHorizon,
    scenePalette.groundMoss,
    scenePalette.districtPlot,
    scenePalette.dirtPath,
    scenePalette.water,
  ];
  const meanLuminance = cityArea
    .map(relativeLuminance)
    .reduce((total, luminance) => total + luminance, 0) / cityArea.length;
  assert.ok(meanLuminance >= 0.08 && meanLuminance <= 0.18, `Expected a dusk city luminance, received ${meanLuminance.toFixed(3)}`);

  const materialPairs: Array<[string, string, number]> = [
    [scenePalette.groundMoss, scenePalette.districtPlot, 1.3],
    [scenePalette.groundMoss, scenePalette.dirtPath, 1.3],
    [scenePalette.districtPlot, scenePalette.dirtPath, 1.3],
    [scenePalette.roofSpec, scenePalette.districtPlot, 1.5],
    [scenePalette.roofAgent, scenePalette.districtPlot, 1.5],
    [scenePalette.roofSkill, scenePalette.districtPlot, 1.5],
    [scenePalette.roofHook, scenePalette.districtPlot, 1.5],
    [scenePalette.roofMcp, scenePalette.districtPlot, 1.5],
    [scenePalette.roofWorkflow, scenePalette.districtPlot, 1.5],
    [scenePalette.roofGate, scenePalette.districtPlot, 1.5],
  ];

  for (const [foreground, background, minimum] of materialPairs) {
    const ratio = contrastRatio(foreground, background);
    assert.ok(ratio >= minimum, `${foreground} on ${background} is ${ratio.toFixed(2)}:1, expected ${minimum}:1`);
  }
});

test("declared Halloween UI text, component, placeholder, and status pairs meet their required contrast", async () => {
  const [tokens, css] = await Promise.all([rootTokens(), stylesheet()]);
  const parsedRules = rules(css);
  const componentPairs: Array<{
    name: string;
    foregroundSelector: string;
    foregroundProperty: "color";
    backgroundSelector: string;
    backgroundProperty: "background";
  }> = [
    { name: "search input", foregroundSelector: ".citySearchInput", foregroundProperty: "color", backgroundSelector: ".citySearchInput", backgroundProperty: "background" },
    { name: "search placeholder", foregroundSelector: ".citySearchInput::placeholder", foregroundProperty: "color", backgroundSelector: ".citySearchInput", backgroundProperty: "background" },
    { name: "search dropdown", foregroundSelector: ".citySearchResults", foregroundProperty: "color", backgroundSelector: ".citySearchResults", backgroundProperty: "background" },
    { name: "search result", foregroundSelector: ".citySearchResult", foregroundProperty: "color", backgroundSelector: ".citySearchResult", backgroundProperty: "background" },
    { name: "dock", foregroundSelector: ".bottomDock", foregroundProperty: "color", backgroundSelector: ".bottomDock", backgroundProperty: "background" },
    { name: "dock controls", foregroundSelector: ".districtStrip button", foregroundProperty: "color", backgroundSelector: ".districtStrip button", backgroundProperty: "background" },
    { name: "inspector", foregroundSelector: ".inspector", foregroundProperty: "color", backgroundSelector: ".inspector", backgroundProperty: "background" },
    { name: "keeper log", foregroundSelector: ".ledger", foregroundProperty: "color", backgroundSelector: ".ledger", backgroundProperty: "background" },
    { name: "explainer card", foregroundSelector: ".howItWorksCard", foregroundProperty: "color", backgroundSelector: ".howItWorksCard", backgroundProperty: "background" },
    { name: "explainer legend", foregroundSelector: ".howItWorksLegend", foregroundProperty: "color", backgroundSelector: ".howItWorksLegend", backgroundProperty: "background" },
    { name: "connect card", foregroundSelector: ".connectCard", foregroundProperty: "color", backgroundSelector: ".connectCard", backgroundProperty: "background" },
    { name: "connect header", foregroundSelector: ".connectHeader", foregroundProperty: "color", backgroundSelector: ".connectHeader", backgroundProperty: "background" },
    { name: "connect code", foregroundSelector: ".connectCodeHeader", foregroundProperty: "color", backgroundSelector: ".connectCodeHeader", backgroundProperty: "background" },
    { name: "explainer step title", foregroundSelector: ".howItWorksSteps strong", foregroundProperty: "color", backgroundSelector: ".howItWorksCard", backgroundProperty: "background" },
    { name: "explainer step copy", foregroundSelector: ".howItWorksSteps span", foregroundProperty: "color", backgroundSelector: ".howItWorksCard", backgroundProperty: "background" },
    { name: "connect step heading", foregroundSelector: ".connectSteps h2", foregroundProperty: "color", backgroundSelector: ".connectCard", backgroundProperty: "background" },
    { name: "connect step copy", foregroundSelector: ".connectSteps p", foregroundProperty: "color", backgroundSelector: ".connectCard", backgroundProperty: "background" },
    { name: "code token", foregroundSelector: "code", foregroundProperty: "color", backgroundSelector: ".inspector", backgroundProperty: "background" },
    { name: "connect code token", foregroundSelector: ".connectCodeBlock pre code", foregroundProperty: "color", backgroundSelector: ".connectCodeBlock pre", backgroundProperty: "background" },
    { name: "connect code block", foregroundSelector: ".connectCodeBlock pre", foregroundProperty: "color", backgroundSelector: ".connectCodeBlock pre", backgroundProperty: "background" },
  ];

  for (const pair of componentPairs) {
    const foreground = tokenUsedByRule(parsedRules, pair.foregroundSelector, pair.foregroundProperty);
    const background = tokenUsedByRule(parsedRules, pair.backgroundSelector, pair.backgroundProperty);
    const ratio = contrastRatio(tokens[foreground], tokens[background]);
    assert.ok(ratio >= 4.5, `${pair.name}: ${foreground} on ${background} is ${ratio.toFixed(2)}:1, expected 4.5:1`);
  }

  const tokenPairs: Array<[string, string, number]> = [
    ["ui-text", "ui-surface", 4.5],
    ["ui-text", "ui-surface-raised", 4.5],
    ["ui-text-muted", "ui-surface", 4.5],
    ["ui-text-muted", "ui-surface-raised", 4.5],
    ["ui-focus", "ui-surface", 4.5],
    ["ui-focus", "ui-surface-raised", 4.5],
    ["ui-ink", "ui-primary", 4.5],
    ["ui-ink", "ui-primary-hover", 4.5],
    ["ui-status-text", "ui-open", 4.5],
    ["ui-status-text", "ui-gate", 4.5],
    ["ui-status-text", "ui-buried", 4.5],
    ["ui-status-text", "ui-approved", 4.5],
    ["ui-status-text", "ui-exorcised", 4.5],
  ];

  for (const [foreground, background, minimum] of tokenPairs) {
    const ratio = contrastRatio(tokens[foreground], tokens[background]);
    assert.ok(ratio >= minimum, `${foreground} on ${background} is ${ratio.toFixed(2)}:1, expected ${minimum}:1`);
  }
});
