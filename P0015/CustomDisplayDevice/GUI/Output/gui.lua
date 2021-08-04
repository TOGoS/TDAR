format_version = "4.0"
front = jbox.panel{
	backdrop = jbox.image{path="Reason_GUI_front_root_Panel"},
	widgets = {
		jbox.custom_display{
			transform = {38,55},
			values = { "/custom_properties/volume", },
			display_height_pixels = 159,
			display_width_pixels = 205,
			draw_function = "draw_volume",
			height = 167,
			width = 215,
			show_remote_box = true,
			show_automation_rect = true,
		},
		jbox.custom_display{
			transform = {269,55},
			values = { "/custom_properties/scale", "/custom_properties/move", },
			background = jbox.image{ path="ReLogo" },
			display_height_pixels = 260,
			display_width_pixels = 300,
			draw_function = "draw_twothings",
			height = 167,
			invalidate_function = "invalidate_twothings",
			width = 216,
			show_remote_box = true,
			show_automation_rect = true,
		},
		jbox.custom_display{
			transform = {501,55},
			values = { "/custom_properties/A", "/custom_properties/D", "/custom_properties/S", "/custom_properties/R", },
			display_height_pixels = 159,
			display_width_pixels = 205,
			draw_function = "draw_ADSR",
			gesture_function = "gesture_recognizer_ADSR",
			height = 167,
			width = 215,
			show_remote_box = true,
			show_automation_rect = true,
		},
		jbox.analog_knob{
			transform = {112,224},
			animation = jbox.image_sequence{path = "Reason_GUI_front_root_Knob_Volume", frames = 63},
			margins = {left = 3, top = 3, right = 3, bottom = 9},
			value = "/custom_properties/volume",
			show_remote_box = true,
			show_automation_rect = true,
		},
		jbox.analog_knob{
			transform = {323,224},
			animation = jbox.image_sequence{path = "Reason_GUI_front_root_Knob_Scale", frames = 63},
			margins = {left = 3, top = 3, right = 3, bottom = 9},
			value = "/custom_properties/scale",
			show_remote_box = true,
			show_automation_rect = true,
		},
		jbox.analog_knob{
			transform = {386,224},
			animation = jbox.image_sequence{path = "Reason_GUI_front_root_Knob_Move", frames = 63},
			margins = {left = 3, top = 3, right = 3, bottom = 9},
			value = "/custom_properties/move",
			show_remote_box = true,
			show_automation_rect = true,
		},
		jbox.analog_knob{
			transform = {519,224},
			animation = jbox.image_sequence{path = "Reason_GUI_front_root_Knob_A", frames = 63},
			margins = {left = 2, top = 3, right = 2, bottom = 9},
			value = "/custom_properties/A",
			show_remote_box = true,
			show_automation_rect = true,
		},
		jbox.analog_knob{
			transform = {566,224},
			animation = jbox.image_sequence{path = "Reason_GUI_front_root_Knob_D", frames = 63},
			margins = {left = 2, top = 3, right = 3, bottom = 9},
			value = "/custom_properties/D",
			show_remote_box = true,
			show_automation_rect = true,
		},
		jbox.analog_knob{
			transform = {612,224},
			animation = jbox.image_sequence{path = "Reason_GUI_front_root_Knob_S", frames = 63},
			margins = {left = 3, top = 3, right = 3, bottom = 9},
			value = "/custom_properties/S",
			show_remote_box = true,
			show_automation_rect = true,
		},
		jbox.analog_knob{
			transform = {659,224},
			animation = jbox.image_sequence{path = "Reason_GUI_front_root_Knob_R", frames = 63},
			margins = {left = 3, top = 3, right = 3, bottom = 9},
			value = "/custom_properties/R",
			show_remote_box = true,
			show_automation_rect = true,
		},
		jbox.device_name{
			transform = {11,98},
			orientation = "vertical",
		},
		jbox.static_decoration{
			transform = {36,52},
			image = "Reason_GUI_front_root_Display_Left_Display_Display_Display_FrontGlass",
			blend_mode = "luminance",
		},
		jbox.static_decoration{
			transform = {267,52},
			image = "Reason_GUI_front_root_Display_Center_Display_Display_Display_FrontGlass",
			blend_mode = "luminance",
		},
		jbox.static_decoration{
			transform = {498,52},
			image = "Reason_GUI_front_root_Display_Right_Display_Display_Display_FrontGlass",
			blend_mode = "luminance",
		},
	}
}

folded_front = jbox.panel{
	backdrop = jbox.image{path="Reason_GUI_front_folded_root_Panel"},
	widgets = {
		jbox.device_name{
			transform = {571,8},
		},
	}
}

back = jbox.panel{
	backdrop = jbox.image{path="Reason_GUI_back_root_Panel"},
	widgets = {
		jbox.device_name{
			transform = {45,98},
			orientation = "vertical",
		},
		jbox.placeholder{
			transform = {57,217},
		},
	}
}

folded_back = jbox.panel{
	backdrop = jbox.image{path="Reason_GUI_back_folded_root_Panel"},
	cable_origin = {377,15},
	widgets = {
		jbox.device_name{
			transform = {571,8},
		},
	}
}

