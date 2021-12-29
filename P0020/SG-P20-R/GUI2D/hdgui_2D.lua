-- This file specifies "bindings between 2D GUI resources and host UI widgets"
-- (https://developer.reasonstudios.com/documentation/rack-extension-sdk/4.3.0/jukebox-scripting-specification#hd_gui)

format_version = "2.0"
Q=5

front = jbox.panel{
	graphics = { node = "S_backdrop" },
	widgets = {
		jbox.patch_browse_group{
			graphics = { node = "S_patch_browse_group" },
		},
		jbox.patch_name{
			graphics = { node = "S_patch_name" },
			fg_color = { 192, 192, 0 },
			loader_alt_color = { 0, 0, 0 },
			center = true,
			text_style = "Bold LCD font",
		},
		jbox.device_name{
			graphics = { node = "S_device_name" },
		},
		jbox.analog_knob{
			graphics = { node = "S_frequency_knob", hit_boundaries = { left=Q*2, top=Q*2, right=Q*2, bottom=Q*2 } },
			value = "/custom_properties/frequency"
		}
	},
}

folded_front = jbox.panel{
	graphics = { node = "S_backdrop" },
	widgets = {
		jbox.device_name{
			graphics = { node = "S_device_name" },
		},
		jbox.analog_knob{
			graphics = { node = "S_frequency_knob", hit_boundaries = { left=Q*2, top=Q*2, right=Q*2, bottom=Q*2 } },
			value = "/custom_properties/frequency"
		}
	},
}

back = jbox.panel{
	graphics = { node = "S_backdrop" },
	widgets = {
		jbox.audio_output_socket{
			graphics = { node = "S_audio_output_socket_left" },
			socket = "/audio_outputs/left",
		},
		jbox.audio_output_socket{
			graphics = { node = "S_audio_output_socket_right" },
			socket = "/audio_outputs/right",
		},
		jbox.placeholder{
			graphics = { node = "S_placeholder" },
		},
		jbox.device_name{
			graphics = { node = "S_device_name" },
		},
		jbox.cv_input_socket{
			graphics = { node = "S_cv_input_socket_note_cv" },
			socket = "/cv_inputs/note_cv",
		},
		jbox.cv_input_socket{
			graphics = { node = "S_cv_input_socket_gate_cv" },
			socket = "/cv_inputs/gate_cv",
		},
	},
}

folded_back = jbox.panel{
	graphics = { node = "S_backdrop" },
	cable_origin = { node = "S_cable_origin" },
	widgets = {
		jbox.device_name{
			graphics = { node = "S_device_name" },
		},
	},
}

