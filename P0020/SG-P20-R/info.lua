format_version = "1.0"

version_number = "0.0.1d1"

-- Note that changing this file requires a Reason/Recon restart

-- Max 40 chars
long_name = "SG-P20-R ("..version_number..") - Hello world?"

-- Max 20 chars
medium_name = "SG-P20-R "..version_number

-- Max 10 chars
short_name = "SG-P20-R"

product_id = "net.nuke24.sg2100.p0020-r"
manufacturer = "SynthGen, LLC"
device_type = "instrument"
supports_patches = true
default_patch = "/Public/Plain Sinus.repatch"
accepts_notes = true
auto_create_track = true
auto_create_note_lane = true
supports_performance_automation = true
device_height_ru = 2
automation_highlight_color = {r = 60, g = 255, b = 2}
