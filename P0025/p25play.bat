@echo off
deno run p25play.ts %* | sgtatool --output-format=au - | ffplay -nodisp -autoexit -
