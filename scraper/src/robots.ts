// Reads robots.txt, the file where a site says which pages a program may ask for.

type Rule = { allow: boolean; path: string };
export type Robots = { rules: Rule[]; pauseMs: number };

/** Gives the rules for the named program. A group that names it replaces the group for everybody ("*"). */
export function parseRobots(text: string, program: string): Robots {
  const groups = new Map<string, Robots>();
  let current: Robots[] = [];
  let inRules = false;
  for (const line of text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
    const [, key, value] = /^\s*([\w-]+)\s*:([^#]*)/.exec(line) ?? [];
    if (key === undefined) continue;
    const name = key.toLowerCase();
    const words = value.trim();
    if (name === 'user-agent') {
      if (inRules) current = [];
      inRules = false;
      const agent = words.toLowerCase().split('/')[0];
      if (!groups.has(agent)) groups.set(agent, { rules: [], pauseMs: 0 });
      current.push(groups.get(agent)!);
    } else if (name === 'allow' || name === 'disallow') {
      inRules = true;
      if (words) for (const group of current) group.rules.push({ allow: name === 'allow', path: words });
    } else if (name === 'crawl-delay') {
      inRules = true;
      const seconds = Number(words);
      if (seconds > 0) for (const group of current) group.pauseMs = Math.max(group.pauseMs, seconds * 1000);
    }
  }
  return groups.get(program) ?? groups.get('*') ?? { rules: [], pauseMs: 0 };
}

/** Finds the pieces between the "*" in order. A regular expression made from the rule could take forever on a hostile rule. */
function matches(rule: string, path: string): boolean {
  const mustEnd = rule.endsWith('$');
  const [first, ...rest] = (mustEnd ? rule.slice(0, -1) : rule).split('*');
  if (!path.startsWith(first)) return false;
  let from = first.length;
  const last = mustEnd ? rest.pop() : undefined;
  for (const piece of rest) {
    const at = path.indexOf(piece, from);
    if (at < 0) return false;
    from = at + piece.length;
  }
  if (!mustEnd) return true;
  return last === undefined ? from === path.length : path.length - last.length >= from && path.endsWith(last);
}

/** The longest rule that matches decides, and "allow" wins between two of the same length. */
export function isAllowed({ rules }: Robots, url: string): boolean {
  const { pathname, search } = new URL(url);
  const [best] = rules
    .filter(({ path }) => matches(path, pathname + search))
    .sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow));
  return best?.allow ?? true;
}
