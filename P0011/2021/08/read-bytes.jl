# This will read up to 32 bytes, but return fewer if that's what's available:
buf = read(stdin, 32)
print("Read $(length(buf)) bytes")
