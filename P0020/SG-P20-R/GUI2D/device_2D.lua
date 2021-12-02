-- This file specifies positions and look of GUI elements

format_version = "1.0"
Q=5

front = {
	S_backdrop = {{path="front"}},
	{
		S_patch_browse_group = {
			offset = {250*Q,30*Q},
			{path="PatchBrowseGroup"},
		},
		S_patch_name = {
			offset = {45*Q,30*Q},
			-- {path="204x10_5x5"},
			{path="bwaffle"},
		},
		S_device_name = {
			offset = {571*Q,8*Q},
			{path="TapeHorz"},
		},
		S_frequency_knob = {
			-- size is 5/4in, or about 42reasonldpx (rounded down)
			offset = {350*Q, 13*Q},
			{path="knob", frames = 64}
		}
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
	S_backdrop = {{path="back"}},
	{
		S_audio_output_socket_left = {
			offset = {443*Q,29*Q},
			{path="SharedAudioJack", frames = 3},
		},
		S_audio_output_socket_right = {
			offset = {481*Q,29*Q},
			{path="SharedAudioJack", frames = 3},
		},
		S_placeholder = {
			offset = {73*Q,8*Q},
			{path="Placeholder"},
		},
		S_device_name = {
			offset = {571*Q,8*Q},
			{path="TapeHorz"},
		},
		S_cv_input_socket_note_cv = {
			offset = {252*Q,31*Q},
			{path="SharedCVJack", frames = 3},
		},
		S_cv_input_socket_gate_cv = {
			offset = {311*Q,31*Q},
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

