struct ByteChunkCounter
    totalbytes::Int
    totalchunks::Int
end

struct Dandata{State,Value}
    state :: State
    values :: Vector{Value}
    islast :: Bool
end

function process(state::ByteChunkCounter, bytes::AbstractVector{UInt8}, islast::Bool)::Dandata{ByteChunkCounter, String}
    state = ByteChunkCounter(state.totalbytes+length(bytes), state.totalchunks+1)
    res = ["I've processed $(state.totalchunks) chunks and $(state.totalbytes) bytes!\n"]
    if islast
        push!(res, "And that's the end of the data!\n")
    end
    Dandata(state, res, islast)
end

function ByteChunkCounter()
    ByteChunkCounter(0,0)
end

#local processor = ByteChunkCounter()
#local processing_finished = false

let state = ByteChunkCounter(), processing_finished = false 
    while !eof(stdin) && !processing_finished
        buffer = read(stdin, 2)
        # print("Read $(length(buffer)) bytes\n")
        
        res = process(state, buffer, eof(stdin))
        state = res.state
        for resval = res.values
            print("Processing result: $(resval)")
        end
        if res.islast
            processing_finished = true
        end
    end
end
