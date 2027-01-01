// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THREE SCANS UNDER ONE MESSAGE-ID, AS THE MANAGED GATE WALKS THEM (workplan
 * 0092 T17; 2027-01-01).
 *
 * No pull request runs the managed gate. So its section about three emails that
 * share a Message-ID runs here exactly as the script has it, with the real `jq`.
 * The two mailboxes, the pass and the API are stand-ins that can do one thing
 * wrong each: what the product did until T17, and what it could do next.
 *
 *  - it says nothing against a stack that does it right, and leaves no email and
 *    no row of its own behind;
 *  - it fails on each thing that goes wrong, by the sentence that is about it.
 */

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const script = readFileSync(join(import.meta.dirname, '..', 'deploy/compose/smoke-managed.sh'), 'utf8');
const FROM = 'note "mail, three scans under one Message-ID (0092 T17)"';
const TO = '# Tenant B — calendar, contacts, files and tasks, against the demo Nextcloud.';
const section = script.slice(script.indexOf(FROM), script.indexOf(TO));

/** A mailbox is a file with a line per scan: its number, whether it was read, and where it lies. */
const STAND_INS = String.raw`
set -uo pipefail
API=http://api VERIFY_MAPPING=m1 VERIFY_TENANT=t1 VERIFY_TOKEN=tok REPO_ROOT=/repo POLLS=3 POLL_SLEEP=0
FAULT="$2"; cd "$1"; touch old new answered
echo "9 read inbox" >> new # an earlier run died here
note() { :; }
fail_at() { echo "FAIL: $1"; }
q() { echo "$1" >> sql; }
node() {
  local box=old
  [ "$IMAP_USER" != target@dev.local ] || box=new
  shift
  local what="$1"; shift
  case "$what" in
    put) for n in "$@"; do echo "$n read inbox" >> "$box"; done ;;
    unread) sed -i "s/^$1 read/$1 unread/" "$box" ;;
    throw-away) for n in "$@"; do sed -i "s/^\($n .*\) inbox/\1 bin/" "$box"; done ;;
    remove) [ "$FAULT" != "the mail server is down" ] || return 1; : > "$box" ;;
    list) echo "$(held inbox "$box"); in the bin: $(held bin "$box")"; return 0 ;;
  esac
  echo "$what done"
}
held() { awk -v at="$1" '$3 == at { s = s (s ? ", " : "") $1 " " $2 } END { print s ? s : "none" }' <(sort "$2"); }
asked() {
  [ "$FAULT" != "nobody is asked while others are there" ] || return 0
  if [ "$FAULT" = "all three are asked about" ] && grep -q bin old; then printf '1\n2\n3\n'; return 0; fi
  awk '$3 == "bin" { print $1 }' old | while read -r n; do grep -q "^$n " answered || echo "$n"; done
}
sync_and_wait() {
  [ "$1 $2 $3" = "t1 m1 tok" ] || echo "FAIL: another migration was asked for a pass"
  while read -r n read at; do
    [ "$at" = inbox ] || continue
    if grep -q "^$n " new; then
      [ "$FAULT" != "the mark goes to another" ] || { [ "$read" = read ] || n=1; }
      sed -i "s/^$n [a-z]* /$n $read /" new
    elif [ "$FAULT" != "the first alone is copied" ] || [ "$n" = 1 ]; then
      echo "$n $read inbox" >> new
      [ "$FAULT" != "each comes twice" ] || echo "$n $read inbox" >> new
    fi
  done < old
  [ "$FAULT" != "nobody has to press" ] || { ! grep -q bin old || sed -i 's/inbox/bin/' new; }
  [ "$FAULT" != "another one goes at the next pass" ] || { ! grep -q apply answered || sed -i 's/^1 read inbox/1 read bin/' new; }
  [ "$FAULT" != "it comes back at the next pass" ] || { ! grep -q apply answered || sed -i 's/^3 read bin/3 read inbox/' new; }
}
http() {
  local n
  case "$1 $2" in
    "GET http://api/api/migrations/m1/deletions")
      echo "200 $(asked | jq -Rcn --arg run "($SC_RUN)" \
        '{m1: {confirmed: ([{displayName: "Scan 7 (scans-another-run)", evidence: "trashed", naturalKeyHash: "h7"}, {evidence: "trashed", naturalKeyHash: "h8"}] + [inputs | {displayName: "Scan \(.) \($run)", evidence: "trashed", naturalKeyHash: "h\(.)"}])}}')" ;;
    "POST http://api/api/migrations/m1/deletions/h"?"/apply")
      n="$2"; n="$(echo "$n" | sed 's,/apply$,,; s/.*h//')"
      [ "$FAULT" = "it is asked about again" ] || echo "$n apply" >> answered
      [ "$FAULT" != "the press takes another" ] || n=1
      if [ "$FAULT" = "the press takes all three" ]; then sed -i 's/inbox/bin/' new; else sed -i "s/^\($n .*\) inbox/\1 bin/" new; fi
      echo '202 {}' ;;
    "GET http://api/api/migrations/m1/deletions/h"?"/receipt")
      if [ "$FAULT" = "the worker refuses" ]; then echo '200 {"state":"refused","code":"not_ours"}'; else echo '200 {"state":"applied","kind":"binned"}'; fi ;;
    *) echo "404 {}" ;;
  esac
}
`;

