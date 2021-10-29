-- This file specifies "bindings between 2D GUI resources and host UI widgets"
-- (https://developer.reasonstudios.com/documentation/rack-extension-sdk/4.3.0/jukebox-scripting-specification#hd_gui)

format_version = "2.0"
Q=5

front = jbox.panel{
	graphics = { node = "S_backdrop" },
	widgets = {
		jbox.analog_knob{
			graphics = { node = "S_analog_knob_frequency", hit_boundaries = { left=Q*12, top=Q*12, right=Q*12, bottom=Q*12 } },
			value = "/custom_properties/frequency",
		},
		jbox.value_display{
			graphics = { node = "S_value_display_frequency" },
			value = "/custom_properties/frequency",
			show_automation_rect = false,
			text_style = "Bold LCD font",
			text_color = { 22, 14, 161, 255 },
		},
		jbox.analog_knob{
			graphics = { node = "S_analog_knob_noise_gain", hit_boundaries = { left=Q*12, top=Q*12, right=Q*12, bottom=Q*12 } },
			value = "/custom_properties/noise_gain",
		},
		jbox.analog_knob{
			graphics = { node = "S_analog_knob_volume", hit_boundaries = { left=Q*12, top=Q*12, right=Q*12, bottom=Q*12 } },
			value = "/custom_properties/volume",
		},
		jbox.sequence_fader{
			graphics = { node = "S_sequence_fader_volume", hit_boundaries = { left=Q*2, top=Q*15, right=Q*2, bottom=Q*6 } },
			value = "/custom_properties/volume",
			handle_size = 24,
			inset1 = 7,
			inset2 = 7,
		},
		jbox.pitch_wheel{
			graphics = { node = "S_pitch_wheel_pitchBend" },
			value = "/custom_properties/pitchBend",
		},
		jbox.analog_knob{
			graphics = { node = "S_analog_knob_modWheel" },
			value = "/custom_properties/modWheel",
		},
		jbox.patch_browse_group{
			graphics = { node = "S_patch_browse_group" },
		},
		jbox.patch_name{
			graphics = { node = "S_patch_name" },
			fg_color = { 0, 0, 0 },
			loader_alt_color = { 0, 0, 0 },
			center = true,
			text_style = "Bold LCD font",
		},
		jbox.sequence_meter{
			graphics = { node = "S_sequence_meter_noteon" },
			value = "/custom_properties/noteon",
		},
		jbox.device_name{
			graphics = { node = "S_device_name" },
		},
		jbox.toggle_button{
			graphics = { node = "S_toggle_button_sampleplay", hit_boundaries = { left=Q*3, top=Q*2, right=Q*3, bottom=Q*3 } },
			value = "/custom_properties/sampleplay",
		},
		jbox.analog_knob{
			graphics = { node = "S_analog_knob_waveform", hit_boundaries = { left=Q*0, top=Q*1, right=Q*0, bottom=Q*1 } },
			value = "/custom_properties/waveform",
		},
		jbox.up_down_button{
			graphics = { node = "S_up_down_button_waveform", hit_boundaries = { left=Q*1, top=Q*2, right=Q*1, bottom=Q*1 } },
			value = "/custom_properties/waveform",
			show_automation_rect = false,
		},
	},
}

folded_front = jbox.panel{
	graphics = { node = "S_backdrop" },
	widgets = {
		jbox.device_name{
			graphics = { node = "S_device_name" },
		},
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

