# TDAR -- TOGoS's Deno Active URI Resolver

`urn:oid:1.3.6.1.4.1.44868.261.45`

TDAR resolves *active expressions*: serialized computation trees
written as URIs, whose operands are themselves URIs -- including
content-addressed ones (`urn:sha1:`, `urn:bitprint:`).  A term
either resolves to a concrete URI (pure reads, cacheable forever)
or names an **active function** in a registered vocabulary, whose
implementation runs with an injected resolver, so results can be
computed lazily, cached by content key, and moved between
machines as data.

This is the extraction of the resolver that lived in
SynthGen2100 `P0019/packages/tdar@0.1` (circa 2021-2022), carried
with its full history.  Design notes and the architecture dialogue
that motivated the revival live in Scratch38-S0041's DEVLOG.

## Packages

| Path (from the original layout) | Role |
|---|---|
| `tdar@0.1` | Active resolver, expression grammar, KV store |
| `tdccu@0.1` | Content-addressed datastores (file/memory blobs) |
| `fsaction@0.1` | Serialized filesystem actions + runner |
| `tdtypes@0.1` | Core interfaces (BlobLike1, Datastore1, synx) |
| `tddims@0.1` | Dimensional values / rational numbers |

`tdccu` imports `tdar` (one edge, `checkout.ts`), so the two are
one unit; the closure has no other internal dependencies.
External deps are URL imports (deno std, tdbuilder, tef).

## Tests

    deno test --config deno.json src/lib/ts

The import map keeps the historical `SGP0019PACKAGES/` prefix
working so sources are unmodified.

## Status

Extracted 2026-11-28 from SynthGen2100 `P0019` (filtered history;
restructure and tooling in follow-up commits).  Licensed MIT
(upstream carried no license; the grant originates here).

### 2026 port fixes made during extraction

- `fsaction@0.1/_util/readonlify`: `chmod` is now awaited and
  short-circuits on POSIX (it previously *unconditionally* spawned
  Windows `attrib`, so the function rejected on Linux); its tests
  assert attribute-refusal on Windows, mode bits on POSIX
  (after fixing the mask: `0o333` cleared EXECUTE bits and kept owner-write -- a bug masked by attrib on Windows).
- `deno check` (not `deno test`) reports ~11 type errors, mostly in
  `tdtypes@0.1/BlobLike1.ts`, from five years of tightening
  (e.g. invalid hex escapes caught by newer parsers).  Deferred as
  a separate pass: the suite runs `--no-check`, and the fixes want
  the author's opinions in the loop.

Tests:

    deno test --no-check --allow-read --allow-write --allow-env --allow-run src/lib

## Provenance

Forked from https://gitlab.com/TOGoS/SynthGen2100 (local:
`~/proj/SynthGen2100`) on 2026-11-28 by filtering `master`
(history preserved; paths rewritten in follow-up commits).
First TDAR commit: see `git log --follow -- src/lib/ts/tdar@0.1/activeresolver.ts`
past the restructure boundary.
