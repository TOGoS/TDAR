format_version = "1.0"



--[[ Left display ]]--

function draw_volume(property_values, display_info, dirty_rect)

	-- Get the width and height of the display (in virtual pixels)

	local width = display_info.width
	local height = display_info.height
	
	local volumeValue = property_values[1]
	assert(volumeValue ~= nil)
	local volumeAsString = jbox_display.value_as_string(1, volumeValue)
	assert(volumeAsString ~= nil)

	-- Fetch localized label text for volume property
            
	local volumeLabel = jbox.ui_text("propertyname Volume")

	-- Draw volume value using motherboard property formatter

	local volumeFormatString = jbox.ui_text("formatname NameValue")

	jbox_display.draw_text(
		{left=0, top=0.5 * height, right=width, bottom=1.0 * height},
		"center",
		jbox.expand_template_string(volumeFormatString, volumeLabel, volumeAsString),
		"LCD font",
		{r=205, g=205, b=205})

	-- Draw a green/yellow/red bar to visualize volume level

	local v = volumeValue
	jbox_display.draw_rect({left=0, top=0.8 * height, right=width*v, bottom=0.9 * height}, {r=0, g=200, b=0})
	if v >= 0.5 then
		jbox_display.draw_rect({left=0.5*width, top=0.8 * height, right=width*v, bottom=0.9 * height}, {r=200, g=200, b=0})
	end
	if v >= 0.75 then
		jbox_display.draw_rect({left=0.75*width, top=0.8 * height, right=width*v, bottom=0.9 * height}, {r=200, g=0, b=0})
	end

end




--[[ Center display ]]--

--[[
	 One property, /custom_properties/scale, is causing the scale of 
	 the rectangle on the left side of the display to change. Only the 
	 left part should be invalidated. Another property, /custom_properties/move, 
	 is used as horizontal position of the rectangle on the right part of 
	 the display. Only the right part should be invalidated.
]]--

function get_left_rect(display_info)
	local width = display_info.width
	local height = display_info.height
	local middleX = width / 2
	local margin = 5
	return { left = margin, top = margin, right = middleX, bottom = height-margin }
end

function get_right_rect(display_info)
	local width = display_info.width
	local height = display_info.height
	local middleX = width / 2
	local margin = 5
	return { left = middleX, top = margin, right = width-margin, bottom = height-margin }
end

function invalidate_twothings(property_values, last_drawn_property_values, display_info)
	local scale = property_values[1]
	local move = property_values[2]

	local last_scale = last_drawn_property_values[1]
	local last_move = last_drawn_property_values[2]

	assert(scale ~= nil)
	assert(move ~= nil)
	assert(last_scale ~= nil)
	assert(last_move ~= nil)

	if scale ~= last_scale then
		local rect = get_left_rect(display_info)
		jbox_display.invalidate(rect)
	end
	if move ~= last_move then
		local rect = get_right_rect(display_info)
		jbox_display.invalidate(rect)
	end
end

function draw_twothings(property_values, display_info, dirty_rect)
	local scale = property_values[1]
	local move = property_values[2]

	assert(scale ~= nil)
	assert(move ~= nil)

	local margin = 5

	-- draw a box in the left part of the display with scale according to "scale"

	local left_rect = get_left_rect(display_info)
	if jbox_display.is_rect_dirty(left_rect) then
		local r = {
			left=left_rect.left, 
			top=left_rect.top, 
			right=margin + scale*(left_rect.right-2*margin), 
			bottom=left_rect.bottom
		}

		if r.right - r.left > 10 then
			-- draw a diamond inside left rectangle
			jbox_display.draw_polygon(
				{
					{x=r.left+1, y=(r.top+r.bottom)/2},
					{x=(r.left+r.right)/2, y=r.top+1},
					{x=r.right-1, y=(r.top+r.bottom)/2},
					{x=(r.left+r.right)/2, y=r.bottom-1}
				}, 
				{ r=0, g=0, b=0, a=200 }
			)
		end

	end

	-- draw a box in the right part of the display with x position according to "move"

	local right_rect = get_right_rect(display_info)
	if jbox_display.is_rect_dirty(right_rect) then
		local rectangleWidth = display_info.width*0.1
		local rectangleX = (1-move)*right_rect.left + move*(right_rect.right - rectangleWidth)
		jbox_display.draw_rect(
			{
				left=rectangleX, 
				top=right_rect.top, 
				right=rectangleX + rectangleWidth, 
				bottom=right_rect.bottom
			}, 
			{r=0, g=0, b=0, a=200})
	end
end






--[[ Right display ]]--

-- Example of a display with input that is bound to four properties

function calc_ADSR_scales(display_info)
	local margin = 5
	local width = display_info.width - 2*margin
	local height = display_info.height - 2*margin

	local scaleA = width*0.25
	local scaleD = width*0.25
	local scaleS = height
	local scaleR = width*0.9
	return { scaleA, scaleD, scaleS, scaleR }
end

