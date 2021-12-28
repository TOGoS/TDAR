# TOGoS's Deno ContentCouch Utilities

Intention is to build up a library of functions for
working with ContentCouch data and repositories,
like hashing, storing data in repositories, and parsing of RDF objects.

To keep this cohesive, I think this should be limited
to relatively low-level library functions.
Anything specific to my own workflows should definitely not go in here,
nor should anything that shells out to the Java programs.
You might use this library to write a better recursive cache or push function,
but that function maybe shouldn't be in this library,
since at that level there's a lot of choices to be made about
interaction with the environment, caching, and so on,
which in the past I may have made wrongly, and I want it to be easy
to try again making new choices!  Hence a tight functional library.
