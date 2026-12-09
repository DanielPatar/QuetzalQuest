import { Parser } from "htmlparser2";

const BLOCK = new Set(["p", "div", "br", "li", "ul", "ol", "h1", "h2", "h3", "h4", "h5", "h6", "tr", "table", "section"]);
const DROP = new Set(["script", "style", "iframe", "object", "noscript", "template"]);

/** Strips legacy feedback HTML to plain text with a real HTML parser (DESIGN §9.3, IMP-03). */
export function htmlToText(html: string): string {
  let out = "";
  let dropDepth = 0;
  const p = new Parser({
    onopentag(name) { if (DROP.has(name)) dropDepth++; else if (BLOCK.has(name)) out += "\n"; },
    onclosetag(name) { if (DROP.has(name)) dropDepth = Math.max(0, dropDepth - 1); else if (BLOCK.has(name)) out += "\n"; },
    ontext(t) { if (!dropDepth) out += t; },
  }, { decodeEntities: true, lowerCaseTags: true });
  p.write(html);
  p.end();
  return out.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
