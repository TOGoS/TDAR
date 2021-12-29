-- This file specifies positions and look of GUI elements

format_version = "1.0"
Q=5

small_knob_size = 20
big_knob_size = 50

-- knob_xy = {(754 - big_knob_size)/2*Q, (69 - big_knob_size)/2*Q};
-- print("{(754 - big_knob_size)/2*Q, (69 - big_knob_size)/2*Q} = {"..knob_xy[1]..", "..knob_xy[2].."}" )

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
			offset = {math.floor((754 - big_knob_size)/2)*Q, math.floor((69 - big_knob_size)/2)*Q},
			-- offset = {352*Q, 15*Q},
			{path="knob", frames = 64}
		}
	},
}

folded_front = {
	S_backdrop = {{path="front-folded"}},
	{
		S_device_name = {
			offset = {571*Q,8*Q},
			{path="TapeHorz"},
		},
		S_frequency_knob = {
			offset = {math.floor((754 - small_knob_size)/2)*Q, math.floor((30 - small_knob_size)/2)*Q},
			{path="small-knob", frames = 64}
		}
	},
}

back = {
	S_backdrop = {{path="back"}},
	{
		S_audio_output_socket_left = {
			offset = {384*Q,10*Q},
			{path="SharedAudioJack", frames = 3},
		},
		S_audio_output_socket_right = {
			offset = {384*Q,39*Q},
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
			offset = {266*Q,10*Q},
			{path="SharedCVJack", frames = 3},
		},
		S_cv_input_socket_gate_cv = {
			offset = {266*Q,39*Q},
			{path="SharedCVJack", frames = 3},
		},
	},
}

folded_back = {
	S_backdrop = {{path="back-folded"}},
	S_cable_origin = {offset={1885,75}},
	{
		S_device_name = {
			offset = {571*Q,8*Q},
			{path="TapeHorz"},
		},
	},
}

