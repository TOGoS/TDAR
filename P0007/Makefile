sgtaconv.exe:
	cc sgtaconv.c -lws2_32 -o sgtaconv.exe

hello-sine.sgta:
	csi -script hello-sine.scm > hello-sine.sgta

hello-sine.au: hello-sine.sgta sgtaconf.exe
	sgtaconv.exe <hello-sine.sgta >hello-sine.au

binout.exe:
	csc binout.csc
