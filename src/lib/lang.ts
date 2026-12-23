/** Which language a passage of theirs is mostly in, for its `lang` attribute. The
    chrome around it may be read in either; their words stay in their own. */
export function langOf(text: string): "zh-Hans" | "en" {
  const han = text.match(/[\u4e00-\u9fff]/g)?.length ?? 0;
  return han < text.length * 0.12 ? "en" : "zh-Hans";
}
