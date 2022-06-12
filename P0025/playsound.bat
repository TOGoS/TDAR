@echo off
deno run -A rendersound.ts %* | sgtatool --output-format=au - | ffplay -nodisp -autoexit -
