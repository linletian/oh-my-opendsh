# T3-B1 child preset snapshot (WP-2)

> GENERATED — do not hand-edit. Every value comes from `src/roster.ts`
> (seats, classes, routes, allowTools) projected by
> `src/child-presets.ts:buildChildPresetDefinitions()` /
> `renderChildPresetSnapshot()`, with `resolveModelRoutes()` on an EMPTY env
> (the documented defaults) and `buildAgentPersona(id)` for persona bytes.
> `tests/omo-agents/child-presets.test.ts` reads this file and asserts it
> byte-equals a fresh render; no code path rewrites it. Regenerate:
>
> ```
> node --experimental-strip-types -e "import('./patches/omo-dsh/omo-agents/src/child-presets.ts').then(m => process.stdout.write(m.renderChildPresetSnapshot()))" > tests/omo-agents/__snapshots__/child-presets.md
> ```
> (run with OMO_* route overrides cleared)

Definitions: 10 · order base 20 (concerto is order 5)

## omo-explore

- name: OMO Explore
- order: 20
- class: read-only
- maxDepth: 2
- tool-fs: {"read":true,"readImage":true,"write":false,"edit":false,"applyPatch":false}
- restriction: {"deny":["explore","hephaestus","oracle","librarian","plan-consultant","plan-reviewer","atlas","multimodal-looker","sisyphus-junior","prometheus","apply_patch","subagent","subagent_fork"]}
- persona bytes: 2105
- rows (18): persona, tool-fs, agent-instructions, tool-bash, tool-pwsh, tool-fs-search, tool-jobs, skill-filesystem, tool-skill, command-goal, tool-goal, compaction, tool-subagent-control, tool-subagent-list-agents, tool-ask-user, tool-todo, tool-web, present
- delegation rows: 0

## omo-hephaestus

- name: OMO Hephaestus
- order: 21
- class: worker
- maxDepth: 2
- tool-fs: {"read":true,"write":true,"edit":true,"applyPatch":false}
- restriction: {"deny":["explore","hephaestus","oracle","librarian","plan-consultant","plan-reviewer","atlas","multimodal-looker","sisyphus-junior","prometheus","apply_patch","subagent","subagent_fork"]}
- persona bytes: 3736
- rows (18): persona, tool-fs, agent-instructions, tool-bash, tool-pwsh, tool-fs-search, tool-jobs, skill-filesystem, tool-skill, command-goal, tool-goal, compaction, tool-subagent-control, tool-subagent-list-agents, tool-ask-user, tool-todo, tool-web, present
- delegation rows: 0

## omo-oracle

- name: OMO Oracle
- order: 22
- class: read-only
- maxDepth: 2
- tool-fs: {"read":true,"readImage":true,"write":false,"edit":false,"applyPatch":false}
- restriction: {"deny":["explore","hephaestus","oracle","librarian","plan-consultant","plan-reviewer","atlas","multimodal-looker","sisyphus-junior","prometheus","apply_patch","subagent","subagent_fork"]}
- persona bytes: 6070
- rows (18): persona, tool-fs, agent-instructions, tool-bash, tool-pwsh, tool-fs-search, tool-jobs, skill-filesystem, tool-skill, command-goal, tool-goal, compaction, tool-subagent-control, tool-subagent-list-agents, tool-ask-user, tool-todo, tool-web, present
- delegation rows: 0

## omo-librarian

- name: OMO Librarian
- order: 23
- class: read-only
- maxDepth: 2
- tool-fs: {"read":true,"readImage":true,"write":false,"edit":false,"applyPatch":false}
- restriction: {"deny":["explore","hephaestus","oracle","librarian","plan-consultant","plan-reviewer","atlas","multimodal-looker","sisyphus-junior","prometheus","apply_patch","subagent","subagent_fork"]}
- persona bytes: 4847
- rows (18): persona, tool-fs, agent-instructions, tool-bash, tool-pwsh, tool-fs-search, tool-jobs, skill-filesystem, tool-skill, command-goal, tool-goal, compaction, tool-subagent-control, tool-subagent-list-agents, tool-ask-user, tool-todo, tool-web, present
- delegation rows: 0

## omo-plan-consultant

- name: OMO Plan-consultant
- order: 24
- class: read-only
- maxDepth: 2
- tool-fs: {"read":true,"readImage":true,"write":false,"edit":false,"applyPatch":false}
- restriction: {"deny":["explore","hephaestus","oracle","librarian","plan-consultant","plan-reviewer","atlas","multimodal-looker","sisyphus-junior","prometheus","apply_patch","subagent","subagent_fork"]}
- persona bytes: 9636
- rows (18): persona, tool-fs, agent-instructions, tool-bash, tool-pwsh, tool-fs-search, tool-jobs, skill-filesystem, tool-skill, command-goal, tool-goal, compaction, tool-subagent-control, tool-subagent-list-agents, tool-ask-user, tool-todo, tool-web, present
- delegation rows: 0

## omo-plan-reviewer