let dir = '';
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'three-scans-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** What the section says against a stack with this fault, and what it leaves behind. */
function walk(fault: string): { readonly fails: string[]; readonly said: string } {
  writeFileSync(join(dir, 'walk.sh'), `${STAND_INS}\n${section}`);
  const said = execFileSync('bash', [join(dir, 'walk.sh'), dir, fault], { encoding: 'utf8' });
  return { fails: [...said.matchAll(/^FAIL: (.*)$/gm)].map((line) => line[1]!), said };
}
const left = (name: string): string => readFileSync(join(dir, name), 'utf8');

describe('the managed gate, with three scans under one Message-ID', () => {
  it('has the section, before the other tenant is checked', () => {
    expect(script.split(FROM)).toHaveLength(2);
    expect(script.split(TO)).toHaveLength(2);
    expect(section.length).toBeGreaterThan(2000);
  });

  it('says nothing against a stack that does it right, and takes back what it added', () => {
    const { fails, said } = walk('');
    expect(fails, said).toEqual([]);
    expect(said).toContain('each is in the new inbox once');
    expect(said).toContain("that one is in the new account's bin, the other two are in its inbox");
    expect([left('old'), left('new')]).toEqual(['', '']);
    // Before it begins and when it is done: an earlier run that died here left its own.
    const theirRows = /AND i\.domain = 'email' AND i\.display_name LIKE 'Scan % \(scans-%'$/;
    const sql = left('sql').split('\n').filter(Boolean);
    expect(sql.map((one) => one.split(' ').slice(0, 3).join(' '))).toEqual(['DELETE FROM apply_receipt', 'DELETE FROM item', 'DELETE FROM apply_receipt', 'DELETE FROM item']);
    for (const one of sql) {
      expect(one).toMatch(theirRows);
      expect(one).toContain("i.tenant_id = 't1' AND i.mapping_id = 'm1'");
    }
  });

  it.each([
    ['the first alone is copied', 'of three emails under one Message-ID not each arrived once'],
    ['each comes twice', 'of three emails under one Message-ID not each arrived once'],
    ['the mark goes to another', 'a mark on one of three emails under one Message-ID did not come to that one alone'],
    ['nobody is asked while others are there', 'of three emails under one Message-ID the one that was thrown away was not the one that is asked about'],
    ['all three are asked about', 'of three emails under one Message-ID the one that was thrown away was not the one that is asked about'],
    ['nobody has to press', 'an email was removed that nobody pressed'],
    ['the worker refuses', 'the removal of one of three emails under one Message-ID was not carried out'],
    ['the press takes another', 'a removal of one of three emails under one Message-ID did not take that one alone'],
    ['the press takes all three', 'a removal of one of three emails under one Message-ID did not take that one alone'],
    ['it is asked about again', 'a removal of one of three emails under one Message-ID did not take that one alone'],
    ['another one goes at the next pass', 'a removal of one of three emails under one Message-ID did not take that one alone'],
    ['it comes back at the next pass', 'a removal of one of three emails under one Message-ID did not take that one alone'],
  ])('fails where %s', (fault, sentence) => {
    const { fails, said } = walk(fault);
    expect(fails, said).toEqual([sentence]);
    // And what it added is taken back all the same.
    expect([left('old'), left('new')]).toEqual(['', '']);
  });

  it('fails where the mail server does not answer, and removes no row of an email that may be there', () => {
    const { fails } = walk('the mail server is down');
    expect(fails).toContain("an earlier run's scans could not be taken back");
    expect(() => left('sql')).toThrow();
  });
});
