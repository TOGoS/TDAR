format_version = "1.0"

custom_properties = jbox.property_set{
	document_owner = {
		properties = {

			-- number, nonlinear decibel: 
			volume = jbox.number {
				default = 0.7,
				property_tag = 60,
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
			scale = jbox.number{
				property_tag = 61,
				default = 0.4,
				ui_name = jbox.ui_text("propertyname scale"),
				ui_type = jbox.ui_percent(),
			},			
			move= jbox.number{
				property_tag = 62,
				default = 0.5,
				ui_name = jbox.ui_text("propertyname move"),
				ui_type = jbox.ui_percent(),
			},
			A = jbox.number{
				property_tag = 71,
				default = 0.6,
				ui_name = jbox.ui_text("propertyname A"),
				ui_type = jbox.ui_percent(),
			},			
			D = jbox.number{
				property_tag = 72,
				default = 0.6,
				ui_name = jbox.ui_text("propertyname D"),
				ui_type = jbox.ui_percent(),
			},			
			S = jbox.number{
				property_tag = 73,
				default = 0.7,
				ui_name = jbox.ui_text("propertyname S"),
				ui_type = jbox.ui_percent(),
			},			
			R = jbox.number{
				property_tag = 74,
				default = 0.5,
				ui_name = jbox.ui_text("propertyname R"),
				ui_type = jbox.ui_percent(),
			},			


		},
	},
	rtc_owner = {
		properties = {
			instance = jbox.native_object{}
		}
	},
}

midi_implementation_chart = {
	midi_cc_chart = {
		[12]  = "/custom_properties/A",
		[13]  = "/custom_properties/D",
		[14]  = "/custom_properties/S",
		[15]  = "/custom_properties/R",
	}
}


ui_groups = {
	{
		-- We have so few properties we don't need grouping. Consider for your project though
		ui_name = jbox.ui_text("group name not used"),
		properties = {
		}
	},
}