- name: OMO Plan-reviewer
- order: 25
- class: read-only
- maxDepth: 2
- tool-fs: {"read":true,"readImage":true,"write":false,"edit":false,"applyPatch":false}
- restriction: {"deny":["explore","hephaestus","oracle","librarian","plan-consultant","plan-reviewer","atlas","multimodal-looker","sisyphus-junior","prometheus","apply_patch","subagent","subagent_fork"]}
- persona bytes: 8510
- rows (18): persona, tool-fs, agent-instructions, tool-bash, tool-pwsh, tool-fs-search, tool-jobs, skill-filesystem, tool-skill, command-goal, tool-goal, compaction, tool-subagent-control, tool-subagent-list-agents, tool-ask-user, tool-todo, tool-web, present
- delegation rows: 0

## omo-atlas

- name: OMO Atlas
- order: 26
- class: orchestrator
- maxDepth: 2
- tool-fs: {"read":true,"write":true,"edit":true,"applyPatch":false}
- restriction: null
- persona bytes: 11290
- rows (19): persona, tool-fs, agent-instructions, tool-bash, tool-pwsh, tool-fs-search, tool-jobs, skill-filesystem, tool-skill, command-goal, tool-goal, compaction, tool-subagent-control, tool-subagent-list-agents, tool-ask-user, tool-todo, tool-web, present, delegation
- delegation rows: 10
  - tool-subagent-explore → agentPreset=omo-explore provider=spawn toolName=explore maxDepth=2 agentOptions={"provider":"deepseek","model":"deepseek-flash"}
  - tool-subagent-hephaestus → agentPreset=omo-hephaestus provider=spawn toolName=hephaestus maxDepth=2 agentOptions={"provider":"deepseek-official","model":"deepseek-v4-pro"}
  - tool-subagent-oracle → agentPreset=omo-oracle provider=spawn toolName=oracle maxDepth=2 agentOptions={"provider":"deepseek-official","model":"deepseek-v4-pro"}
  - tool-subagent-librarian → agentPreset=omo-librarian provider=spawn toolName=librarian maxDepth=2 agentOptions={"provider":"deepseek","model":"deepseek-flash"}
  - tool-subagent-plan-consultant → agentPreset=omo-plan-consultant provider=spawn toolName=plan-consultant maxDepth=2 agentOptions={"provider":"deepseek-official","model":"deepseek-v4-pro"}
  - tool-subagent-plan-reviewer → agentPreset=omo-plan-reviewer provider=spawn toolName=plan-reviewer maxDepth=2 agentOptions={"provider":"deepseek-official","model":"deepseek-v4-pro"}
  - tool-subagent-atlas → agentPreset=omo-atlas provider=spawn toolName=atlas maxDepth=2 agentOptions={"provider":"deepseek-official","model":"deepseek-v4-pro"}
  - tool-subagent-multimodal-looker → agentPreset=omo-multimodal-looker provider=spawn toolName=multimodal-looker maxDepth=2 agentOptions={"provider":"deepseek-official","model":"deepseek-flash"}
  - tool-subagent-sisyphus-junior → agentPreset=omo-sisyphus-junior provider=spawn toolName=sisyphus-junior maxDepth=2 agentOptions={"provider":"deepseek","model":"deepseek-flash"}
  - tool-subagent-prometheus → agentPreset=omo-prometheus provider=spawn toolName=prometheus maxDepth=2 agentOptions={"provider":"deepseek-official","model":"deepseek-v4-pro"}

## omo-multimodal-looker

- name: OMO Multimodal-looker
- order: 27
- class: allowlist
- maxDepth: 2
- tool-fs: {"read":true,"readImage":true,"write":false,"edit":false,"applyPatch":false}
- restriction: {"allow":["read","read_image"]}
- persona bytes: 5453
- rows (2): persona, tool-fs
- delegation rows: 0

## omo-sisyphus-junior

- name: OMO Sisyphus-junior
- order: 28
- class: worker
- maxDepth: 2
- tool-fs: {"read":true,"write":true,"edit":true,"applyPatch":false}
- restriction: {"deny":["explore","hephaestus","oracle","librarian","plan-consultant","plan-reviewer","atlas","multimodal-looker","sisyphus-junior","prometheus","apply_patch","subagent","subagent_fork"]}
- persona bytes: 5225
- rows (18): persona, tool-fs, agent-instructions, tool-bash, tool-pwsh, tool-fs-search, tool-jobs, skill-filesystem, tool-skill, command-goal, tool-goal, compaction, tool-subagent-control, tool-subagent-list-agents, tool-ask-user, tool-todo, tool-web, present
- delegation rows: 0

## omo-prometheus

- name: OMO Prometheus
- order: 29
- class: read-only
- maxDepth: 2
- tool-fs: {"read":true,"readImage":true,"write":false,"edit":false,"applyPatch":false}
- restriction: {"deny":["explore","hephaestus","oracle","librarian","plan-consultant","plan-reviewer","atlas","multimodal-looker","sisyphus-junior","prometheus","apply_patch","subagent","subagent_fork"]}
- persona bytes: 11602
- rows (18): persona, tool-fs, agent-instructions, tool-bash, tool-pwsh, tool-fs-search, tool-jobs, skill-filesystem, tool-skill, command-goal, tool-goal, compaction, tool-subagent-control, tool-subagent-list-agents, tool-ask-user, tool-todo, tool-web, present
- delegation rows: 0

