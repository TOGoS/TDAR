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

## See Also

As of [2025-01-05]:
- Scratch38-S0010 has the start of some OpenSCAD-generation Unison code
- P0024 is actually ahead of this bracnh w.r.t. shape classes