function calc_ADSR_points(display_info,attack,decay,sustain,release)
	local margin = 5
	local x0 = margin
	local y0 = display_info.height - margin
	local width = display_info.width - 2*margin
	local height = display_info.height - 2*margin

	local scales = calc_ADSR_scales(display_info)
	assert(#scales == 4)
	local sustainLength = width*0.25

	local a_p = { x = x0, y = y0 }
	local ad_p = { x = a_p.x + attack*scales[1], y = a_p.y - height }
	local ds_p = { x = ad_p.x + decay*scales[2], y = y0 - sustain*scales[3] }
	local sr_p = { x = ds_p.x + sustainLength, y = ds_p.y }
	local r_p = { x = sr_p.x + release*scales[4], y = y0 }
	return { a_p, ad_p, ds_p, sr_p, r_p }
end

function calc_handle(point)
	return { left = point.x - 3, top = point.y - 3, right = point.x + 4, bottom = point.y + 4 }
end

function calc_sustain_handle(point1,point2)
	local width = (point2.x - point1.x) / 3
	return { left = point1.x + width, top = point1.y - 3, right = point2.x - width, bottom = point1.y + 4 }
end

function draw_ADSR(property_values, display_info)
	local A = property_values[1]
	local D = property_values[2]
	local S = property_values[3]
	local R = property_values[4]
	
	assert(A ~= nil)
	assert(D ~= nil)
	assert(S ~= nil)
	assert(R ~= nil)

	local points = calc_ADSR_points(display_info,A,D,S,R)
	assert(#points == 5)

	local env_color = {r=255, g=255, b=55}
	jbox_display.draw_polygon(points, env_color)

	local handle_color = {r=255, g=255, b=255}

	local ahandle = calc_handle(points[2])
	jbox_display.draw_rect(ahandle, handle_color)

	local dhandle = calc_handle(points[3])
	jbox_display.draw_rect(dhandle, handle_color)

	local shandle = calc_sustain_handle(points[3],points[4])
	jbox_display.draw_rect(shandle, handle_color)

	local rhandle = calc_handle(points[5])
	jbox_display.draw_rect(rhandle, handle_color)
end

function is_point_in_rect(point, rect)
	if point.x >= rect.left and point.x < rect.right and point.y >= rect.top and point.y < rect.bottom then
		return true
	end
	return false
end

function gesture_recognizer_ADSR(property_values, display_info, gesture_start_point)
	local A = property_values[1]
	local D = property_values[2]
	local S = property_values[3]
	local R = property_values[4]

	assert(A ~= nil)
	assert(D ~= nil)
	assert(S ~= nil)
	assert(R ~= nil)

	local points = calc_ADSR_points(display_info,A,D,S,R)
	assert(#points == 5)

	local ahandle = calc_handle(points[2])
	local dhandle = calc_handle(points[3])
	local shandle = calc_sustain_handle(points[3],points[4])
	local rhandle = calc_handle(points[5])

	local scales = calc_ADSR_scales(display_info)
	assert(#scales == 4)

	if is_point_in_rect(gesture_start_point,ahandle) then
		local gesture_definition = {
			custom_data = {
				property_index = 1,
				ui_string = jbox.ui_text("undostring Change Attack"),
				x1 = points[1].x,
				x2 = points[1].x + scales[1]
			},
			handlers = {
				on_update = "horizontal_change"
			}
		}
		return gesture_definition
	end

	if is_point_in_rect(gesture_start_point,dhandle) then
		local gesture_definition = {
			custom_data = {
				ui_string = jbox.ui_text("undostring Change Decay"),
				property_index = 2,
				x1 = points[2].x,
				x2 = points[2].x + scales[2]
			},
			handlers = {
				on_update = "horizontal_change"
			}
		}
		return gesture_definition
	end

	if is_point_in_rect(gesture_start_point,shandle) then
		local gesture_definition = {
			custom_data = {
				y1 = points[2].y,
				y2 = points[1].y
			},
			handlers = {
				on_update = "change_sustain"
			}
		}
		return gesture_definition
	end

	if is_point_in_rect(gesture_start_point,rhandle) then
		local gesture_definition = {
			custom_data = {
				ui_string = jbox.ui_text("undostring Change Release"),
				property_index = 4,
				x1 = points[4].x,
				x2 = points[4].x + scales[4]
			},
			handlers = {
				on_update = "horizontal_change"
			}
		}
		return gesture_definition
	end

	return nil
end

function horizontal_change(property_values, display_info, gesture_info, custom_data)
	assert(custom_data ~= nil)
	assert(custom_data.x1 ~= nil)
	assert(custom_data.x2 ~= nil)
	local x1 = custom_data.x1
	local x2 = custom_data.x2
	assert(x2 > x1)
	local new_val = (gesture_info.current_point.x - x1) / (x2-x1)
	new_val = math.max(0,new_val)
	new_val = math.min(1,new_val)

	local changes = {}
	changes[custom_data.property_index] = new_val
	return { gesture_ui_name = custom_data.ui_string, property_changes = changes }
end

function change_sustain(property_values, display_info, gesture_info, custom_data)
	local S = property_values[4]
	assert(S ~= nil)
	local y1 = custom_data.y1
	local y2 = custom_data.y2
	assert(y2 > y1)
	local new_val = (y2 - gesture_info.current_point.y) / (y2-y1)
	new_val = math.max(0,new_val)
	new_val = math.min(1,new_val)

	local changes = {}
	changes[3] = new_val
	return { gesture_ui_name = jbox.ui_text("undostring Change Sustain"), property_changes = changes }
end
