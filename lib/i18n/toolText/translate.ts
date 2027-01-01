// The free tools keep their English sentences in the code and look them up here.
// English is the key, so an untranslated sentence still reads correctly.

export type ToolDict = Record<string, string>;
export type Translate = (text: string, vars?: Record<string, string | number>) => string;

export function translator(dict?: ToolDict): Translate {
    return (text, vars) => (dict?.[text] ?? text).replace(/\{(\w+)\}/g, (match, name) => (vars && name in vars ? String(vars[name]) : match));
}
