# TOGoS's Deno Shapes (tdshapes) Library

Types and utility functions for dealing with 2D and 3D shapes.

## Origin

As of 2022-04-08, the only reasn this is here is because I ported
Shape2D over from TTSGCG, and liked it so much that I went
and refactored a bunch of vector code, which kind of sprawled
all over several files, and became tdvectormath@0.1, because I
didn't want it cluttering up tdshapes, which is now just Shape2D.ts.
Hmph!

## Goals

Functions for manipulating 2D shapes, where a 2D shape is defined as a
path (with straight and/or curved segments), or as a
union/intersection/etc of other 2D shapes.
Or possibly as some other function of another shape.

I'd like to visualize shapes via Canvas and/or SVGs,
and be able to export the algorithmic code as OpenSCAD functions.

So, the goal is a hand-wavey 'centralizeed library of representations
and transformation algorithms on 2D shapes', which would obsolete:
- Some OpenSCAD code
- Some TTSGCG code

While also making nice visualizations for the web.

### [2025-01-05] Stream of Consciousness

As of [2025-01-05], I've been doing a bit of vector/polygon math
in OpenSCAD (TOGPath1.scad, etc).  Some of it's a bit buggy.

I kind of want to come up with better algorithms for modifying 2D
shapes in a language that I can then compile to OpenSCAD or to
other languages.

Which in the age of LLMs might be a little silly,
since it might be 'easier' to just write it in TypeScript
and then have ChatGPT translate it for me as needed.

Why don't I just write this stuff in Scheme, then?
Or Haxe.  Or Raku.

All this wishy-washiness is, I think, a symptom of cart-before-horsism.
I would make more progress if I had a specific target in mind.
