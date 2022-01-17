@echo off

deno run -A --import-map=%~dp0../import-map.json %~dp0../packages/sgutils@0.1/activetool.ts %*
