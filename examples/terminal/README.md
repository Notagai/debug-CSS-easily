# Manual terminal checks

Copy this directory from the checkout or from the installed package at
`node_modules/stylehelper/examples/terminal` into your test project as
`terminal-fixtures`. From the test project, start `npx --no-install stylehelper`,
or start the global command with `stylehelper`. For automatic detection with
a bare `scan`, start StyleHelper from inside the fixture directory.

At the `stylehelper ›` prompt, try these commands in order.

```text
help
scan all
scan "terminal-fixtures/index.html"
inspect 0
explain '.card > [data-note="hello world"]' color
expect "#message" color blue
expect "#message" color rgb(0, 0, 255)
expect "#message" color red
explain "#clipped" overflow-x
fix all
expect --save "#message" color blue
fix 0-8
check
fix 0-8 --yolo
check
expect "#message" color blue
watch on
```

The project scan groups findings under both HTML files with distinct IDs.
The single-page scan lists a color conflict for `#message` and horizontal overflow for
`#clipped` as separate findings. Both blue expectations initially mismatch,
while red matches. The first `fix all` skips the findings. After you record blue
as the intended value, `fix 0-8` previews the ID rule edit with a line number and
skips the overflow finding. The first `check` reports a mismatch. After
`fix 0-8 --yolo` saves the edit, the second `check` passes. Change the ID rule back
to `color: red` and save. Watch reloads and scans
the page again.

```text
watch off
scan "terminal-fixtures/layer order.html"
explain "#label" color
expect "#label" color rebeccapurple
reload
explain ".missing" color
explain "#label" colour
exit
```

If you started inside the fixture directory, use `scan index.html` and `scan "layer order.html"`.
The later layer wins over the ID selector. The missing element and misspelled
property produce errors and leave the prompt available.
