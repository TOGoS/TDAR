t = 0

STDOUT.binmode # Important!

while true
  sample = Math::sin(t * 440 * Math::PI * 2 / 44100)
  STDOUT.write([sample].pack('g'))
  t += 1
end
