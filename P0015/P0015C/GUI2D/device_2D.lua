-- This file specifies positions and look of GUI elements

format_version = "1.0"
Q=5

front = {
	S_backdrop = {{path="Reason_GUI_front_root_Panel"}},
	{
		S_analog_knob_frequency = {
			offset = {322*Q,69*Q},
			{path="Reason_GUI_front_root_Knob_Frequency", frames = 63},
		},
		S_value_display_frequency = {
			offset = {389*Q,87*Q},
			{path="70x26_5x5"},
		},
		S_analog_knob_noise_gain = {
			offset = {553*Q,48*Q},
			{path="Reason_GUI_front_root_Knob_Volume", frames = 63},
		},
		S_analog_knob_volume = {
			offset = {616*Q,48*Q},
			{path="Reason_GUI_front_root_Knob_Volume", frames = 63},
		},
		S_sequence_fader_volume = {
			offset = {697*Q,31*Q},
			{path="Reason_GUI_front_root_Fader_Volume", frames = 32},
		},
		S_pitch_wheel_pitchBend = {
			offset = {102*Q,18*Q},
			{path="Reason_GUI_front_root_Wheel_Pitch", frames = 64},
		},
		S_analog_knob_modWheel = {
			offset = {149*Q,18*Q},
			{path="Reason_GUI_front_root_Wheel_Mod", frames = 64},
		},
		S_patch_browse_group = {
			offset = {446*Q,20*Q},
			{path="PatchBrowseGroup"},
		},
		S_patch_name = {
			offset = {228*Q,25*Q},
			{path="204x10_5x5"},
		},
		S_sequence_meter_noteon = {
			offset = {64*Q,34*Q},
			{path="Reason_GUI_front_root_Lamp_NoteOn", frames = 2},
		},
		S_device_name = {
			offset = {26*Q,37*Q},
			{path="TapeVert"},
		},
		S_toggle_button_sampleplay = {
			offset = {525*Q,86*Q},
			{path="Reason_GUI_front_root_Button_SamplePlay", frames = 2},
		},
		S_analog_knob_waveform = {
			offset = {214*Q,86*Q},
			{path="Reason_GUI_front_root_Display_Waveform", frames = 2},
		},
		S_up_down_button_waveform = {
			offset = {260*Q,87*Q},
			{path="Reason_GUI_front_root_Display_Waveform_UpDown_Button", frames = 3},
		},
	},
}

folded_front = {
	S_backdrop = {{path="Reason_GUI_front_folded_root_Panel"}},
	{
		S_device_name = {
			offset = {571*Q,8*Q},
			{path="TapeHorz"},
		},
	},
}

back = {
	S_backdrop = {{path="Reason_GUI_back_root_Panel"}},
	{
		S_audio_output_socket_left = {
			offset = {443*Q,59*Q},
			{path="SharedAudioJack", frames = 3},
		},
		S_audio_output_socket_right = {
			offset = {481*Q,59*Q},
			{path="SharedAudioJack", frames = 3},
		},
		S_placeholder = {
			offset = {73*Q,102*Q},
			{path="Placeholder"},
		},
		S_device_name = {
			offset = {45*Q,29*Q},
			{path="TapeVert"},
		},
		S_cv_input_socket_note_cv = {
			offset = {252*Q,61*Q},
			{path="SharedCVJack", frames = 3},
		},
		S_cv_input_socket_gate_cv = {
			offset = {311*Q,61*Q},
			{path="SharedCVJack", frames = 3},
		},
	},
}

folded_back = {
	S_backdrop = {{path="Reason_GUI_back_folded_root_Panel"}},
	S_cable_origin = {offset={1885,75}},
	{
		S_device_name = {
			offset = {571*Q,8*Q},
			{path="TapeHorz"},
		},
	},
}

