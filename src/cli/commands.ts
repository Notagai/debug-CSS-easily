// Keep backslashes literal for Windows paths and CSS escapes. Quotes delimit
// arguments only at their start; double a matching quote to include it inside.
export function parseCommand(input: string): string[] {
  const words: string[] = [];
  let index = 0;
  while (index < input.length) {
    if (/\s/.test(input[index])) {
      index++;
      continue;
    }
    const first = input[index];
    if (first !== '"' && first !== "'") {
      const end = input.slice(index).search(/\s/);
      const next = end < 0 ? input.length : index + end;
      words.push(input.slice(index, next));
      index = next;
      continue;
    }
    let word = "";
    let closed = false;
    index++;
    while (index < input.length) {
      const character = input[index++];
      if (character !== first) word += character;
      else if (input[index] === first) {
        word += first;
        index++;
      } else {
        if (index < input.length && !/\s/.test(input[index])) {
          throw new Error("Put a space after a quoted argument.");
        }
        words.push(word);
        closed = true;
        break;
      }
    }
    if (!closed) {
      throw new Error("Close the quoted argument with a matching quote.");
    }
  }
  return words;
}

export function selectFindings(args: string[], count: number) {
  if (args.length === 1 && args[0].toLowerCase() === "all") {
    return { ids: Array.from({ length: count }, (_, id) => id), outside: false };
  }
  const ids = new Set<number>();
  let outside = false;
  for (const arg of args) {
    const match = /^(\d+)(?:-(\d+))?$/.exec(arg);
    if (!match) throw new Error("Use fix <id|start-end> [...], or fix all.");
    const first = Number(match[1]);
    const last = Number(match[2] ?? match[1]);
    if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || first > last) {
      throw new Error("Use an ascending range of scan IDs, such as 0-8.");
    }
    outside ||= last >= count;
    for (let id = first; id <= Math.min(last, count - 1); id++) ids.add(id);
  }
  return { ids: [...ids], outside };
}

export function selectFixes(args: string[], count: number) {
  const isMode = (arg: string) => arg === "--dry" || arg === "--yolo";
  if (args.filter(isMode).length > 1) throw new Error("Choose one fix mode: --dry or --yolo.");
  const selection = args.filter((arg) => !isMode(arg));
  if (!selection.length) throw new Error("Use fix <id|start-end> [...], or fix all.");
  return { ...selectFindings(selection, count), save: args.includes("--yolo") };
}
