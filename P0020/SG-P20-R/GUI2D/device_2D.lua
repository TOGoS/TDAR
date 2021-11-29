-- This file specifies positions and look of GUI elements

format_version = "1.0"
Q=5

front = {
	S_backdrop = {{path="front"}},
	{
		S_device_name = {
			offset = {26*Q,37*Q},
			{path="TapeVert"},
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
	S_backdrop = {{path="back"}},
	{
		S_audio_output_socket_left = {
			offset = {443*Q,59*Q},
			{path="SharedAudioJack", frames = 3},
		},
		S_audio_output_socket_right = {
			offset = {481*Q,59*Q},
			{path="SharedAudioJack", frames = 3},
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

