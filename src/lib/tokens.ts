import tokens from "../styles/tokens.json";

const LIGHT = "io.github.mohammed-iris.light";
/** The colour tokens as CSS variables, one declaration for both themes. */
export const tokenCss = `:root{${Object.entries(tokens.color)
  .filter(([k]) => !k.startsWith("$"))
  .map(([k, t]) => { const c = t as { $value: string; $extensions: Record<string, string> }; return `--${k}:light-dark(${c.$extensions[LIGHT]},${c.$value})`; })
  .join(";")}}`;
