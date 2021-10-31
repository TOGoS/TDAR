format_version = "1.0"

local k1 = 1.8
local k2 =-0.45
local k3 = 2.7726
local k4 = 5.5669

custom_properties = jbox.property_set{
	document_owner = {
		properties = {
			noise_gain = jbox.number{
				default = 0.01,
				ui_name = jbox.ui_text("propertyname Noise Gain"),
				ui_type = jbox.ui_nonlinear{
					-- convert data range 0-1 to dB value using an x^4 curve. Data value 0.701 is 0 dB.
					data_to_gui = function(data_value)
						local gain = math.pow(data_value / 0.8, 4)
						local ui_value =  20 * math.log10(gain)
						return ui_value
					end, 
					-- convert UI dB value to data range 0-1
					gui_to_data = function(gui_value)
						local data_value = math.pow(math.pow(10, gui_value / 20), 1/4) * 0.8
						return data_value
					end, 
					units = {
						{min_value=0, unit = {template=jbox.ui_text("ui_type template Noise Gain"), base=1}, decimals=2}, 
					},
				},
			},

			-- number, nonlinear decibel: 
			volume = jbox.number{
				default = 0.7,
				ui_name = jbox.ui_text("propertyname Volume"),
				ui_type = jbox.ui_nonlinear{
					-- convert data range 0-1 to dB value using an x^3 curve. Data value 0.7 is 0 dB.
					data_to_gui = function(data_value)
						local gain = math.pow(data_value / 0.7, 3)
						local ui_value =  20 * math.log10(gain)
						return ui_value
					end, 
					-- convert UI dB value to data range 0-1
					gui_to_data = function(gui_value)
						local data_value = math.pow(math.pow(10, gui_value / 20), 1/3) * 0.7
						return data_value
					end, 
					units = {
						{min_value=0, unit = {template=jbox.ui_text("ui_type template Volume"), base=1}, decimals=2}, 
					},
				},
			},

			-- stepped number, 20 fixed steps with nonlinear unit.
			frequency = jbox.number{
				default = 0,
				ui_name = jbox.ui_text("propertyname Frequency"),
				ui_type = jbox.ui_nonlinear{
					data_to_gui = function(data_value)
						local f = (data_value * k1) + k2
						local freq = math.exp((f * k3) + k4)
						return freq;
					end, 
					gui_to_data = function(gui_value)
						if gui_value < 0 then
							return nil
						end
						local data_value = ((math.log(gui_value) - k4) / k3 - k2) / k1
						return data_value
					end, 
					units = {
						{min_value=0, unit = {template=jbox.ui_text("ui_type template Frequency herz"), base=1}, decimals=2}, 
						{min_value=100, decimals=1}, 
						{min_value=1000, unit = {template=jbox.ui_text("ui_type template Frequency kiloherz"), base=1000, default=true}, decimals=2},
					},
				},
			},
			
			-- Indicates whether sampled attack sound should play
			sampleplay = jbox.boolean {
				default = false,
				ui_name = jbox.ui_text("propertyname SamplePlay"),
				ui_type = jbox.ui_linear({min=0, max=1, units={{decimals=0}}}),
			},
			
			waveform = jbox.number {
				steps = 2,
				default = 0,
				ui_name = jbox.ui_text("propertyname Waveform"),
				ui_type = jbox.ui_selector{jbox.ui_text("waveform sinus"), jbox.ui_text("waveform triangle")},
			},

			-- performance controllers
			modWheel = jbox.performance_modwheel{},
			pitchBend = jbox.performance_pitchbend{},
		}
	},
	
	rtc_owner = {
		properties = {
			instance = jbox.native_object{ },
			-- sample_sound = jbox.sample{  },
			-- sample_sound_native_object = jbox.native_object{  },
		}
	},	
	
	rt_owner = {
		properties = {
			noteon = jbox.boolean{
				default = false,
				ui_name = jbox.ui_text("propertyname NoteOn"),
				ui_type = jbox.ui_linear({min=0, max=1, units={{decimals=0}}}),
			}
		}
	}
}

midi_implementation_chart = {
	midi_cc_chart = {
		[7]  = "/custom_properties/volume",
		[13]  = "/custom_properties/frequency",
		[14]  = "/custom_properties/sampleplay",
		[15]  = "/custom_properties/waveform",
	}
}

remote_implementation_chart = {
	["/custom_properties/volume"] = { 
		internal_name = "Volume",	-- Max 64 chars
		short_ui_name = jbox.ui_text("short property name for remote Volume"),			-- Max 8 chars
		shortest_ui_name = jbox.ui_text("shortest property name for remote Volume")		-- Max 4 chars
	},
	["/custom_properties/noise_gain"] = { 
		internal_name = "Noise Gain",	-- Max 64 chars
		short_ui_name = jbox.ui_text("short property name for remote Noise Gain"),			-- Max 8 chars
		shortest_ui_name = jbox.ui_text("shortest property name for remote Noise Gain")		-- Max 4 chars
	},
	["/custom_properties/frequency"] = 	{ internal_name = "Frequency",	short_ui_name = jbox.ui_text("short property name for remote Frequency"),	shortest_ui_name = jbox.ui_text("shortest property name for remote Frequency") },
	["/custom_properties/noteon"] = 		{ internal_name = "Note On",	short_ui_name = jbox.ui_text("short property name for remote Note On"),	shortest_ui_name = jbox.ui_text("shortest property name for remote Note On") },
	["/custom_properties/waveform"] = 		{ internal_name = "Waveform",	short_ui_name = jbox.ui_text("short property name for remote Waveform"),	shortest_ui_name = jbox.ui_text("shortest property name for remote Waveform") },
}

ui_groups = {
	{
		-- We have so few properties we don't need grouping. Consider for your project though
		ui_name = jbox.ui_text("group name not used"),
		properties = {
			"/custom_properties/volume",
			"/custom_properties/frequency",
		}
	},
}

cv_inputs = {
	note_cv = jbox.cv_input{
		ui_name = jbox.ui_text("cv input name Note")
	},
	gate_cv = jbox.cv_input{
		ui_name = jbox.ui_text("cv input name Gate")
	}
}

audio_outputs = {
	left = jbox.audio_output{
		ui_name = jbox.ui_text("audio output main left")
	},
	right = jbox.audio_output{
		ui_name = jbox.ui_text("audio output main right")
	}
}

jbox.add_stereo_audio_routing_pair{
	left = "/audio_outputs/left", 
	right = "/audio_outputs/right"
}

jbox.add_stereo_instrument_routing_hint{
	left_output = "/audio_outputs/left", 
	right_output = "/audio_outputs/right"
}

jbox.add_stereo_audio_routing_target{
	signal_type="normal",
	left = "/audio_outputs/left", 
	right = "/audio_outputs/right",	
	auto_route_enable = true
}

jbox.add_cv_routing_target{
	signal_type = "gate",
	path = "/cv_inputs/gate_cv",
	auto_route_enable = true
}

jbox.add_cv_routing_target{
	signal_type = "pitch",
	path = "/cv_inputs/note_cv",
	auto_route_enable = true
}
