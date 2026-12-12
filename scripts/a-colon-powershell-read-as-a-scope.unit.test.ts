// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A COLON POWERSHELL READ AS A SCOPE: one sentence in a Windows smoke step, "…pglite\PG_VERSION stayed $versionBefore: nothing was carried over.", stopped both upgrade legs of `windows-payload.yml` before a line of the step ran (run 47947721673, 2026-12-07, on #2366 at `f63c914d`, workplan 0181 T9).
 *
 * In a double-quoted PowerShell string, `$name:` is not a variable and a
 * colon. It is a scope- or drive-qualified name, `$env:PATH`, `$script:x`,
 * and PowerShell reads on past the colon for the rest of it. A space there is
 * a ParserError for the whole script ("Variable reference is not valid. ':'
 * was not followed by a valid variable name character"), so the step fails at
 * once, whatever branch the line is on. A letter there is worse: it parses,
 * names a drive that is not there, and prints nothing in its place.
 *
 * Nothing on Linux runs PowerShell, so no local check saw it, and the line
 * was on a path the first leg never takes: the parser read it anyway.
 *
 * ## What this holds
 *
 * Every `pwsh` step of every workflow, and every `.ps1` the Windows launcher
 * ships (`scripts/windows/`), read as PowerShell reads its strings: in a
 * double-quoted string or here-string, including one inside a `$(…)`, a
 * `$identifier:` must name a real scope or drive: env, global, script, local,
 * private, using, variable or function. Anything else is written
 * `${name}:` or `$($name):`. Single-quoted strings and here-strings expand
 * nothing and are skipped, so the JavaScript those steps carry is not read as
 * PowerShell.
 */

import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The prefixes PowerShell gives a meaning before a colon in a variable name. */
const SCOPES = new Set(['env', 'global', 'script', 'local', 'private', 'using', 'variable', 'function']);

/** A `$name:` in an expandable string, where it is, and the line it is on. */
type Finding = { name: string; line: number; text: string };

const NAME = /[A-Za-z0-9_?]/;

/**
 * Every `$identifier:` inside an expandable string of a PowerShell script.
 * Reads code, single-quoted strings ('' doubled), double-quoted strings (a
 * backtick escapes, "" is a quote), both kinds of here-string, `#` comments
 * and `<# … #>` blocks, and `$(…)` inside a double-quoted string as code again.
 */
export function scopedNamesInStrings(script: string): Finding[] {
  const found: Finding[] = [];
  const lines = script.split('\n');
  const lineAt = (i: number): number => script.slice(0, i).split('\n').length;
  // A stack: 'code' (with its paren depth, for a `$(…)` in a string) or 'dq'.
  const stack: Array<{ kind: 'code'; depth: number } | { kind: 'dq'; here: boolean }> = [{ kind: 'code', depth: 0 }];
  let i = 0;
  const atLineStart = (j: number): boolean => /(^|\n)[ \t]*$/.test(script.slice(Math.max(0, j - 200), j));
  while (i < script.length) {
    const top = stack[stack.length - 1]!;
    const c = script[i]!;
    if (top.kind === 'code') {
      if (c === '<' && script[i + 1] === '#') {
        const end = script.indexOf('#>', i + 2);
        i = end < 0 ? script.length : end + 2;
      } else if (c === '#') {
        const end = script.indexOf('\n', i);
        i = end < 0 ? script.length : end;
      } else if (c === '@' && (script[i + 1] === "'" || script[i + 1] === '"') && script[i + 2] === '\n') {
        if (script[i + 1] === "'") {
          const end = script.slice(i + 3).search(/\n[ \t]*'@/);
          i = end < 0 ? script.length : i + 3 + end + 1;
          i = script.indexOf("'@", i) + 2;
        } else {
          stack.push({ kind: 'dq', here: true });
          i += 3;
        }
      } else if (c === "'") {
        let j = i + 1;
        while (j < script.length) {
          if (script[j] === "'" && script[j + 1] === "'") j += 2;
          else if (script[j] === "'") break;
          else j += 1;
        }
        i = j + 1;
      } else if (c === '"') {
        stack.push({ kind: 'dq', here: false });
        i += 1;
      } else if (c === '(') {
        top.depth += 1;
        i += 1;
      } else if (c === ')') {
        if (top.depth === 0 && stack.length > 1) stack.pop();
        else top.depth -= 1;
        i += 1;
      } else if (c === '`') {
        i += 2;
      } else {
        i += 1;
      }
      continue;
    }
    // In an expandable string.
    if (c === '`') {
      i += 2;
    } else if (!top.here && c === '"' && script[i + 1] === '"') {
      i += 2;
    } else if (!top.here && c === '"') {
      stack.pop();
      i += 1;
    } else if (top.here && c === '"' && script[i + 1] === '@' && atLineStart(i)) {
      stack.pop();
      i += 2;
    } else if (c === '$' && script[i + 1] === '(') {
      stack.push({ kind: 'code', depth: 0 });
      i += 2;
    } else if (c === '$' && script[i + 1] === '{') {
      const end = script.indexOf('}', i + 2);
      i = end < 0 ? script.length : end + 1;
    } else if (c === '$' && /[A-Za-z_]/.test(script[i + 1] ?? '')) {
      let j = i + 1;
      while (j < script.length && NAME.test(script[j]!)) j += 1;
      const name = script.slice(i + 1, j);
      if (script[j] === ':' && !SCOPES.has(name.toLowerCase())) {
        const line = lineAt(i);
        found.push({ name, line, text: lines[line - 1]!.trim() });
      }
      i = j;
    } else {
      i += 1;
    }
  }
  return found;
}

/** Every PowerShell script the repository runs on Windows: the workflows' pwsh steps and the launcher's .ps1 files. */
function powershellScripts(): Array<{ where: string; script: string }> {
  const out: Array<{ where: string; script: string }> = [];
  const workflows = join(ROOT, '.github', 'workflows');
  for (const file of readdirSync(workflows).filter((f) => /\.ya?ml$/.test(f)).sort()) {
    const doc = parseYaml(readFileSync(join(workflows, file), 'utf8')) as {
      jobs?: Record<string, { defaults?: { run?: { shell?: string } }; steps?: Array<{ name?: string; shell?: string; run?: string }> }>;
    };
    for (const [id, job] of Object.entries(doc.jobs ?? {})) {
      for (const step of job.steps ?? []) {
        const shell = step.shell ?? job.defaults?.run?.shell;
        if (typeof step.run === 'string' && (shell === 'pwsh' || shell === 'powershell')) {
          out.push({ where: `${file}, ${id}: ${step.name ?? '(unnamed step)'}`, script: step.run });
        }
      }
    }
  }
  const launcher = join(ROOT, 'scripts', 'windows');
  if (existsSync(launcher)) {
    for (const file of readdirSync(launcher).filter((f) => f.endsWith('.ps1')).sort()) {
      out.push({ where: `scripts/windows/${file}`, script: readFileSync(join(launcher, file), 'utf8') });
    }
  }
  return out;
}

describe('how a PowerShell string is read', () => {
  const names = (script: string) => scopedNamesInStrings(script).map((f) => f.name);

  it('finds the line that stopped both legs, and the silent form with a letter after the colon', () => {
    expect(names('throw "This leg … pglite\\PG_VERSION stayed $versionBefore: nothing was carried over."')).toEqual(['versionBefore']);
    expect(names('Write-Host "kept at $root:pglite"')).toEqual(['root']);
  });

  it('lets a real scope or drive through, in any case', () => {
    expect(names('"$env:GITHUB_SHA $Env:PATH $script:x $global:y $using:z $variable:a $function:b $local:c $private:d"')).toEqual([]);
  });

  it('lets the two delimited forms through', () => {
    expect(names('"${What}: the digest" + "$($chosen.Tag): its zip"')).toEqual([]);
  });

  it('reads nothing in single quotes, single-quoted here-strings, comments, or a variable before a space', () => {
    expect(names("'$a: b' + 'it''s $c: d'")).toEqual([]);
    expect(names("$js = @'\nconst x = { a: \"$b: c\" };\n'@\n$ok = 1")).toEqual([]);
    expect(names('# "$a: b"\n<# "$c: d" #>\n"$e : f"')).toEqual([]);
    expect(names('"`$a: b, `"$c`": d"')).toEqual([]);
  });

  it('reads a double-quoted here-string, and a string inside a $( ) inside a string', () => {
    expect(names('$t = @"\nline $a: b\n"@')).toEqual(['a']);
    expect(names('"x $(if ($p) { "$q: r" } else { \'s\' }) y"')).toEqual(['q']);
  });

  it('says where it found one', () => {
    expect(scopedNamesInStrings('$x = 1\nthrow "a $b: c"')).toEqual([{ name: 'b', line: 2, text: 'throw "a $b: c"' }]);
  });
});

describe('every PowerShell script the repository runs on Windows', () => {
  const scripts = powershellScripts();

  it('includes the Windows smoke’s steps', () => {
    expect(scripts.filter((s) => s.where.startsWith('windows-payload.yml, smoke:')).length).toBeGreaterThanOrEqual(4);
  });

  it('writes no $name: in an expandable string unless name is a scope or a drive', () => {
    const findings = scripts.flatMap(({ where, script }) =>
      scopedNamesInStrings(script).map((f) => `${where}, line ${f.line} of its script: $${f.name}: in ${f.text.slice(0, 160)}`),
    );
    expect(findings).toEqual([]);
  });
});
