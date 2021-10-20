WHAT IS THIS?
	This is an example rack extension that uses custom displays. It's quite simple, but demonstrates a few concepts:
		- Connection of properties to displays
		- Text output
		- Custom invalidation
		- Multiple properties connected to same display (ADSR curve)
		
	The drawing code is in the file display.lua

GET STARTED
	Build using XCode or Visual Studio. The build
	scripts (build.py) also installs the rack extension by copying the resulting .lua files, resources and .dll/.dylib to 
	the Rack Extensions folder placed in 
		Windows: %APPDATA%\Propellerhead Software\RackExtensions_Dev
		Mac: ~/Library/Application Support/Propellerhead Software/RackExtensions_Dev
		
	If you want to build using command line, use Python 2.7 and check out build.py found in SDK_DIR/Tools/Build.
	
	To get right into the start point where audio is rendered, check out JukeboxExports.cpp/RenderRealtime and 
	DisplayTestEffect.h/RenderBatch

CODE PROJECT OVERVIEW
	For this example project the most important file is display.lua. This is where the actual drawing of the displays are
	done. Properties are defined in motherboard_def.lua and properties are connected to the displayes in hdgui.lua.
	
	There is also GUI "project", found under /GUI, that is to be used with the Rack Extension Designer. The file to open
	in Rack Extension Designer is GUI/CustomDisplayDevice.device. The elements in the front view of the device are placed
	in the file GUI/resources/scenegraphs/front.sg. The GUI texts are in the file Resources/English/texts.lua.
	
	Declaring all possible properties and configuration of the rack extension is done via the lua scripts found under 
	/Scripts. Note that the gui.lua script is generated via the GUI/scripts/hdgui.lua and Rack Extension Designer.

TIPS
	When you're developing your rack extensions it's nice to get a fast workflow. Make sure your build process installs 
	the rack extension in Recon by copying the relevant files. As long as there are no instances of the rack extension in 
	the open song, the .dll/.dylib should be replaceable. By using "Delete devices and tracks" in Recon, then build/install
	and then press "Undo" you can quickly make the library replaceable on disk and still get working in the state you left
	off.
