import type { Template } from '../types';

/** The headings of a finding are the ones a bug report looks for. */
const builtIn: Template[] = [
  {
    name: 'New target',
    body: `## Scope

- In scope:
- Out of scope:
- Rules:

## Accounts

-

## First look

- [ ] Read the rules and earlier reports
- [ ] List the pages and endpoints
- [ ] Create two test accounts
- [ ] Note the software and versions
- [ ] Check what each role can do

## Ideas to try

- [ ]`,
  },
  {
    name: 'Finding',
    body: `## Summary



## Steps to reproduce

1.

## Impact



## Proof



## Fix

`,
  },
  {
    name: 'Reverse engineering a function',
    body: `## Where

- File:
- Address:
- Called from:

## What it does



## Inputs and output

| Name | Type | Meaning |
| --- | --- | --- |
|  |  |  |

## Pseudocode

\`\`\`c

\`\`\`

## Open questions

- [ ]`,
  },
];

/** A saved template replaces the built-in one with the same name. The built-in ones are for security research. */
export function allTemplates(saved: Template[], research = true) {
  if (!research) return saved;
  const names = saved.map((template) => template.name.toLowerCase());
  return [...builtIn.filter((template) => !names.includes(template.name.toLowerCase())), ...saved];
}
