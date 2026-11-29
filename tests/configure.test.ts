import YAML from "yaml";
import { describe, expect, it } from "vitest";

import { isOn, setPluginOption, togglePlugin } from "../scripts/configure";
import { CONFIG_FILE_CONTENT } from "../src/shared/files/config.file";

const load = () => YAML.parseDocument(CONFIG_FILE_CONTENT);

describe("configure", () => {
  it("turns an option plugin off and back on with its defaults", () => {
    const doc = load();
    togglePlugin(doc, "player-rank");
    expect(doc.toJS().plugins["player-rank"]).toBe(false);
    togglePlugin(doc, "player-rank");
    expect(doc.toJS().plugins["player-rank"]).toEqual({ style: "long" });
  });

  it("turns a default-off plugin on as true", () => {
    const doc = load();
    togglePlugin(doc, "player-headshot");
    expect(doc.toJS().plugins["player-headshot"]).toBe(true);
  });

  it("setting an option on a disabled plugin enables it", () => {
    const doc = load();
    togglePlugin(doc, "player-skins");
    setPluginOption(doc, "player-skins", "weapons", ["Phantom"]);
    const skins = doc.toJS().plugins["player-skins"];
    expect(isOn(skins)).toBe(true);
    expect(skins.weapons).toEqual(["Phantom"]);
    expect(skins.replacements).toBeDefined();
  });

  it("keeps comments and plugin order", () => {
    const doc = load();
    togglePlugin(doc, "player-agent");
    const out = doc.toString();
    expect(out).toContain("# Plugins are loaded in order");
    expect(Object.keys(YAML.parse(out).plugins)).toEqual(
      Object.keys(YAML.parse(CONFIG_FILE_CONTENT).plugins),
    );
  });

  it("default config enables team-briefing", () => {
    expect(YAML.parse(CONFIG_FILE_CONTENT).plugins["team-briefing"]).toBe(true);
  });

  it("matches PluginManager: any non-empty object is on", () => {
    expect(isOn({ enabled: false })).toBe(true);
    expect(isOn({})).toBe(false);
    expect(isOn(false)).toBe(false);
  });
});
